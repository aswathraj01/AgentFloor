"""Opt-in Linux Codex runner. No inherited credentials, repo imports or raw logs."""
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import threading
import time

ROLES = ('frontend', 'backend', 'design', 'analytics', 'game production',
         'gameplay', 'animation', 'playtesting')
ENV = dict(PATH='/usr/bin:/bin', HOME='/home/user', CODEX_HOME='/home/codex',
           LANG='C.UTF-8', OLLAMA_HOST='http://127.0.0.1:11434')


def isolate(executable, folder):
    return [
        '/usr/bin/bwrap', '--die-with-parent', '--unshare-pid', '--unshare-ipc',
        '--unshare-uts', '--cap-drop', 'ALL', '--ro-bind', '/usr', '/usr',
        '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib',
        '--symlink', 'usr/lib64', '/lib64', '--proc', '/proc', '--dev', '/dev',
        '--tmpfs', '/tmp', '--tmpfs','/home','--dir', '/home/user', '--dir', '/home/codex',
        '--ro-bind', str(executable), '/codex', '--bind', str(folder), '/work',
        '--chdir', '/work', '--', '/codex'
    ]


def validate_tag(model):
    if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}', model) or 'cloud' in model.lower():
        raise ValueError('Use a preinstalled local model tag')


def check(executable, model, folder):
    validate_tag(model)
    if not executable.is_absolute() or not executable.is_file():
        raise ValueError('Provide an absolute trusted standalone Codex executable')
    result = subprocess.run(isolate(executable, folder) + ['-a', 'never', 'exec', '--help'],
                            env=ENV, capture_output=True, timeout=10)
    flags = [b'--json', b'--ephemeral', b'--ignore-user-config', b'--ignore-rules',
             b'--sandbox', b'--oss', b'--local-provider', b'--skip-git-repo-check']
    if result.returncode or not all(f in result.stdout for f in flags):
        raise ValueError('Incompatible Codex or Linux isolation unavailable')


    # Exercise the actual CLI sandbox without opening a model session.
    with tempfile.TemporaryDirectory(dir=folder) as probe:
        result = subprocess.run(
            isolate(executable, probe) + [
                '--sandbox', 'workspace-write', '-c',
                'sandbox_workspace_write.network_access=false',
                'sandbox', 'linux', '/usr/bin/touch', '/work/probe'
            ], env=ENV, capture_output=True, timeout=15)
        if result.returncode or not (Path(probe)/'probe').is_file():
            raise ValueError('Codex Linux sandbox probe failed. Check nested user, PID and network namespaces.')


def record(job, message):
    timestamp = time.time_ns() // 1_000_000
    job['lastActivity'] = timestamp
    job['events'].append(dict(at=time.strftime('%H:%M:%S', time.localtime(timestamp / 1000)),
                              timestamp=timestamp, message=message))
    del job['events'][:-40]


def evidence(event):
    """Never copy arbitrary strings (including file names) from JSONL."""
    kind = event.get('type')
    if kind == 'turn.started':
        return 'Turn started'
    if kind in ('turn.failed', 'error'):
        return 'CLI reported an error'
    if kind not in ('item.started', 'item.completed'):
        return
    item = event.get('item', {})
    if item.get('type') == 'command_execution':
        if kind == 'item.started':
            return 'Sandbox command started'
        code = item.get('exit_code')
        return 'Command exited' + (f' ({code})' if type(code) is int and -255 <= code <= 255 else '')
    if item.get('type') == 'file_change' and kind == 'item.completed':
        changes = item.get('changes')
        if isinstance(changes, list):
            return f'CLI reported {len(changes)} file change(s)'


def finish(job, status, message):
    job['status'] = status
    job['phase'] = 'Awaiting review' if status == 'Done' else status
    if status in ('Failed', 'Timed out'):
        job['failure'] = message
    record(job, message)
    job['end'] = job['lastActivity']


