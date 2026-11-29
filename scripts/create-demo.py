"""Create a NEW isolated demonstration account through the public API. No SQL writes."""
import argparse
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
import getpass
import http.cookiejar
import json
import os
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request


class DemoError(Exception):
    """A safe message that never includes credentials or server response bodies."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise DemoError('Сервер перенаправляет запрос: проверь адрес приложения.')


class Api:
    def __init__(self, base):
        parsed = urllib.parse.urlsplit(base)
        if (parsed.scheme not in {'http', 'https'} or not parsed.hostname
                or parsed.username or parsed.password or parsed.query or parsed.fragment
                or parsed.path not in {'', '/'}):
            raise DemoError('Укажи адрес приложения без пути, пароля и параметров.')
        if parsed.scheme == 'http' and parsed.hostname not in {'localhost', '127.0.0.1', '::1'}:
            raise DemoError('HTTP допускается только через localhost. Запусти скрипт внутри Linux VM.')
        self.base = base.rstrip('/')
        self.opener = urllib.request.build_opener(NoRedirect(),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def __call__(self, path, data=None, method=None):
        body = None if data is None else json.dumps(data).encode()
        headers = {'Content-Type': 'application/json', 'Origin': self.base}
        if body is not None and (method or 'POST') == 'POST' and not path.startswith('/auth/'):
            headers['Idempotency-Key'] = secrets.token_hex(16)
        request = urllib.request.Request(self.base + '/api' + path,
            data=body, method=method, headers=headers)
        try:
            with self.opener.open(request, timeout=15) as response:
                value = response.read()
                return json.loads(value) if value else None
        except urllib.error.HTTPError as error:
            if path == '/auth/register' and error.code == 409:
                raise DemoError('Логин занят. Существующий профиль не изменён; выбери новый логин.') from None
            raise DemoError(f'Запрос {path.split("?")[0]} не выполнен (HTTP {error.code}).') from None
        except (urllib.error.URLError, TimeoutError, ValueError):
            raise DemoError('Нет подтверждения ответа сервера. Проверь созданный профиль перед повтором.') from None


def create_profile(api, username, password):
    if not re.fullmatch(r'demo_[a-z0-9_]{1,59}', username):
        raise DemoError('Логин должен начинаться с demo_ и содержать строчные латинские буквы, цифры, _.')
    if not 12 <= len(password) <= 128:
        raise DemoError('Пароль: от 12 до 128 символов.')
    credentials = {'username': username, 'password': password}
    # A conflict MUST stop before login: never enter or seed an existing account.
    api('/auth/register', credentials)
    api('/auth/login', credentials)



def populate_study(api, day):
    """Synthetic curriculum, anchored to the server's Moscow day, not hard-coded dates."""
    subjects = [api('/subjects', {'name': name, 'color': color}) for name, color in [
        ('[Демо] Математика', '#bc788f'), ('[Демо] История искусства', '#8caa91')]]
    report = api('/tasks', {'title': '[Демо] Подготовить доклад', 'priority': 'high'})
    for title in ['Выбрать тему', 'Собрать источники', 'Подготовить слайды']:
        api(f"/tasks/{report['id']}/subtasks", {'title': '[Демо] ' + title})
    api('/tasks', {'title': '[Демо] Повторить конспект', 'priority': 'normal'})
    completed = api('/tasks', {'title': '[Демо] Разобрать материалы', 'priority': 'low'})
    api(f"/tasks/{completed['id']}", {'completed': True}, 'PATCH')
    api('/deadlines', {'title': '[Демо] Сдать доклад', 'subject_id': subjects[0]['id'],
        'due_date': (day + timedelta(days=2)).isoformat()})
    start = datetime.combine(day, time(16), ZoneInfo('Europe/Moscow'))
    api('/events', {'title': '[Демо] Репетиция выступления', 'starts_at': start.isoformat(),
        'ends_at': (start + timedelta(minutes=45)).isoformat(), 'location': '[Демо] Библиотека'})
    for offset, subject in enumerate(subjects):
        api('/lessons', {'subject_id': subject['id'], 'weekday': (day.weekday() + offset) % 7,
            'starts_at': '10:00', 'ends_at': '11:30',
            'starts_on': (day - timedelta(days=7)).isoformat(),
            'ends_on': (day + timedelta(days=28)).isoformat(),
            'room': '[Демо] 204', 'teacher': '[Демо] Преподаватель'})



def populate_routines(api, day):
    # Targets only: no invented past streak, habit marks or focus sessions.
    for name, target, unit in [('[Демо] Читать', 10, 'страниц'), ('[Демо] Повторить слова', 5, 'слов')]:
        api('/habits', {'name': name, 'target': target, 'unit': unit})
    api('/recurring-tasks', {'title': '[Демо] Подвести итоги дня', 'priority': 'normal',
        'cadence': 'daily', 'starts_on': day.isoformat(),
        'ends_on': (day + timedelta(days=7)).isoformat()})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://localhost:5173')
    parser.add_argument('--username', default='demo_' + secrets.token_hex(4))
    args = parser.parse_args()
    try:
        api = Api(args.url)
        password = os.environ.pop('STUDYBLOOM_DEMO_PASSWORD', None)
        if password is None:
            password = getpass.getpass('Новый пароль демопрофиля (не публикуется): ')
            if password != getpass.getpass('Повтори пароль: '):
                raise DemoError('Пароли не совпадают.')
        print(f'Новый демонстрационный логин: {args.username}')
        create_profile(api, args.username, password)
        day = date.fromisoformat(api('/dashboard?tz=Europe/Moscow')['day'])
        populate_study(api, day)
        populate_routines(api, day)
        api('/auth/logout', {})
        print('Все [Демо] — синтетические примеры. Отметки привычек и Pomodoro пока пусты.')
        print(f'Создан отдельный профиль: {args.username}. Пароль не выводится.')
    except (DemoError, KeyboardInterrupt, EOFError) as error:
        print(f'Остановлено: {error or "ввод отменён"}')
        print('При сбое часть примеров могла сохраниться. Проверь профиль; автоматического удаления нет.')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
