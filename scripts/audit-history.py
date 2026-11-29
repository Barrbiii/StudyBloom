"""Read-only Git evidence for PROJECT_STATUS. Run git fetch --prune origin first."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess


def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args], text=True, stderr=subprocess.PIPE).strip()


def collect(repo, since=None):
    if git(repo, 'rev-parse', '--is-shallow-repository') == 'true':
        raise ValueError('Неполная история: сначала git fetch --unshallow origin.')
    base = git(repo, 'rev-parse', '--verify', '--end-of-options', since + '^{commit}') if since else None
    refs = git(repo, 'for-each-ref', '--format=%(refname)', 'refs/remotes/origin/').splitlines()
    refs = [ref for ref in refs if ref != 'refs/remotes/origin/HEAD']
    if 'refs/remotes/origin/main' not in refs:
        raise ValueError('Нет origin/main: сначала git fetch --prune origin.')
    evidence = []
    for ref in sorted(refs):
        sha = git(repo, 'rev-parse', ref)
        total = int(git(repo, 'rev-list', '--count', sha))
        merges = int(git(repo, 'rev-list', '--count', '--merges', sha))
        row = {'branch': ref.removeprefix('refs/remotes/origin/'), 'sha': sha,
            'reachable': total, 'merges': merges, 'non_merges': total - merges}
        if base:
            ancestor = subprocess.run(['git', '-C', str(repo), 'merge-base', '--is-ancestor', base, sha],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if ancestor.returncode not in (0, 1):
                raise ValueError('Не удалось проверить предка ветки.')
            if ancestor.returncode == 0:
                changes = git(repo, 'rev-list', '--reverse', sha, '^' + base).splitlines()
                row['since'] = {'base': base, 'commits': changes, 'missing_model': [], 'empty_non_merges': []}
                for commit in changes:
                    message = git(repo, 'show', '-s', '--format=%B', commit)
                    if 'OpenAI GPT-6' not in message:
                        row['since']['missing_model'].append(commit)
                    parents = git(repo, 'show', '-s', '--format=%P', commit).split()
                    if len(parents) <= 1 and not git(repo, 'diff-tree', '--root', '--no-commit-id', '--name-only', '-r', commit):
                        row['since']['empty_non_merges'].append(commit)
            else:
                row['since'] = None  # Old branch predates this run; do not subtract unrelated counts.
        evidence.append(row)
    return {'observed_at_utc': datetime.now(timezone.utc).isoformat(), 'source': 'local origin refs; fetch required',
        'note': 'Истории пересекаются: не складывать. Без merge не означает автоматически содержательный.',
        'working_branches': len(evidence) - 1, 'branches': evidence}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path('.'))
    parser.add_argument('--since', help='SHA начала запуска для проверки новых коммитов и отметки модели')
    args = parser.parse_args()
    try:
        report = collect(args.repo, args.since)
    except (subprocess.CalledProcessError, ValueError) as error:
        parser.exit(2, f'История не проверена: {error}\n')
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return int(any(row.get('since') and (row['since']['missing_model'] or row['since']['empty_non_merges'])
        for row in report['branches']))


if __name__ == '__main__':
    raise SystemExit(main())