def stop(job, status, message=None):
    # Called under the server lock. PID namespace also covers detached children.
    if job['status'] != 'Running':
        return
    try:
        if job['process'].poll() is None:
            os.killpg(job['process'].pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    finish(job, status, message or status)


def review(folder):
    """Inspect after the process exits. Never return source, paths or diagnostics."""
    try:
        child = subprocess.run(
            [sys.executable, '-I', '-S', '-B',
             str(Path(__file__).with_name('inspect_output.py')), str(folder)],
            env={}, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, timeout=4, check=True)
        report = json.loads(child.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        return False, None, 'Output check unavailable or limit exceeded'
    if report.get('unsafe'):
        return False, report, 'Unsafe links or special files detected · review blocked'
    if not report['files']:
        return False, report, 'No nonempty deliverable files found'
    if report['invalid']:
        return False, report, 'Syntax check failed · revise output'
    return True, report, 'Output inspected · owner review required'


def monitor(job, lock, folder, seconds):
    proc = job['process']
    def expire():
        with lock:
            if job['phase'] != 'Checking output':
                stop(job, 'Timed out', 'CLI time limit reached · review partial output')
    timer = threading.Timer(seconds, expire)
    timer.start()
    complete = failed = False
    try:
        with proc.stdout:
            while line := proc.stdout.readline(1024*1024+1):
                if len(line) > 1024*1024:
                    raise ValueError
                obj = json.loads(line)
                if not isinstance(obj, dict) or not isinstance(obj.get('type'), str):
                    raise ValueError
                if not isinstance(obj.get('item', {}), dict):
                    raise ValueError
                message = evidence(obj)
                complete |= obj.get('type') == 'turn.completed'
                failed |= obj.get('type') in ('error', 'turn.failed')
                with lock:
                    if job['status'] != 'Running':
                        return
                    if message:
                        job['phase'] = 'Working'
                        item = obj.get('item', {})
                        if (obj['type'] == 'item.completed'
                                and item.get('type') == 'command_execution'):
                            code = item.get('exit_code')
                            job['commands'] += 1
                            if type(code) is int and -255 <= code <= 255 and code != 0:
                                job['nonzeroExits'] += 1
                        record(job, message)
        # Reap and signal under the same lock. Do not signal a reused process ID
        # if a user cancels during the independent inspection.
        while True:
            with lock:
                if job['status'] != 'Running':
                    return
                result = proc.poll()
                if result is not None:
                    timer.cancel()
                    if failed:
                        finish(job, 'Failed', 'CLI reported a failed turn or error')
                        return
                    if result:
                        finish(job, 'Failed', f'CLI exited with code {result}')
                        return
                    if not complete:
                        finish(job, 'Failed', 'CLI exited without confirming completion')
                        return
                    job['phase'] = 'Checking output'
                    record(job, 'CLI exited · inspecting output')
                    break
            time.sleep(.05)
        ok, report, message = review(folder)
        with lock:
            if job['status'] != 'Running':
                return
            job['inspection'] = report
            finish(job, 'Done' if ok else 'Failed', message)
    except (ValueError, RecursionError):
        with lock:
            stop(job, 'Failed', 'Invalid or oversized CLI event')
    except Exception:
        with lock:
            stop(job, 'Failed', 'Worker monitoring or inspection failed')
    finally:
        timer.cancel()
        proc.wait()


def launch(config, root, slot, project, task, uid, lock, seconds=300):
    executable, model = config
    folder = root / uid
    folder.mkdir(mode=0o700)
    args = isolate(executable, folder) + [
        '-a', 'never', 'exec', '--sandbox', 'workspace-write',
        '--ignore-user-config', '--ignore-rules', '--ephemeral', '--json',
        '--skip-git-repo-check', '--oss', '--local-provider', 'ollama', '-m', model,
        '-c', 'sandbox_workspace_write.network_access=false',
        '-c', 'web_search="disabled"', '-'
    ]
    prompt = f'Role: {ROLES[slot]}. Create a standalone implementation in /work. Test locally.\n{task}'
    proc = subprocess.Popen(args, cwd=folder, env=ENV, start_new_session=True,
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, shell=False)
    started = time.time_ns() // 1_000_000
    job = dict(process=proc, id=uid, status='Running', phase='Starting',
               started=started, lastActivity=started, deadline=started + int(seconds*1000),
               commands=0, nonzeroExits=0, failure=None,
               events=[], project=project, task=task, coding=True)
    try:
        with proc.stdin:
            proc.stdin.write(prompt.encode())
        threading.Thread(target=monitor, args=(job, lock, folder, seconds), daemon=True).start()
    except Exception:
        stop(job, 'Failed')
        proc.wait()
        raise
    return job
