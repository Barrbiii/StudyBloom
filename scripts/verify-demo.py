"""Run the actual demonstration CLI only against a disposable CI deployment."""
import importlib.util
import os
from pathlib import Path
import secrets
import subprocess
import sys

if os.environ.get('STUDYBLOOM_TEST_DEMO') != '1':
    raise SystemExit('Только тестовый экземпляр: STUDYBLOOM_TEST_DEMO=1 python3 scripts/verify-demo.py')

script = Path(__file__).with_name('create-demo.py')
spec = importlib.util.spec_from_file_location('demo', script)
demo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(demo)
username = 'demo_ci_' + secrets.token_hex(6)
password = secrets.token_urlsafe(24)
env = dict(os.environ, STUDYBLOOM_DEMO_PASSWORD=password)
command = [sys.executable, str(script), '--username', username]
result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=120)
assert password not in result.stdout + result.stderr, 'CLI exposed a password'
assert result.returncode == 0, 'Demo CLI failed (output withheld to protect credentials)'
api = demo.Api('http://localhost:5173')
api('/auth/login', {'username': username, 'password': password})
data = api('/export/study')['data']
expected = {'tasks': 3, 'subtasks': 3, 'subjects': 2, 'deadlines': 1, 'events': 1,
    'lessons': 2, 'habits': 2, 'templates': 1, 'habit_days': 0, 'focus_sessions': 0, 'occurrences': 0}
assert {key: len(rows) for key, rows in data.items()} == expected
assert all(row['title'].startswith('[Демо]') for row in data['tasks'])
# Re-running must fail at registration, not log in and duplicate the samples.
conflict = subprocess.run(command, env=env, capture_output=True, text=True, timeout=30)
assert conflict.returncode == 1 and 'Логин занят' in conflict.stdout
assert password not in conflict.stdout + conflict.stderr
assert api('/export/study')['data'] == data
api('/auth/logout', {})
demo.create_profile(api, username + '_b', password)
assert all(not rows for rows in api('/export/study')['data'].values())
api('/auth/logout', {})
print('Demo CLI: реальные API/пароль скрыт/коллизия без изменений/изоляция/пустая история — OK')
