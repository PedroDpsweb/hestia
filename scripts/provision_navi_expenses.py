#!/usr/bin/env python3
"""Provision a bounded, operator-only verification window on Hestia."""

import argparse
import base64
import hashlib
import hmac
import json
import re
import secrets
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROJECT = 'yjmbaqjntcnqmjtcaqif'
DEMO = 'https://frontend-nine-nu-sarbrlf55y.vercel.app/demo/navi-expenses'
ENDPOINT = f'https://{PROJECT}.supabase.co/functions/v1/navi-expenses'
OWNER = '81fa4cc3-fe3a-4a86-b07e-9c23797cbeda'
DWELLING = 'bf1bec65-9484-4bde-ae4f-5297149a73ad'
OWNER_EMAIL = 'hestia-navi-fixture@hestia.invalid'
SECRET_NAMES = ('NAVI_DATABASE_URL', 'NAVI_TOKEN_SHA256')
PILOT_MIGRATIONS = (
    ('pilot', '20261211_navi_expenses_pilot.sql'),
    ('verification', '20261211130000_navi_expenses_verification_window.sql'),
    ('reader_jwt', '20261211140000_navi_reader_use_verified_jwt.sql'),
)


class ProvisionError(Exception):
    pass


class NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, file, code, message, headers, url):
        return None


