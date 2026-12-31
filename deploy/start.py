import os
import signal
import subprocess
import sys
import time
from urllib.parse import urlsplit, unquote

def connection(url):
    u = urlsplit(url.strip())
    if (u.scheme not in ("postgres", "postgresql") or not u.hostname
            or not u.hostname.endswith(".neon.tech") or not u.username
            or not u.password or not u.path.strip("/")):
        raise ValueError("Expected Neon PostgreSQL URI")
    def quote(value):
        return '"' + unquote(value).replace('"', '""') + '"'
    return (f'Host={u.hostname};Port={u.port or 5432};Database={quote(u.path[1:])};'
            f'Username={quote(u.username)};Password={quote(u.password)};'
            'SSL Mode=VerifyFull;Maximum Pool Size=5;Timeout=30')

def main():
    try:
        db = connection(os.environ['DATABASE_URL'])
    except (ValueError, KeyError):
        sys.exit("Check DATABASE_URL. Paste the Neon URI only, without psql or quotes.")
    common = {k: os.environ[k] for k in ('PATH','HOME','LANG','PYTHONDONTWRITEBYTECODE','DOTNET_gcServer','OCR_LANGS') if k in os.environ}
    ai = {**common, **{k:v for k,v in os.environ.items() if k.startswith(("OPENAI_","SECONDARY_"))}, 'EMBEDDING_PROVIDER':'local'}
    api = {**common, **{k:os.environ[k] for k in ('Jwt__Secret',)},
           **{k:os.environ[k] for k in ('GOOGLE_CLIENT_ID','RESEND_API_KEY','EMAIL_FROM','ADMIN_USER_ID','PADDLE_KEY','PADDLE_TOKEN','PADDLE_PRO','PADDLE_PREMIUM','PADDLE_SECRET') if k in os.environ},
           'SECONDARY_ENABLED':'true' if os.getenv('SECONDARY_BASE_URL') and os.getenv('SECONDARY_API_KEY') else 'false','VerifyEmail':'true','ConnectionStrings__Default':db, 'Demo__Enabled':os.getenv('Demo__Enabled','true'),
           'Ai__BaseUrl':'http://127.0.0.1:8000',
           'ASPNETCORE_URLS':'http://0.0.0.0:'+os.getenv('PORT','10000')}
    children = []
    def stop(*args):
        raise SystemExit(0)
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig,stop)
    try:
        children.append(subprocess.Popen([sys.executable,'-m','uvicorn','main:app','--host','127.0.0.1','--port','8000'],cwd='/app/ai',env=ai))
        children.append(subprocess.Popen(['dotnet','DocuMind.Api.dll'],env=api))
        while all(p.poll() is None for p in children):
            time.sleep(1)
        sys.exit("A service stopped. Check the preceding logs.")
    finally:
        for p in children:
            if p.poll() is None:
                p.terminate()
        for p in children:
            try:
                p.wait(timeout=5)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()

if __name__ == '__main__':
    main()
