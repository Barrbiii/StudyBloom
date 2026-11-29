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
