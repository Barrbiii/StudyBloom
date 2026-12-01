"""Real Git fast-forward/guards with a controlled Docker CLI; no user deployment touched."""
import os
from pathlib import Path
import shutil
import subprocess

import pytest

ROOT = Path(__file__).parents[2]


def run(*args, cwd=None, env=None):
    return subprocess.run(args, cwd=cwd, env=env, text=True, capture_output=True, check=True).stdout.strip()


@pytest.fixture
def update_repo(tmp_path):
    remote, work, publisher = (tmp_path / name for name in ('remote.git', 'work', 'publisher'))
    run('git', 'init', '--bare', '--initial-branch=main', str(remote))
    run('git', 'clone', str(remote), str(work))
    def configure(path):
        run('git', 'config', 'user.name', 'Test', cwd=path)
        run('git', 'config', 'user.email', 'test@example.org', cwd=path)
    configure(work)
    (work / 'scripts').mkdir()
    shutil.copyfile(ROOT / 'scripts/update.sh', work / 'scripts/update.sh')
    (work / 'README.md').write_text('v1')
    (work / 'data-example').write_text('keep me')
    run('git', 'add', '.', cwd=work)
    run('git', 'commit', '-m', 'Начальная тестовая фикстура — OpenAI GPT-6', cwd=work)
    run('git', 'push', '-u', 'origin', 'main', cwd=work)
    run('git', 'clone', str(remote), str(publisher))
    configure(publisher)
    (publisher / 'README.md').write_text('v2')
    run('git', 'add', '.', cwd=publisher)
    run('git', 'commit', '-m', 'Обновление тестовой фикстуры — OpenAI GPT-6', cwd=publisher)
    run('git', 'push', 'origin', 'main', cwd=publisher)
    expected = run('git', 'rev-parse', 'HEAD', cwd=publisher)
    bindir = tmp_path / 'bin'
    bindir.mkdir()
    docker = bindir / 'docker'
    docker.write_text('''#!/bin/sh
printf '%s\\n' "$*" >> "$DOCKER_CALLS"
if [ "$1" = compose ] && [ "$2" = up ] && [ "${FAIL_START:-0}" = 1 ]; then exit 17; fi
exit 0
''')
    docker.chmod(0o755)
    calls = tmp_path / 'calls'
    env = dict(os.environ, PATH=str(bindir) + os.pathsep + os.environ['PATH'], DOCKER_CALLS=str(calls))
    return work, expected, calls, env


@pytest.mark.parametrize('failed', [False, True])
def test_update_waits_for_readiness_and_never_claims_failed_start_succeeded(update_repo, failed):
    work, expected, calls, env = update_repo
    if failed:
        env['FAIL_START'] = '1'
    result = subprocess.run(['bash', 'scripts/update.sh'], cwd=work, env=env, text=True, capture_output=True)
    assert result.returncode == (1 if failed else 0)
    assert run('git', 'rev-parse', 'HEAD', cwd=work) == expected
    assert (work / 'data-example').read_text() == 'keep me'
    commands = calls.read_text().splitlines()
    assert 'compose up --build -d --wait --wait-timeout 180' in commands
    assert all('down' not in command and '--volumes' not in command for command in commands)
    if failed:
        assert 'готовность контейнеров подтверждена' not in result.stdout
        assert 'Готовность контейнеров не подтверждена' in result.stderr
        assert 'compose ps' not in commands
    else:
        assert 'готовность контейнеров подтверждена' in result.stdout
        assert commands[-1] == 'compose ps'


@pytest.mark.parametrize('state', ['dirty', 'diverged'])
def test_update_refuses_dirty_or_diverged_history_before_start(update_repo, state):
    work, _, calls, env = update_repo
    (work / 'notes').write_text('local work')
    if state == 'diverged':
        run('git', 'add', '.', cwd=work)
        run('git', 'commit', '-m', 'Локальная тестовая ветка — OpenAI GPT-6', cwd=work)
    before = run('git', 'rev-parse', 'HEAD', cwd=work)
    result = subprocess.run(['bash', 'scripts/update.sh'], cwd=work, env=env, text=True, capture_output=True)
    assert result.returncode == 1
    assert run('git', 'rev-parse', 'HEAD', cwd=work) == before
    assert (work / 'notes').read_text() == 'local work'
    assert not calls.exists() or 'compose up' not in calls.read_text()
