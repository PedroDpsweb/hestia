#!/usr/bin/env python3
"""Exercise the import HTTP handler and PostgreSQL with synthetic fixture data."""
import argparse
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
import tempfile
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
OTHER_ORIGIN = '75500000-0000-4000-8000-000000000004'
MANUAL_INVOICE = '75500000-0000-4000-8000-000000000005'
DEMO_DWELLING = '75500000-0000-4000-8000-000000000006'
REAL_DWELLING = '75500000-0000-4000-8000-000000000007'
SCOPE = '75500000-0000-4000-8000-000000000008'
WEB_ORIGIN = 'https://frontend-nine-nu-sarbrlf55y.vercel.app'
OTHER_DEMO_GROUP = '75500000-0000-4000-8000-000000000009'
OTHER_OWNER_GROUP = '75500000-0000-4000-8000-000000000010'
OTHER_DEMO_INVOICE = '75500000-0000-4000-8000-000000000011'
CONTAINER = 'hestia-navi-economy-' + secrets.token_hex(8)


class SyntheticAuth(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        user = {
            'Bearer reader.test.jwt': OWNER,
            'Bearer other.test.jwt': OTHER,
            'Bearer old-reader.test.jwt': READER,
            'Bearer anonymous.test.jwt': OWNER,
        }.get(
            self.headers.get('Authorization')
        )
        self.send_response(200 if user else 401)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps({
            'id': user, 'is_anonymous': self.headers.get('Authorization') == 'Bearer anonymous.test.jwt',
        }).encode())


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
    headers = {'Content-Type': 'application/json'}
    if bearer:
        headers['Authorization'] = 'Bearer ' + bearer
    req = urllib.request.Request(f'http://127.0.0.1:{port}/functions/v1/navi-economy-import',
        data=json.dumps({'action': action, **payload}).encode(), headers=headers)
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
    candidate = {'kind': 'verified_supplier_notice', 'provider': "Fibra d'Oeste de prueba",
                 'amount_cents': 2345, 'period_start': '2026-11-01', 'period_end': '2026-11-30'}
    pdf = original_pdf(b'synthetic original')
    call = lambda bearer, action, expected, **kwargs: post(port, bearer, action, expected, **kwargs)[1]

    call('', 'request', 401)
    call(outsider, 'switch', 403, enabled=True)
    call(outsider, 'dashboard', 403)
    call('old-reader.test.jwt', 'dashboard', 403)
    target = {'dwelling_id': DEMO_DWELLING, 'group_id': GROUP}
    dashboard = call(owner, 'dashboard', 200)
    assert {key: dashboard[key] for key in target} == target
    assert dashboard['items'] == [] and dashboard['totals'] == {}
    call('invalid.test.jwt', 'dashboard', 401)
    call('anonymous.test.jwt', 'dashboard', 401)
    call(token, 'request', 403)
    call(owner, 'switch', 200, enabled=True)

    rejected = secrets.token_urlsafe(32)
    rid = call(rejected, 'request', 201)['id']
    call(outsider, 'approve', 403, id=rid, **target)
    call(owner, 'reject', 200, id=rid)
    call(rejected, 'notice', 403, source=digest('rejected'), **candidate)
    call(rejected, 'request', 403)

    device = call(token, 'request', 201)['id']
    assert call(token, 'request', 200)['id'] == device
    call(token, 'notice', 403, source=digest('first'), **candidate)
    call(owner, 'approve', 403, id=device, dwelling_id=REAL_DWELLING, group_id=OTHER_GROUP)
    call(owner, 'approve', 403, id=device, dwelling_id=DEMO_DWELLING, group_id=OTHER_DEMO_GROUP)
    call(owner, 'approve', 200, id=device, **target)
    call(owner, 'approve', 404, id=device, **target)
    for invalid in [{'kind': 'unverified_bank_charge'}, {'amount_cents': None}, {'period_end': None}]:
        call(token, 'notice', 422, source=digest('invalid'), **{**candidate, **invalid})
    call(token, 'notice', 400, source=digest('foreign'), dwelling_id=OTHER_GROUP, **candidate)
    for foreign_invoice in (OTHER_INVOICE, OTHER_DEMO_INVOICE, MANUAL_INVOICE, OTHER_ORIGIN):
        call(token, 'get', 404, id=foreign_invoice)
        call(token, 'attach', 404, id=foreign_invoice, filename='foreign.pdf', pdf=pdf)
        call(owner, 'download', 404, id=foreign_invoice)

    def retry_notice(_):
        return post(port, token, 'notice', None, source=digest('first'), **candidate)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(retry_notice, range(8)))
    assert sorted(status for status, _ in results) == [200] * 7 + [201]
    assert len({row['id'] for _, row in results}) == 1
    invoice_id = results[0][1]['id']
    scoped = call(owner, 'dashboard', 200)
    assert scoped['totals'] == {'2026-11': 2345}
    assert scoped['items'][0]['provider'] == candidate['provider']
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
    call(owner, 'approve', 200, id=renewal, **target)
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
    sql(f"insert into navi_economy.requests (scope_id, token_digest, state, expires_at) values "
        f"('{SCOPE}', '{digest(expired)}', 'approved', clock_timestamp() - interval '1 second');")
    call(expired, 'get', 403, id=invoice_id)
    assert sql(f"select amount_cents from public.invoices where id='{OTHER_INVOICE}';") == '999'
    assert sql(f"select filename from public.invoices where id='{MANUAL_INVOICE}';") == 'manual.pdf'
    assert sql(f"select filename from public.invoices where id='{OTHER_ORIGIN}';") == 'external.pdf'
    assert sql(f"select filename from public.invoices where id='{OTHER_DEMO_INVOICE}';") == 'other-group.pdf'
    assert sql('select count(*) from public.expenses;') == '29'
    assert sql('set role hestia_navi_economy; select count(*) from public.invoices;') == '2'
    assert sql("select has_schema_privilege('hestia_navi_economy', 'navi_pilot', 'USAGE');") == 'f'
    # The normal Economy queries run as the same authenticated owner for both dwellings.
    assert sql(f"set role authenticated; set request.jwt.claims='{{\"sub\":\"{OWNER}\"}}'; "
               f"select count(distinct groups.dwelling_id) from public.invoices invoices "
               f"join public.expense_groups groups on groups.id=invoices.expense_group_id "
               f"where groups.dwelling_id in ('{REAL_DWELLING}', '{DEMO_DWELLING}');") == '2'
    assert sql(f"set role authenticated; set request.jwt.claims='{{\"sub\":\"{OWNER}\"}}'; "
               f"select amount_cents from public.invoices where id='{invoice_id}' "
               f"and navi_economy_scope_id='{SCOPE}';") == '2345'
    assert sql('select count(*) from navi_economy.originals;') == '1'
    assert sql(f"set role authenticated; set request.jwt.claims='{{\"sub\":\"{OTHER}\"}}'; "
               f"select public.economy_original('{invoice_id}') is null;") == 't'
    assert sql(f"set role authenticated; set request.jwt.claims='{{\"sub\":\"{OWNER}\"}}'; "
               f"select public.economy_original('{invoice_id}') is not null;") == 't'
    print('HTTP: confirmed notice + original count once, 8 concurrent retries = 1 invoice,')
    print('Same-account real dwelling, other group, manual invoice and unrelated origin denied.')
    print('Owner sees both dwellings in Economy. Rejection/revocation/expiry denied; shared quota = 100.')
    valid_token = secrets.token_urlsafe(32)
    valid_request = call(valid_token, 'request', 201)['id']
    call(owner, 'approve', 200, id=valid_request, **target)
    return valid_token, invoice_id

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hosted-role', action='store_true')
    hosted = parser.parse_args().hosted_role
    auth = http.server.ThreadingHTTPServer(('127.0.0.1', 0), SyntheticAuth)
    thread = threading.Thread(target=auth.serve_forever, daemon=True)
    thread.start()
    worker = None
    fixtures = None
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
        if hosted:
            sql(f"""set log_min_error_statement='panic';
              create role "postgres.test" login bypassrls password '{password}';
              grant hestia_navi_economy to "postgres.test" with inherit false, set true;
              grant select on public.invoices to "postgres.test";
            """)
        else:
            sql(f"alter role hestia_navi_economy login password '{password}';")
        sql(f"""
          insert into public.spaces (id, user_id, kind, name) values
            ('{DEMO_DWELLING}', '{OWNER}', 'dwelling', 'Casa de Navi de ejemplo'),
            ('{REAL_DWELLING}', '{OWNER}', 'dwelling', 'Vivienda real simulada');
          insert into public.expense_groups (id,user_id,dwelling_id,name) values
            ('{GROUP}','{OWNER}','{DEMO_DWELLING}','Importaciones de prueba'),
            ('{OTHER_GROUP}','{OWNER}','{REAL_DWELLING}','Otra casa de la misma cuenta'),
            ('{OTHER_DEMO_GROUP}','{OWNER}','{DEMO_DWELLING}','Grupo no aprobado de la demo'),
            ('{OTHER_OWNER_GROUP}','{OTHER}','72000000-0000-4000-8000-000000000003','Otra cuenta');
          do $$
          begin
            begin
              insert into navi_economy.scope(owner_id, dwelling_id, group_id)
                values ('{OWNER}', '{DEMO_DWELLING}', '{OTHER_GROUP}');
              raise exception 'mixed dwelling and group entered scope';
            exception when foreign_key_violation then null;
            end;
            begin
              insert into navi_economy.scope(owner_id, dwelling_id, group_id)
                values ('{OWNER}', '72000000-0000-4000-8000-000000000003', '{OTHER_OWNER_GROUP}');
              raise exception 'foreign owner and group entered scope';
            exception when foreign_key_violation then null;
            end;
          end
          $$;
          insert into navi_economy.scope(id,owner_id,dwelling_id,group_id)
            values ('{SCOPE}','{OWNER}','{DEMO_DWELLING}','{GROUP}');
          do $$
          begin
            update navi_economy.scope set dwelling_id = '{REAL_DWELLING}', group_id = '{OTHER_GROUP}';
            raise exception 'existing scope was retargeted';
          exception when check_violation then null;
          end
          $$;
          insert into public.invoices
            (id,user_id,expense_group_id,filename,amount_cents,issued_on,email_source) values
            ('{OTHER_INVOICE}','{OWNER}','{OTHER_GROUP}','original.pdf',999,'2026-11-01',null),
            ('{OTHER_DEMO_INVOICE}','{OWNER}','{OTHER_DEMO_GROUP}','other-group.pdf',567,'2026-11-01',null),
            ('{MANUAL_INVOICE}','{OWNER}','{GROUP}','manual.pdf',234,'2026-11-01',null),
            ('{OTHER_ORIGIN}','{OWNER}','{GROUP}','external.pdf',888,'2026-11-01',
              '{hashlib.sha256(b'first').hexdigest()}');
        """)
        address = docker(['port',CONTAINER,'5432/tcp'])

        fixtures = tempfile.TemporaryDirectory(prefix='hestia-economy-entrypoint-')
        auth_origin = f'http://127.0.0.1:{auth.server_port}'

        def start_worker(dwelling, group, *, wrong_database_host=False):
            with socket.socket() as sock:
                sock.bind(('127.0.0.1', 0))
                port = sock.getsockname()[1]
            entrypoint = ROOT / 'supabase/functions/navi-economy-import/index.ts'
            database_env = {
                'NAVI_ECONOMY_DATABASE_URL': f'postgres://hestia_navi_economy:{password}@{address}/postgres',
                'NAVI_ECONOMY_DWELLING_ID': dwelling, 'NAVI_ECONOMY_GROUP_ID': group,
            }
            if hosted:
                database_env = {'SUPABASE_DB_URL': f'postgres://postgres.test:{password}@{address}/postgres'}
                handler = entrypoint.with_name('handler.ts').as_uri()
                entrypoint = Path(fixtures.name) / f'hosted-{port}.ts'
                config = dict(mode='hosted', webOrigin=WEB_ORIGIN, authOrigin=auth_origin,
                              databaseAuthority='127.0.0.1:1' if wrong_database_host else address,
                              databaseUser='postgres.test')
                entrypoint.write_text(
                    f'import {{ serveEconomy }} from {json.dumps(handler)};\n'
                    f'serveEconomy({json.dumps(config)});\n')
            environment = {key: value for key, value in os.environ.items() if key not in (
                'NAVI_ECONOMY_DATABASE_URL', 'NAVI_ECONOMY_DWELLING_ID', 'NAVI_ECONOMY_GROUP_ID',
                'NAVI_ECONOMY_WEB_ORIGIN', 'SUPABASE_DB_URL',
            )}
            process = subprocess.Popen(['deno','run','--frozen',
                '--config=supabase/functions/navi-economy-import/deno.json',
                '--allow-env','--allow-net=127.0.0.1',str(entrypoint)],
                cwd=ROOT, env={**environment, **database_env,
                    'NAVI_ECONOMY_LISTEN_HOST':'127.0.0.1','NAVI_ECONOMY_LISTEN_PORT':str(port),
                    'SUPABASE_URL':auth_origin,'SUPABASE_ANON_KEY':'synthetic-key'},
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return process, port

        def check_origin(port, origin, status):
            request = urllib.request.Request(
                f'http://127.0.0.1:{port}/functions/v1/navi-economy-import',
                method='OPTIONS', headers={'Origin': origin},
            )
            try:
                response = urllib.request.urlopen(request, timeout=5)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                assert response.status == status
                assert response.headers.get('Access-Control-Allow-Origin') == (origin if status == 204 else None)

        if hosted:
            worker, wrong_port = start_worker(DEMO_DWELLING, GROUP, wrong_database_host=True)
            wait_for(lambda: post(wrong_port, 'reader.test.jwt', 'dashboard', 503))
            worker.terminate()
            worker.wait(timeout=10)
            sql('delete from navi_economy.scope;')
        worker, port = start_worker(DEMO_DWELLING, GROUP)
        if hosted:
            wait_for(lambda: post(port, 'reader.test.jwt', 'dashboard', 403))
            post(port, secrets.token_urlsafe(32), 'request', 403)
            assert sql('select count(*) from navi_economy.requests;') == '0'
            sql(f"""insert into navi_economy.scope(id,owner_id,dwelling_id,group_id)
              values ('{SCOPE}','{OWNER}','{DEMO_DWELLING}','{GROUP}');""")
            check_origin(port, WEB_ORIGIN, 204)
            check_origin(port, 'https://another-hestia.invalid', 403)
            print('Empty scope, wrong database host and foreign browser origin fail closed.')
        wait_for(lambda: post(port, 'reader.test.jwt', 'dashboard', 200))
        token, invoice = verify(port)
        if hosted:
            for finish in ('commit', 'rollback'):
                assert sql(f"""
                    set session authorization "postgres.test";
                    begin;
                    set local role hestia_navi_economy;
                    select current_user;
                    {finish};
                    select current_user;
                """).splitlines() == ['hestia_navi_economy', 'postgres.test']
            sql('grant hestia_navi_economy to "postgres.test" with inherit false, set false;')
            post(port, 'reader.test.jwt', 'dashboard', 503)
            sql('grant hestia_navi_economy to "postgres.test" with inherit false, set true;')
            post(port, 'reader.test.jwt', 'dashboard', 200)
            sql('alter role hestia_navi_economy bypassrls;')
            post(port, 'reader.test.jwt', 'dashboard', 503)
            sql('alter role hestia_navi_economy nobypassrls;')
            post(port, 'reader.test.jwt', 'dashboard', 200)
            print('Missing SET and unexpected BYPASSRLS fail closed; the existing pool recovers.')
        else:
            worker.terminate()
            worker.wait(timeout=10)
            worker, wrong_port = start_worker(REAL_DWELLING, OTHER_GROUP)
            wait_for(lambda: post(wrong_port, 'reader.test.jwt', 'dashboard', 403))
            post(wrong_port, token, 'get', 403, id=invoice)
            post(wrong_port, secrets.token_urlsafe(32), 'request', 403)
            print('Wrong runtime pins to another dwelling/group of the same owner fail closed.')
    finally:
        if worker:
            worker.terminate()
            worker.wait(timeout=10)
        subprocess.run(['docker','rm','-f',CONTAINER], capture_output=True, timeout=20)
        if fixtures:
            fixtures.cleanup()
        auth.shutdown()
        auth.server_close()


if __name__ == '__main__':
    main()
