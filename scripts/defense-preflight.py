"""Read-only local Linux/Docker evidence for rehearsal. Does not prove teacher network access."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def collect():
    report = {'checked_at_utc': datetime.now(timezone.utc).isoformat(), 'checks': [],
        'scope': 'Только локальный Linux и Docker; доступ со второго устройства проверяется отдельно.'}

    def check(name, action):
        try:
            value = action()
        except Exception:
            # Commands and HTTP bodies can contain private details: do not dump them.
            report['checks'].append({'name': name, 'ok': False})
            raise
        report['checks'].append({'name': name, 'ok': True, 'evidence': value})
        return value

    def command(*args, env=None):
        return subprocess.check_output(args, cwd=ROOT, env=env, text=True,
            stderr=subprocess.PIPE, timeout=30).strip()

    def linux():
        if sys.platform != 'linux':
            raise RuntimeError('Запускай внутри гостевого Linux, не на macOS.')
        machine = platform.machine()
        return {'x86_64': 'amd64', 'aarch64': 'arm64'}[machine]

    def ready():
        with urllib.request.urlopen('http://localhost:5173/api/ready', timeout=10) as response:
            value = json.load(response)
            if response.status != 200 or value != {'status': 'ready'}:
                raise RuntimeError('Сервис не готов')
        return '200 ready через Nginx'

    def interface():
        with urllib.request.urlopen('http://localhost:5173', timeout=10) as response:
            if response.status != 200 or '<title>StudyBloom 🌸</title>' not in response.read(65536).decode():
                raise RuntimeError('Интерфейс недоступен')
        return '200, HTML StudyBloom'

    try:
        arch = check('Linux подходящей архитектуры', linux)
        check('Docker Engine', lambda: command('docker', 'version', '--format', '{{.Server.Os}}/{{.Server.Arch}}'))
        check('Валидный Docker Compose', lambda: command('docker', 'compose', 'config', '--quiet') or 'OK')
        check('Три образа и CPU работающего backend', lambda: command(sys.executable,
            str(ROOT / 'scripts/verify-platform.py'), env=dict(os.environ, EXPECTED_ARCH=arch)))
        check('База доступна через API', ready)
        check('Пользовательский интерфейс', interface)
        report['revision'] = check('Ревизия рабочей копии', lambda: command('git', 'rev-parse', 'HEAD'))
        report['working_tree_dirty'] = bool(command('git', 'status', '--porcelain'))
        report['ok'] = True
    except Exception:
        report['ok'] = False
        report['next_step'] = 'Проверь последний failed check: Linux VM, Docker, compose up -d --build --wait. Не удаляй тома.'
    return report


if __name__ == '__main__':
    result = collect()
    print(json.dumps(result, ensure_ascii=False, indent=2))
    raise SystemExit(0 if result['ok'] else 1)
