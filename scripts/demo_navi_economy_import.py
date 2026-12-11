#!/usr/bin/env python3
"""Exercise the import HTTP handler and PostgreSQL with synthetic fixture data."""
import base64
import concurrent.futures
import hashlib
import http.server
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
READER = '71000000-0000-4000-8000-000000000003'
OTHER = '71000000-0000-4000-8000-000000000002'
OWNER = '71000000-0000-4000-8000-000000000001'
GROUP = '75500000-0000-4000-8000-000000000001'
OTHER_GROUP = '75500000-0000-4000-8000-000000000002'
OTHER_INVOICE = '75500000-0000-4000-8000-000000000003'
CONTAINER = 'hestia-navi-economy-' + secrets.token_hex(8)


class SyntheticAuth(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        user = {'Bearer reader.test.jwt': READER, 'Bearer other.test.jwt': OTHER}.get(
            self.headers.get('Authorization')
        )
        self.send_response(200 if user else 401)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps({'id': user, 'is_anonymous': False}).encode())


def docker(args, payload=None, environment=None):
    result = subprocess.run(['docker', *args], input=payload, env=environment,
                            check=False, capture_output=True, timeout=60)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace'))
    return result.stdout.decode().strip()


def sql(source):
    return docker(['exec', '-i', CONTAINER, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres'],
                  source.encode())


def wait_for(operation):
    for attempt in range(100):
        try:
            return operation()
        except (OSError, RuntimeError):
            if attempt == 99:
                raise
            time.sleep(.15)


def post(port, bearer, action, expected, **payload):
    req = urllib.request.Request(f'http://127.0.0.1:{port}/functions/v1/navi-economy-import',
        data=json.dumps({'action': action, **payload}).encode(),
        headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + bearer})
    try:
        with urllib.request.urlopen(req, timeout=15) as result:
            status, details = result.status, json.load(result)
    except urllib.error.HTTPError as error:
        status, details = error.code, json.load(error)
    if expected is not None:
        assert status == expected, (action, expected, status, details)
    return status, details


def original_pdf(label):
    objects = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 4 0 R >>',
        b'<< /Length 0 >>\nstream\nendstream',
    ]
    pdf = b'%PDF-1.4\n%' + label + b'\n'
    offsets = []
    for number, content in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += f'{number} 0 obj\n'.encode() + content + b'\nendobj\n'
    start = len(pdf)
    pdf += b'xref\n0 5\n0000000000 65535 f \n'
    for offset in offsets:
        pdf += f'{offset:010d} 00000 n \n'.encode()
    pdf += f'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n'.encode()
    return base64.b64encode(pdf).decode()


def verify(port):
    owner = 'reader.test.jwt'
    outsider = 'other.test.jwt'
    token = secrets.token_urlsafe(32)
    digest = lambda item: hashlib.sha256(item.encode()).hexdigest()
    candidate = {'kind': 'verified_supplier_notice', 'provider': 'Proveedor sintético',
                 'amount_cents': 2345, 'period_start': '2026-11-01', 'period_end': '2026-11-30'}
    pdf = original_pdf(b'synthetic original')
    call = lambda bearer, action, expected, **kwargs: post(port, bearer, action, expected, **kwargs)[1]

    call(outsider, 'switch', 403, enabled=True)
    call(outsider, 'dashboard', 403)
    call('invalid.test.jwt', 'dashboard', 401)
    call(token, 'request', 403)
    call(owner, 'switch', 200, enabled=True)

    rejected = secrets.token_urlsafe(32)
    rid = call(rejected, 'request', 201)['id']
    call(outsider, 'approve', 403, id=rid)
    call(owner, 'reject', 200, id=rid)
    call(rejected, 'notice', 403, source=digest('rejected'), **candidate)
    call(rejected, 'request', 403)

    device = call(token, 'request', 201)['id']
    assert call(token, 'request', 200)['id'] == device
    call(token, 'notice', 403, source=digest('first'), **candidate)
    call(owner, 'approve', 200, id=device)
    call(owner, 'approve', 404, id=device)
    for invalid in [{'kind': 'unverified_bank_charge'}, {'amount_cents': None}, {'period_end': None}]:
        call(token, 'notice', 422, source=digest('invalid'), **{**candidate, **invalid})
    call(token, 'notice', 400, source=digest('foreign'), dwelling_id=OTHER_GROUP, **candidate)
    call(token, 'attach', 404, id=OTHER_INVOICE, filename='foreign.pdf', pdf=pdf)
    call(owner, 'download', 404, id=OTHER_INVOICE)

    def retry_notice(_):
        return post(port, token, 'notice', None, source=digest('first'), **candidate)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(retry_notice, range(8)))
    assert sorted(status for status, _ in results) == [200] * 7 + [201]
    assert len({row['id'] for _, row in results}) == 1
    invoice_id = results[0][1]['id']
    assert call(owner, 'dashboard', 200)['totals'] == {'2026-11': 2345}
    call(owner, 'download', 404, id=invoice_id)
    call(token, 'attach', 422, id=invoice_id, filename='original.pdf', pdf='eA==')
    assert call(token, 'get', 200, id=invoice_id)['evidence'] == 'email_confirmed'
    # Inject a database failure after the bytes are inserted but before the link commits.
    sql("alter table public.invoices add constraint fixture_reject_filename check (filename <> 'rollback.pdf');")
    call(token, 'attach', 503, id=invoice_id, filename='rollback.pdf', pdf=pdf)
    assert sql('select count(*) from navi_economy.originals;') == '0'
    call(owner, 'download', 404, id=invoice_id)
    attached = call(token, 'attach', 200, id=invoice_id, filename='original.pdf', pdf=pdf)
    assert attached['id'] == invoice_id and attached['evidence'] == 'with_pdf'
    assert call(owner, 'dashboard', 200)['totals'] == {'2026-11': 2345}
    assert base64.b64decode(call(owner, 'download', 200, id=invoice_id)['pdf']) == base64.b64decode(pdf)
    call(token, 'attach', 200, id=invoice_id, filename='original.pdf', pdf=pdf)
    different = original_pdf(b'different synthetic original')
    call(token, 'attach', 409, id=invoice_id, filename='original.pdf', pdf=different)
    call(token, 'notice', 409, source=digest('first'), **{**candidate, 'amount_cents': 999})
    call(token, 'notice', 201, source=digest('second'), **candidate)
    call(token, 'notice', 429, source=digest('third'), **candidate)
    call(owner, 'revoke', 200, id=device)
    call(token, 'get', 403, id=invoice_id)

    renewed = secrets.token_urlsafe(32)
    renewal = call(renewed, 'request', 201)['id']
    call(owner, 'approve', 200, id=renewal)
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        statuses = list(pool.map(lambda _: post(port, renewed, 'get', None, id=invoice_id)[0], range(110)))
    assert set(statuses) == {200, 429}
    assert sql('select operations from navi_economy.quota;') == '100'
    call(owner, 'switch', 200, enabled=False)
    call(renewed, 'get', 403, id=invoice_id)
    call(owner, 'switch', 200, enabled=True)
    call(renewed, 'get', 403, id=invoice_id)

    # Fixtures force an expired clock and probe RLS. All Economy writes above use HTTP.
    expired = secrets.token_urlsafe(32)
    sql(f"insert into navi_economy.requests (token_digest, state, expires_at) values "
        f"('{digest(expired)}', 'approved', clock_timestamp() - interval '1 second');")
    call(expired, 'get', 403, id=invoice_id)
    assert sql(f"select amount_cents from public.invoices where id='{OTHER_INVOICE}';") == '999'
    assert sql('select count(*) from public.expenses;') == '29'
    assert sql('select count(*) from navi_economy.originals;') == '1'
    assert sql(f"set role authenticated; set request.jwt.claims='{{\"sub\":\"{OTHER}\"}}'; "
               f"select public.economy_original('{invoice_id}') is null;") == 't'
    assert sql(f"set role authenticated; set request.jwt.claims='{{\"sub\":\"{OWNER}\"}}'; "
               f"select public.economy_original('{invoice_id}') is not null;") == 't'
    print('HTTP: confirmed notice + original count once, 8 concurrent retries = 1 invoice,')
    print('other account/group denied, rejection/revocation/expiry denied, shared quota = 100.')

