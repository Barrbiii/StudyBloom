"""Create a NEW isolated demonstration account through the public API. No SQL writes."""
import argparse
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
        create_profile(api, args.username, password)
        print(f'Создан отдельный профиль: {args.username}. Пароль не выводится.')
    except (DemoError, KeyboardInterrupt, EOFError) as error:
        print(f'Остановлено: {error or "ввод отменён"}')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