def cli(step, args, payload=None):
    """Capture all CLI output and report only a fixed step name on failure."""
    try:
        result = subprocess.run(
            ['supabase', *args, '--workdir', str(ROOT)],
            input=payload or b'', stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            timeout=90, check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        raise ProvisionError(f'{step}: CLI unavailable or timed out') from None
    if result.returncode:
        raise ProvisionError(f'{step}: Supabase rejected the command')
    return result.stdout


def rows(result):
    try:
        data = json.loads(result)
        if isinstance(data, dict):
            data = data.get('rows', data.get('data', data.get('result')))
        if isinstance(data, list) and all(isinstance(row, dict) for row in data):
            return data
    except (UnicodeError, ValueError):
        pass
    raise ProvisionError('Unexpected CLI JSON response')


def sql(step, source, *, read_only=False):
    opts = ['db', 'query', f'--remote={PROJECT}', '--file', '/dev/stdin', '--output', 'json']
    opts += ['--read-only'] if read_only else ['--yes']
    return cli(step, opts, source.encode())


def project_check():
    output = cli('Check CLI version', ['--version']).decode(errors='replace')
    version = re.search(r'(?m)^v?(3)\.(\d+)\.\d+\s*$', output)
    if not version or int(version[2]) < 6:
        raise ProvisionError('Use Supabase CLI 3.6 or later in major version 3')
    projects = rows(cli('Find Hestia', ['projects', 'list', '--output', 'json']))
    if not any((p.get('id') or p.get('ref')) == PROJECT and p.get('name') == 'Hestia' for p in projects):
        raise ProvisionError('The CLI account cannot verify the expected Hestia project')


def schema_flags():
    result = rows(sql('Inspect pilot schema', """
      select to_regclass('navi_pilot.scope') is not null as pilot,
        exists (select 1 from pg_attribute
          where attrelid = to_regclass('navi_pilot.scope')
            and attname = 'verification_until' and not attisdropped) as verification,
        exists (select 1 from pg_policy
          where polrelid = to_regclass('navi_pilot.scope') and polname = 'navi_scope_reader'
            and strpos(pg_get_expr(polqual, polrelid), 'request.jwt.claims') > 0) as reader_jwt
    """, read_only=True))
    return result[0]


def find_reader(email):
    if not re.fullmatch(r'[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', email):
        raise ProvisionError('Enter the email address used for the existing Google login')
    approved = rows(sql('Verify one existing Google account', f"""
      select distinct account.id
      from auth.identities as identity
      join auth.users as account on account.id = identity.user_id
      where identity.provider = 'google'
        and lower(identity.identity_data ->> 'email') = lower('{email}')
        and identity.identity_data ->> 'email_verified' = 'true'
        and account.email_confirmed_at is not null
        and account.last_sign_in_at is not null
        and account.is_anonymous is false
    """, read_only=True))
    if len(approved) != 1:
        raise ProvisionError('No single verified Google-linked Hestia account matched')
    return str(uuid.UUID(approved[0]['id']))


def install_schema():
    flags = schema_flags()
    for field, filename in PILOT_MIGRATIONS:
        if not flags[field]:
            sql('Apply the pilot migration', (ROOT / 'db/migrations' / filename).read_text())
    if not all(schema_flags().get(field) is True for field, _ in PILOT_MIGRATIONS):
        raise ProvisionError('Pilot schema was not confirmed')


def reserve(reader, run_id):
    sql('Reserve the synthetic verification window', f"""
      begin;
      select pg_advisory_xact_lock(865517920);
      do $$
      begin
        if exists (select 1 from navi_pilot.scope
                   where enabled or verification_until > statement_timestamp()
                     or user_id <> '{OWNER}' or space_id <> '{DWELLING}') then
          raise exception 'Pilot scope already in use';
        end if;
        insert into auth.users (id, email, aud, role, encrypted_password, raw_app_meta_data)
        values ('{OWNER}', '{OWNER_EMAIL}', 'authenticated', 'authenticated', null,
                '{{"hestia_navi_fixture":"v1"}}'::jsonb)
        on conflict (id) do nothing;
        if not exists (
          select 1 from auth.users
          where id = '{OWNER}' and email = '{OWNER_EMAIL}' and last_sign_in_at is null
            and email_confirmed_at is null and encrypted_password is null
            and raw_app_meta_data ->> 'hestia_navi_fixture' = 'v1'
        ) or exists (select 1 from auth.identities where user_id = '{OWNER}') then
          raise exception 'Synthetic identity did not match fixture';
        end if;
        insert into public.spaces (id, user_id, kind, name)
        values ('{DWELLING}', '{OWNER}', 'dwelling', 'Navi — synthetic demo dwelling')
        on conflict (id) do nothing;
        if not exists (select 1 from public.spaces
                     where id = '{DWELLING}' and user_id = '{OWNER}' and kind = 'dwelling'
                       and name = 'Navi — synthetic demo dwelling' and parent_id is null) then
          raise exception 'Synthetic dwelling did not match fixture';
        end if;
        insert into navi_pilot.scope (user_id, space_id, reader_user_id, verification_id, verification_until)
        values ('{OWNER}', '{DWELLING}', '{reader}', '{run_id}', statement_timestamp() + interval '15 minutes')
        on conflict (singleton) do update
          set reader_user_id = excluded.reader_user_id, verification_id = excluded.verification_id,
              verification_until = excluded.verification_until, verification_ready = false;
        delete from public.expenses
        where user_id = '{OWNER}' and space_id = '{DWELLING}' and contract_id is null
          and description ~ '^Navi synthetic check [A-F0-9]{{8}}$';
      end
      $$;
      commit;
    """)


def scram(password):
    salt = secrets.token_bytes(16)
    rounds = 4096
    salted = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, rounds)
    client = hmac.digest(salted, b'Client Key', 'sha256')
    stored = hashlib.sha256(client).digest()
    server = hmac.digest(salted, b'Server Key', 'sha256')
    def encoded(value):
        return base64.b64encode(value).decode()
    return f'SCRAM-SHA-256${rounds}:{encoded(salt)}${encoded(stored)}:{encoded(server)}'


def check_no_existing_secrets():
    configured = rows(cli('Inspect existing secret names',
        ['secrets', 'list', f'--remote={PROJECT}', '--output', 'json']))
    if any(row.get('name') in SECRET_NAMES for row in configured):
        raise ProvisionError('Navi ya tiene secretos configurados. El ayudante no los sustituye.')


