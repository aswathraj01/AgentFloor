"""Offline runner diagnostics. Only metadata requests to the fixed loopback daemon."""
import http.client
import json
from pathlib import Path
import subprocess
import sys
import tempfile

import coding


class Unavailable(ValueError):
    pass


def metadata(path, body=None):
    client = http.client.HTTPConnection('127.0.0.1', 11434, timeout=3)
    try:
        client.request('GET' if body is None else 'POST', path,
                       None if body is None else json.dumps(body),
                       {'Content-Type': 'application/json'})
        response = client.getresponse()
        if response.status != 200:
            raise Unavailable('Ollama metadata unavailable. Check the local daemon version and tag.')
        raw = response.read(2_000_001)
        if len(raw) <= 2_000_000:
            data = json.loads(raw)
            if isinstance(data, dict):
                return data
    except (OSError, http.client.HTTPException):
        raise Unavailable('Check local Ollama on 127.0.0.1 port 11434.') from None
    except (json.JSONDecodeError, UnicodeError, RecursionError):
        pass
    finally:
        client.close()
    raise Unavailable('Invalid or oversized Ollama metadata.')


def require_model(tag):
    coding.validate_tag(tag)
    models = metadata('/api/tags').get('models')
    if not isinstance(models, list):
        raise Unavailable('Invalid Ollama model list.')
    match = next((m for m in models if isinstance(m, dict) and m.get('name') == tag), None)
    if not match:
        raise Unavailable('Exact tag missing. Choose an installed tag from ollama list.')
    info = metadata('/api/show', {'model': tag})
    if any(row.get(k) for row in (match, info) for k in ('remote_host', 'remote_model')):
        raise Unavailable('Remote models are disabled.')
    caps = info.get('capabilities')
    if not isinstance(caps, list) or 'tools' not in caps or 'completion' not in caps:
        raise Unavailable('Choose a local model advertising completion and tools.')


def main(args):
    if len(args) != 2:
        sys.exit('Usage: python3 readiness.py /absolute/path/to/codex MODEL:TAG')
    exe, tag = args
    failed = False
    with tempfile.TemporaryDirectory() as tmp:
        for name, probe in [('CLI and Linux sandbox', lambda: coding.check(Path(exe), tag, tmp)),
                            ('Ollama metadata', lambda: require_model(tag))]:
            try:
                probe()
                print(name, 'OK')
            except (ValueError, OSError, subprocess.SubprocessError) as exc:
                print(name, 'BLOCKED', exc)
                failed = True
    print('No inference requested. Verify cloud is disabled in the daemon separately.')
    return int(failed)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
