"""Exercise the shipped demo script against the real API, no mock database writes."""
import importlib.util
from pathlib import Path

import pytest

spec = importlib.util.spec_from_file_location('create_demo', Path(__file__).parents[2] / 'scripts/create-demo.py')
demo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(demo)


def adapter(client):
    def request(path, data=None, method=None):
        response = client.request(method or ('POST' if data is not None else 'GET'), '/api' + path, json=data)
        if response.status_code >= 400:
            raise demo.DemoError(f'HTTP {response.status_code}')
        return response.json() if response.content else None
    return request


def test_new_demo_and_collision_preserve_data(raw_client, monkeypatch):
    monkeypatch.setenv('AUTH_COOKIE_SECURE', 'false')
    api = adapter(raw_client)
    demo.create_profile(api, 'demo_volkov', 'private-demo-password')
    task = api('/tasks', {'title': 'Не менять'})
    with pytest.raises(demo.DemoError, match='409'):
        demo.create_profile(api, 'demo_volkov', 'another-password')
    assert api('/tasks') == [task]
    assert api('/auth/me')['username'] == 'demo_volkov'


@pytest.mark.parametrize('url', ['http://example.org', 'http://localhost/api', 'https://x/?secret=1',
    'https://user:password@example.org', 'file:///tmp/test'])
def test_reject_unsafe_demo_destinations(url):
    with pytest.raises(demo.DemoError):
        demo.Api(url)


def test_sample_curriculum_dates_and_account_isolation(raw_client, monkeypatch):
    from datetime import date
    monkeypatch.setenv('AUTH_COOKIE_SECURE', 'false')
    api = adapter(raw_client)
    demo.create_profile(api, 'demo_curriculum', 'private-demo-password')
    # A month/year boundary must still produce future deadlines and aware event times.
    demo.populate_study(api, date(2026, 12, 31))
    assert len(api('/tasks')) == 3
    assert sum(row['completed'] for row in api('/tasks')) == 1
    assert len(api('/subjects')) == 2
    assert api('/deadlines')[0]['due_date'] == '2027-01-02'
    event = api('/events')[0]
    assert event['starts_at'] == '2026-12-31T13:00:00Z'
    assert event['title'].startswith('[Демо]')
    assert {row['weekday'] for row in api('/lessons')} == {3, 4}
    assert api('/pomodoro/history') == []
    api('/auth/logout', {})
    demo.create_profile(api, 'demo_empty', 'private-demo-password')
    archive = api('/export/study')
    assert all(not rows for rows in archive['data'].values())


def test_demo_routines_do_not_invent_progress(raw_client, monkeypatch):
    from datetime import date
    monkeypatch.setenv('AUTH_COOKIE_SECURE', 'false')
    api = adapter(raw_client)
    demo.create_profile(api, 'demo_routines', 'private-demo-password')
    day = date.fromisoformat(api('/dashboard')['day'])
    demo.populate_routines(api, day)
    assert len(api('/habits')) == 2
    summary = api('/dashboard')
    assert summary['habits_today'] == {'total': 2, 'completed': 0}
    assert all(row['seconds'] == row['sessions'] == 0 for row in summary['focus_week'])
    archive = api('/export/study')['data']
    assert archive['habit_days'] == archive['focus_sessions'] == archive['occurrences'] == []
    template = api('/recurring-tasks')[0]
    period = {'from_day': day.isoformat(), 'through': day.isoformat()}
    assert api(f"/recurring-tasks/{template['id']}/generate", period)['created'] == 1
    assert api(f"/recurring-tasks/{template['id']}/generate", period)['created'] == 0