def configure(run_id, password, digest):
    verifier = scram(password)
    sql('Configure the restricted database login', f"""
      do $$
      declare expiry timestamptz;
      begin
        select verification_until into strict expiry from navi_pilot.scope
        where verification_id = '{run_id}' and not enabled
          and verification_until > statement_timestamp() for update;
        execute format('alter role hestia_navi login password %L valid until %L', '{verifier}', expiry);
      end
      $$;
    """)
    uri = f'postgresql://hestia_navi:{password}@db.{PROJECT}.supabase.co:5432/postgres'
    cli('Store temporary function configuration',
        ['secrets', 'set', f'--remote={PROJECT}', '--env-file', '/dev/stdin', '--yes'],
        f'NAVI_DATABASE_URL={uri}\nNAVI_TOKEN_SHA256={digest}\n'.encode())
    cli('Deploy only the Navi function', ['functions', 'deploy', 'navi-expenses',
        f'--remote={PROJECT}', '--use-api', '--yes'])


def gate(run_id, enabled):
    sql('Open verification window' if enabled else 'Close verification window', f"""
      do $$
      begin
        update navi_pilot.scope set verification_ready = {str(enabled).lower()}
        where verification_id = '{run_id}' and not enabled
          and ({str(not enabled).lower()} or verification_until > statement_timestamp());
        if not found then raise exception 'Verification window unavailable'; end if;
      end
      $$;
    """)