def main():
    auth = http.server.ThreadingHTTPServer(('127.0.0.1', 0), SyntheticAuth)
    thread = threading.Thread(target=auth.serve_forever, daemon=True)
    thread.start()
    worker = None
    try:
        docker(['run','--rm','-d','--name',CONTAINER,'-p','127.0.0.1::5432','-e','POSTGRES_PASSWORD',
                'postgres:17.7-alpine'], environment={**os.environ,'POSTGRES_PASSWORD':secrets.token_hex(20)})
        wait_for(lambda: docker(['exec',CONTAINER,'pg_isready','-h','127.0.0.1','-U','postgres']))
        sql((ROOT/'db/demo/supabase-shims.sql').read_text())
        migration = (ROOT/'db/migrations/20261211150000_navi_economy_import.sql').read_text()
        body = migration.removeprefix('begin;\n\n').removesuffix('commit;\n')
        schema = (ROOT/'db/schema.sql').read_text()
        assert body in schema
        sql(schema.replace(body, ''))
        sql(migration)
        sql((ROOT/'db/demo/navi-expenses.sql').read_text())
        password = secrets.token_hex(24)
        sql(f"""set log_min_error_statement='panic';
          alter role hestia_navi_economy login password '{password}';
          insert into public.expense_groups (id,user_id,dwelling_id,name) values
            ('{GROUP}','{OWNER}','72000000-0000-4000-8000-000000000001','Casa de Navi importaciones'),
            ('{OTHER_GROUP}','{OTHER}','72000000-0000-4000-8000-000000000003','Otra casa');
          insert into navi_economy.scope(group_id) values ('{GROUP}');
          insert into public.invoices (id,user_id,expense_group_id,filename,amount_cents)
            values ('{OTHER_INVOICE}','{OTHER}','{OTHER_GROUP}','original.pdf',999);
        """)
        address = docker(['port',CONTAINER,'5432/tcp'])
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        worker = subprocess.Popen(['deno','run','--frozen',
            '--config=supabase/functions/navi-economy-import/deno.json',
            '--allow-env','--allow-net=127.0.0.1','supabase/functions/navi-economy-import/index.ts'],
            cwd=ROOT, env={**os.environ,
                'NAVI_ECONOMY_DATABASE_URL':f'postgres://hestia_navi_economy:{password}@{address}/postgres',
                'NAVI_ECONOMY_LISTEN_HOST':'127.0.0.1','NAVI_ECONOMY_LISTEN_PORT':str(port),
                'SUPABASE_URL':f'http://127.0.0.1:{auth.server_port}','SUPABASE_ANON_KEY':'synthetic-key'},
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        wait_for(lambda: post(port, 'reader.test.jwt', 'dashboard', 200))
        verify(port)
    finally:
        if worker:
            worker.terminate()
            worker.wait(timeout=10)
        subprocess.run(['docker','rm','-f',CONTAINER], capture_output=True, timeout=20)
        auth.shutdown()
        auth.server_close()


if __name__ == '__main__':
    main()
