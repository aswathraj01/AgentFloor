"""Single owner loopback service. Workers only produce text."""
import readiness
import concurrent.futures, coding, signal, time, json, os, re, secrets, subprocess, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE = Path(__file__).resolve().parent
HOST = '127.0.0.1:8741'
TOKEN = secrets.token_urlsafe()
jobs = {}
lock = threading.Lock()
root = None
assistant = None
config = None
launcher = concurrent.futures.ThreadPoolExecutor(max_workers=1)


def run(slot, job, fd):
    with job['process'] as proc:
        try:
            for line in proc.stdout:
                with lock:
                    if job['status'] == 'Running':
                        job['events'].append(dict(json.loads(line), at=time.strftime("%H:%M:%S")))
            with lock:
                if job['status'] != 'Running':
                    return
                if proc.wait() or not job['events']:
                    raise ValueError
                name, code = job['events'][-1]['file'], job['events'][-1]['code']
                out = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=fd)
                with os.fdopen(out, 'w') as f:
                    f.write(code)
                job['events'].append(dict(at=time.strftime("%H:%M:%S"), message='Created ' + name))
                job['status'] = 'Done'
                job["end"]=int(time.time()*1000)
        except Exception:
            job['status'] = 'Failed'
        finally:
            os.close(fd)


def action(data):
    slot = data['slot']
    if root is None or type(slot) != int or not 0 <= slot < 8:
        raise ValueError
    job = jobs.get(slot)
    if data['action'] == 'cancel':
        if job and job['id'] == data['id'] and job['status'] == 'Running':
            if job.get('coding'):
                coding.stop(job,'Cancelled')
                return
            job['status'] = 'Cancelled'
            job["end"]=int(time.time()*1000)
            job['process'].terminate()
        return
    if data.get('previousJob') != (job['id'] if job else None):
        raise ValueError
    project, task = data['project'], data['task']
    if (data['action'] != 'start' or not re.fullmatch('[A-Za-z0-9][A-Za-z0-9 _-]{0,31}', project)
            or not task.strip() or len(task) > 160 or job and job['status'] == 'Running'):
        raise ValueError
    uid = secrets.token_hex(6)
    if config:
        if data.get('approveModel') != config[1]:
            raise ValueError
        jobs[slot] = launcher.submit(coding.launch, config, root, slot, project, task, uid, lock).result()
        return
    if data.get('approveModel'):
        raise ValueError
    folder = root / project
    folder.mkdir(mode=0o700, exist_ok=True)
    fd = os.open(folder, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        proc = subprocess.Popen([sys.executable, '-I', '-u', str(BASE/'worker.py'), str(slot), uid],
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
                                cwd=BASE, env={}, encoding='utf8')
        proc.stdin.write(json.dumps(task))
        proc.stdin.close()
    except Exception:
        os.close(fd)
        raise
    jobs[slot] = dict(started=int(time.time()*1000),process=proc, status='Running', events=[], id=uid, task=task, project=project)
    threading.Thread(target=run, args=(slot, jobs[slot], fd), daemon=True).start()


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, mime='application/json', status=200):
        self.send_response(status)
        self.send_header('Content-Type', mime+'; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        if self.headers.get('Host') != HOST or self.headers.get('Sec-Fetch-Site') == 'cross-site':
            return self.send_error(403)
        if self.path == '/state':
            with lock:
                public = {i:{k:v for k,v in j.items() if k!='process'} for i,j in jobs.items()}
                return self.reply(json.dumps(dict(model=config[1] if config else None, assistant=bool(assistant),enabled=bool(root), token=TOKEN, jobs=public)))
        mime = {'/':'text/html', '/app.js':'text/javascript', '/office.css':'text/css','/three.min.js':'text/javascript','/scene.js':'text/javascript'}.get(self.path)
        if mime:
            return self.reply((BASE/(self.path[1:] or 'index.html')).read_text(encoding='utf-8'), mime)
        self.send_error(404)

    def do_POST(self):
        if (self.path not in ("/job","/ask") or self.headers.get('Host') != HOST or
                self.headers.get('Origin') != 'http://'+HOST or self.headers.get('X-Owner') != TOKEN):
            return self.send_error(403)
        try:
            size = int(self.headers['Content-Length'])
            if not 0 < size <= 16384:
                raise ValueError
            data = json.loads(self.rfile.read(size))
            if self.path == "/ask":
                if not assistant: return self.send_error(404)
                return self.reply(json.dumps(assistant(data["query"],data["rows"],data["selected"])))
            # Keep cancellation and status polling independent of daemon latency.
            if config and data.get('action') == 'start' and data.get('approveModel') == config[1]:
                try:
                    readiness.require_model(config[1])
                except readiness.Unavailable as exc:
                    return self.reply(json.dumps({'reason': str(exc)}), status=503)
            with lock:
                action(data)
            self.reply('{}')
        except (ValueError, TypeError, KeyError, AttributeError, OSError):
            self.reply('{}', status=400)


if __name__ == '__main__':
    if os.getenv("AGENTFLOOR_ASSISTANT"):
        import runpy
        assistant=runpy.run_path(os.environ["AGENTFLOOR_ASSISTANT"])["answer"]
    if len(sys.argv)==5 and sys.argv[1]=='--codex':
        if sys.platform!='linux':
            sys.exit('Coding disabled: Linux with bubblewrap required')
        root = Path(sys.argv[2]).absolute()
        config = (Path(sys.argv[3]),sys.argv[4])
        try:
            readiness.require_model(config[1])
            root.mkdir(mode=0o700)
            coding.check(*config,root)
        except (ValueError,OSError,subprocess.SubprocessError) as exc:
            sys.exit('Coding disabled: '+str(exc))
        print('Codex · confirm each local Ollama job in the browser',flush=True)
    elif len(sys.argv) > 1:
        if len(sys.argv)!=3 or sys.argv[1]!='--output' or os.name!='posix':
            sys.exit('Usage on POSIX: python3 server.py --output NEW_DIRECTORY')
        root = Path(sys.argv[2]).absolute()
        root.mkdir(mode=0o700)
    print('http://'+HOST, flush=True)
    def shutdown(*args):
        raise SystemExit
    signal.signal(signal.SIGTERM,shutdown)
    with ThreadingHTTPServer(('127.0.0.1',8741),Handler) as server:
        try:
            server.serve_forever()
        finally:
            with lock:
                for job in jobs.values():
                    if job.get('coding'):
                        coding.stop(job,'Cancelled')
                    elif job['status']=='Running':
                        job['process'].terminate()