def call(token, data, status):
    request = urllib.request.Request(ENDPOINT, data=json.dumps(data).encode(),
        headers={'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})})
    try:
        with urllib.request.build_opener(NoRedirects).open(request, timeout=20) as response:
            if response.status != status:
                raise ProvisionError('Unexpected response on the Navi route')
            return json.load(response) if response.status != 204 else None
    except urllib.error.HTTPError as error:
        if error.code != status:
            raise ProvisionError(f'Navi verification: expected HTTP {status}, received {error.code}') from None
        error.close()
        return None
    except (ValueError, OSError):
        raise ProvisionError('Navi verification: connection or response could not be verified') from None


def verify(token, marker):
    expense = {'kind': 'utility', 'description': marker, 'amount': '12.34',
               'period_start': '2026-11-01', 'period_end': '2026-11-30'}
    created = call(token, {'action': 'create', 'expense': expense}, 201)
    expense_id = str(uuid.UUID(created['id']))
    if call(token, {'action': 'get', 'id': expense_id}, 200).get('description') != marker:
        raise ProvisionError('The created synthetic expense did not match')
    first_page = call(token, {'action': 'list'}, 200)
    if not any(row['id'] == expense_id for row in first_page['items']):
        raise ProvisionError('The synthetic expense was missing from list')
    updated = call(token, {'action': 'update', 'id': expense_id, 'expense': {'amount': '23.45'}}, 200)
    summary = call(token, {'action': 'summary', 'month': '2026-11'}, 200)
    if updated.get('amount') != '23.45' or not any(
        row['currency'] == 'EUR' and row['kind'] == 'utility' and row['amount'] == '23.45'
        for row in summary['totals']
    ):
        raise ProvisionError('Update or monthly summary did not match')
    print('Abre la demo con tu Google habitual y busca el gasto de verificación por 23,45 EUR.')
    try:
        webbrowser.open(DEMO)
    except (OSError, webbrowser.Error):
        pass
    print(DEMO)
    if input('Escribe el código de ocho caracteres que aparece en el gasto: ').strip() != marker[-8:]:
        raise ProvisionError('La lectura de la demo no quedó confirmada')
    call(token, {'action': 'delete', 'id': expense_id}, 204)
    call(token, {'action': 'get', 'id': expense_id}, 404)


def cleanup(run_id, marker, configuration_attempted):
    role_change = 'alter role hestia_navi nologin password null;' if configuration_attempted else ''
    marker_filter = (f"description = '{marker}'" if marker
                     else "description ~ '^Navi synthetic check [A-F0-9]{8}$'")
    # Keep the reservation until both secrets are removed, so a concurrent run cannot reuse it.
    sql('Revoke the temporary database login and remove the synthetic check', f"""
      do $$
      begin
        update navi_pilot.scope set verification_ready = false,
          verification_until = greatest(verification_until, statement_timestamp() + interval '6 minutes')
        where verification_id = '{run_id}' and not enabled;
        if not found then raise exception 'Verification ownership lost'; end if;
        {role_change}
        delete from public.expenses where user_id = '{OWNER}' and space_id = '{DWELLING}'
          and contract_id is null and {marker_filter};
      end
      $$;
    """)
    if configuration_attempted:
        remaining = rows(cli('Inspect temporary secret names',
            ['secrets', 'list', f'--remote={PROJECT}', '--output', 'json']))
        names = [name for name in SECRET_NAMES if any(row.get('name') == name for row in remaining)]
        if names:
            cli('Remove the temporary secrets', ['secrets', 'unset', *names, f'--remote={PROJECT}', '--yes'])
        check_no_existing_secrets()
    sql('Release verification reservation', f"""
      update navi_pilot.scope set verification_id = null, verification_until = null
      where verification_id = '{run_id}' and not verification_ready and not enabled
    """)


def recover_expired():
    if not schema_flags()['verification']:
        raise ProvisionError('No existe una ventana que se pueda recuperar')
    scopes = rows(sql('Find this fixture’s expired reservation', f"""
      select verification_id from navi_pilot.scope
      where user_id = '{OWNER}' and space_id = '{DWELLING}' and not enabled
        and verification_until <= statement_timestamp()
    """, read_only=True))
    if len(scopes) != 1:
        raise ProvisionError('No existe una reserva caducada de este ayudante')
    cleanup(uuid.UUID(scopes[0]['verification_id']), None, True)
    print('Reserva caducada limpiada. El acceso persistente sigue deshabilitado.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify-hestia', action='store_true',
        help='Apply the pilot migrations and verify Hestia with a temporary synthetic fixture')
    mode.add_argument('--cleanup-expired-hestia', action='store_true',
        help='Revoke and remove only this helper’s expired temporary configuration')
    args = parser.parse_args()
    if not (args.verify_hestia or args.cleanup_expired_hestia):
        parser.print_help()
        return
    project_check()
    if args.cleanup_expired_hestia:
        recover_expired()
        return
    reader = find_reader(input('Email de tu sesión habitual de Google en Hestia: ').strip())
    check_no_existing_secrets()
    install_schema()
    run_id = uuid.uuid4()
    marker = 'Navi synthetic check ' + secrets.token_hex(4).upper()
    token = secrets.token_urlsafe(32)
    reserved = False
    configuration_attempted = False
    try:
        reserve(reader, run_id)
        reserved = True
        check_no_existing_secrets()
        configuration_attempted = True
        configure(run_id, secrets.token_urlsafe(32), hashlib.sha256(token.encode()).hexdigest())
        call(None, {'action': 'list'}, 401)
        call(token, {'action': 'list'}, 403)
        gate(run_id, True)
        verify(token, marker)
        gate(run_id, False)
        call(token, {'action': 'list'}, 403)
    finally:
        if reserved:
            try:
                cleanup(run_id, marker, configuration_attempted)
            except ProvisionError:
                raise ProvisionError('No se confirmó la limpieza. La ventana y el login temporal caducan en 15 minutos.') from None
    print('Lectura y CRUD verificados. Ventana cerrada, token retirado y acceso persistente deshabilitado.')


if __name__ == '__main__':
    try:
        main()
    except ProvisionError as error:
        sys.exit(str(error))
    except (KeyboardInterrupt, EOFError):
        sys.exit('Verificación cancelada.')
    except Exception:
        sys.exit('No se pudo completar la verificación. No se muestran detalles de credenciales.')
