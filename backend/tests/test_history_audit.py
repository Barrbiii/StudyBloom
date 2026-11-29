import importlib.util
from pathlib import Path
import subprocess

import pytest

spec = importlib.util.spec_from_file_location('audit_history', Path(__file__).parents[2] / 'scripts/audit-history.py')
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def test_graph_counts_do_not_sum_shared_ancestry_and_find_bad_commits(tmp_path):
    def git(*args):
        return subprocess.check_output(['git', '-C', str(tmp_path), *args], text=True).strip()
    git('init', '-b', 'main')
    git('config', 'user.name', 'Test')
    git('config', 'user.email', 'test@example.org')
    (tmp_path / 'base').write_text('base')
    git('add', '.')
    git('commit', '-m', 'Начало')
    base = git('rev-parse', 'HEAD')
    git('switch', '-c', 'feature/one')
    (tmp_path / 'feature').write_text('feature')
    git('add', '.')
    git('commit', '-m', 'Полезная функция — OpenAI GPT-6')
    branch = git('rev-parse', 'HEAD')
    git('switch', 'main')
    git('merge', '--no-ff', 'feature/one', '-m', 'Объединена функция — OpenAI GPT-6')
    git('commit', '--allow-empty', '-m', 'Ошибка без отметки модели')
    bad = git('rev-parse', 'HEAD')
    git('update-ref', 'refs/remotes/origin/main', 'HEAD')
    git('update-ref', 'refs/remotes/origin/feature/one', branch)
    git('update-ref', 'refs/remotes/origin/feature/old', base)
    report = audit.collect(tmp_path, base)
    assert report['working_branches'] == 2
    main = next(row for row in report['branches'] if row['branch'] == 'main')
    assert (main['reachable'], main['non_merges'], main['merges']) == (4, 3, 1)
    assert main['since']['missing_model'] == main['since']['empty_non_merges'] == [bad]
    feature = next(row for row in report['branches'] if row['branch'] == 'feature/one')
    assert (feature['reachable'], feature['non_merges'], feature['merges']) == (2, 2, 0)
    assert feature['since']['commits'] == [branch]
    assert feature['since']['missing_model'] == []


def test_shallow_history_is_not_reported_as_complete(tmp_path):
    subprocess.run(['git', 'init', str(tmp_path)], check=True, capture_output=True)
    (tmp_path / '.git/shallow').write_text('a' * 40 + '\n')
    with pytest.raises(ValueError, match='Неполная история'):
        audit.collect(tmp_path)
