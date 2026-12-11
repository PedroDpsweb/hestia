// Runs the Navi HTTP entry point against a disposable, loopback-only Postgres.
import { createHash, randomBytes } from 'node:crypto';
import { deepStrictEqual as equal, ok } from 'node:assert/strict';

const image = 'postgres:17.7-alpine';
const container = 'hestia-navi-' + crypto.randomUUID();
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const workers = new Set<Deno.ChildProcess>();
const route = '/functions/v1/navi-expenses';
const entry = 'supabase/functions/navi-expenses/index.ts';
const fixtureId = (number: number) => '73000000-0000-4000-8000-' + String(number).padStart(12, '0');
const token = randomBytes(32).toString('base64url');
const rotated = randomBytes(32).toString('base64url');

async function docker(
  args: string[],
  input?: string,
  env?: Record<string, string>,
  privateInput = false,
) {
  const command = new Deno.Command('docker', {
    args,
    env,
    stdin: input === undefined ? 'null' : 'piped',
    stdout: 'piped',
    stderr: 'piped',
  }).spawn();
  if (input !== undefined) {
    const writer = command.stdin.getWriter();
    await writer.write(encoder.encode(input));
    await writer.close();
  }
  const result = await command.output();
  if (!result.success) {
    throw new Error(
      privateInput ? 'Local credential provisioning failed' : decoder.decode(result.stderr),
    );
  }
  return decoder.decode(result.stdout).trim();
}

function sql(input: string, privateInput = false) {
  return docker(
    ['exec', '-i', container, 'psql', '-XAtq', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres'],
    input,
    undefined,
    privateInput,
  );
}

async function retry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0;; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= 120) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

async function startWorker(secret: string, databaseUrl = '') {
  const socket = Deno.listen({ hostname: '127.0.0.1', port: 0 });
  const port = socket.addr.port;
  socket.close();
  const worker = new Deno.Command(Deno.execPath(), {
    args: [
      'run',
      '--config=supabase/functions/navi-expenses/deno.json',
      '--frozen',
      '--allow-env',
      '--allow-net=127.0.0.1',
      entry,
    ],
    env: {
      NAVI_LISTEN_HOST: '127.0.0.1',
      NAVI_LISTEN_PORT: String(port),
      NAVI_DATABASE_URL: databaseUrl,
      NAVI_TOKEN_SHA256: createHash('sha256').update(secret).digest('hex'),
    },
    stdout: 'null',
    stderr: 'null',
  }).spawn();
  workers.add(worker);
  const url = `http://127.0.0.1:${port}${route}`;
  await retry(async () => equal((await call(url, null, { action: 'list' })).status, 401));
  return url;
}

async function stopWorkers() {
  for (const worker of workers) {
    try {
      worker.kill('SIGTERM');
    } catch (error) {
      if (!(error instanceof Deno.errors.NotFound)) throw error;
    }
  }
  await Promise.all([...workers].map((worker) => worker.status));
  workers.clear();
}

async function call(url: string, secret: string | null, data: unknown, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (secret) headers.set('Authorization', 'Bearer ' + secret);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return await fetch(url, { method: 'POST', body: JSON.stringify(data), ...init, headers });
}

async function expect(
  url: string,
  secret: string | null,
  data: unknown,
  status: number,
  error?: string,
) {
  const response = await call(url, secret, data);
  equal(response.status, status, `HTTP status for ${JSON.stringify(data)}`);
  equal(response.headers.get('cache-control'), 'no-store');
  if (status === 204) {
    equal(await response.text(), '');
    return null;
  }
  const body = await response.json();
  if (error) equal(body, { error });
  return body;
}

async function checkReader(identity: string, enabled: boolean, ordinaryExpenses: number) {
  await sql(`
    set role authenticated;
    set request.jwt.claims = '${identity}';
    do $$
    declare visible_count integer;
    begin
      if (select count(*) from public.expenses) <> ${ordinaryExpenses} then
        raise exception 'ordinary accounting scope changed';
      end if;
      begin
        select count(*) into visible_count from public.navi_demo_expenses();
        if visible_count <> 20 or not ${enabled} then
          raise exception 'unexpected demo read access';
        end if;
        if not exists (select 1 from public.navi_demo_expenses() where description = 'Demo electricity')
           or exists (select 1 from public.navi_demo_expenses() where description = 'Other owner fixture') then
          raise exception 'unexpected rows in demo projection';
        end if;
      exception when sqlstate 'PT403' then
        if ${enabled} then raise; end if;
      end;
    end
    $$;
  `);
}

const list = { action: 'list' };
const summary = { action: 'summary', month: '2026-11' };
const sample = {
  kind: 'utility',
  description: 'Synthetic electricity',
  amount: '2.35',
  period_start: '2026-11-30',
  period_end: '2026-12-02',
};
const totals = (eur: string) => [
  { kind: 'fee', currency: 'EUR', amount: '8.00' },
  { kind: 'utility', currency: 'EUR', amount: eur },
  { kind: 'utility', currency: 'USD', amount: '4.50' },
];

try {
  const noDatabase = await startWorker(token);
  await expect(noDatabase, null, list, 401, 'unauthorized');
  await expect(noDatabase, rotated, list, 401, 'unauthorized');
  await expect(noDatabase, token, list, 503, 'unavailable');
  console.log(
    'Authentication before database connection: missing 401, foreign 401, valid with no database 503',
  );

  const adminPassword = randomBytes(32).toString('hex');
  const databasePassword = randomBytes(32).toString('hex');
  await docker(
    [
      'run',
      '--rm',
      '--detach',
      '--name',
      container,
      '-p',
      '127.0.0.1::5432',
      '-e',
      'POSTGRES_PASSWORD',
      image,
    ],
    undefined,
    { POSTGRES_PASSWORD: adminPassword },
  );
  // The container's temporary initialization server only listens on a Unix socket.
  await retry(() => docker(['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']));
  await sql(await Deno.readTextFile('db/demo/supabase-shims.sql'));
  const schema = await Deno.readTextFile('db/schema.sql');
  const migration = await Deno.readTextFile('db/migrations/20261211_navi_expenses_pilot.sql');
  const verify = await Deno.readTextFile('db/verify.sql');
  const reset = await Deno.readTextFile('db/reset.sql');
  const migrationBody = migration.slice(
    migration.indexOf('create role'),
    migration.lastIndexOf('commit;'),
  );
  const canonicalPilot = migrationBody.replace(
    'grant usage on schema auth, public to hestia_navi_reader;',
    'grant usage on schema public to hestia_navi_reader;',
  );
  ok(schema.includes(canonicalPilot), 'canonical schema and deployment migration must agree');
  const verification = await Deno.readTextFile(
    'db/migrations/20261211130000_navi_expenses_verification_window.sql',
  );
  const verificationBody = verification.slice(
    verification.indexOf('alter table'),
    verification.lastIndexOf('commit;'),
  );
  ok(schema.includes(verificationBody), 'verification window migration and canonical schema must agree');
  const readerFix = await Deno.readTextFile(
    'db/migrations/20261211140000_navi_reader_use_verified_jwt.sql',
  );
  const readerFixBody = readerFix.slice(
    readerFix.indexOf('-- PostgREST'),
    readerFix.lastIndexOf('commit;'),
  );
  ok(schema.includes(readerFixBody));
  const economyMigration = await Deno.readTextFile(
    'db/migrations/20261211150000_navi_economy_import.sql',
  );
  const economyBody = economyMigration.slice(
    economyMigration.indexOf('create role'),
    economyMigration.lastIndexOf('commit;'),
  );
  ok(schema.includes(economyBody));
  await sql(
    schema.replace(canonicalPilot, '').replace(verificationBody, '').replace(readerFixBody, '').replace(
      economyBody,
      '',
    ),
  );
  await sql(migration);
  await sql(verification);
  await sql(await Deno.readTextFile('db/demo/navi-hosted-privileges.sql'));

  const demoReaderId = '71000000-0000-4000-8000-000000000003';
  const demoReader = JSON.stringify({ role: 'authenticated', sub: demoReaderId });
  const otherOwner = JSON.stringify({
    role: 'authenticated',
    sub: '71000000-0000-4000-8000-000000000002',
  });
  const fixtureSql = await Deno.readTextFile('db/demo/navi-expenses.sql');
  await sql(`begin;
    ${fixtureSql}
    update navi_pilot.scope set verification_id = gen_random_uuid(),
      verification_until = statement_timestamp() + interval '15 minutes', verification_ready = true;
    set local role authenticated;
    set local request.jwt.claims = '${demoReader}';
    do $$
    begin
      perform 1 from public.navi_demo_expenses();
      raise exception 'legacy reader unexpectedly has Auth access';
    exception when insufficient_privilege then
      if sqlerrm <> 'permission denied for schema auth' then raise; end if;
    end
    $$;
    rollback;`);

  await sql('set role navi_test_migrator;\n' + readerFix);
  await sql(economyMigration);
  const readerRights = await sql(`select
    has_schema_privilege('hestia_navi_reader', 'auth', 'USAGE'),
    has_schema_privilege('hestia_navi_reader', 'navi_pilot', 'CREATE'),
    (select rolbypassrls or rolcanlogin from pg_roles where rolname = 'hestia_navi_reader'),
    (select pg_get_userbyid(proowner) from pg_proc where oid = 'navi_pilot.read_expenses()'::regprocedure);`);
  equal(readerRights, 'f|f|f|hestia_navi_reader');
  console.log(
    'Hosted privilege replica: old reader returned 42501 and restricted migration role applied the fix',
  );
  ok((await sql(verify)).includes('RLS isolation verified'));
  await sql(reset);
  await sql(reset);
  await sql(schema);
  ok((await sql(verify)).includes('RLS isolation verified'));
  console.log('Postgres schema, additive migration, reset/rebuild and repository RLS checks passed');

  await sql(fixtureSql);
  await sql(
    `set log_min_error_statement = 'panic';
    alter role hestia_navi login password '${databasePassword}';`,
    true,
  );
  const address = await docker(['port', container, '5432/tcp']);
  ok(/^127\.0\.0\.1:[0-9]+$/.test(address));
  const databaseUrl = `postgres://hestia_navi:${databasePassword}@${address}/postgres`;
  const url = await startWorker(token, databaseUrl);

  await expect(url, token, list, 403, 'disabled');
  equal(await sql('select count(*) from navi_pilot.daily_quota;'), '0');
  await checkReader(demoReader, false, 0);
  await sql(`update navi_pilot.scope set verification_id = gen_random_uuid(),
    verification_until = statement_timestamp() + interval '15 minutes', verification_ready = true;`);
  await checkReader(demoReader, true, 0);
  await checkReader(otherOwner, false, 1);
  await checkReader('{}', false, 0);
  await checkReader(JSON.stringify({ sub: demoReaderId, role: 'anon' }), false, 0);
  await expect(url, token, list, 200);
  equal(await sql('select enabled from navi_pilot.scope;'), 'f');
  await sql(
    "update navi_pilot.scope set verification_until = statement_timestamp() - interval '1 second';",
  );
  await checkReader(demoReader, false, 0);
  await expect(url, token, list, 403, 'disabled');
  await sql(
    'update navi_pilot.scope set verification_id = null, verification_until = null, verification_ready = false;',
  );
  await sql('truncate navi_pilot.daily_quota;');
  console.log('Temporary verification window: both routes allowed while open, both denied after expiry');
  await sql('update navi_pilot.scope set enabled = true;');
  await checkReader(demoReader, true, 0);
  await checkReader(otherOwner, false, 1);
  console.log(
    'Mobile read RPC: approved account gets 20 demo rows, other account and disabled scope denied',
  );
  equal(await sql('set role hestia_navi; select count(id) from public.expenses;'), '24');
  await sql(`
    set role hestia_navi;
    do $$
    begin
      insert into public.expenses (user_id, space_id, kind, description, amount, period_start, period_end)
      values ('71000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000002',
              'fee', 'Out of scope', 1, '2026-11-01', '2026-11-01');
      raise exception 'pilot role can insert outside the demo dwelling';
    exception when insufficient_privilege then null;
    end
    $$;
  `);
  await expect(url, null, list, 401, 'unauthorized');
  await expect(url, rotated, list, 401, 'unauthorized');
  await expect(url, token, { ...list, space_id: crypto.randomUUID() }, 400, 'invalid_request');
  await expect(
    url,
    token,
    { action: 'create', expense: { ...sample, description: 'x'.repeat(5000) } },
    413,
    'body_too_large',
  );
  const chunked = new ReadableStream({
    start(stream) {
      stream.enqueue(encoder.encode('x'.repeat(4096)));
      stream.enqueue(encoder.encode('x'));
      stream.close();
    },
  });
  equal((await call(url, token, null, { body: chunked })).status, 413);
  await expect(
    url,
    token,
    { action: 'create', expense: { ...sample, description: 'x'.repeat(241) } },
    400,
    'invalid_request',
  );
  await expect(
    url,
    token,
    { action: 'create', expense: { ...sample, period_start: '2026-11-31' } },
    400,
    'invalid_request',
  );
  await expect(
    url,
    token,
    { action: 'create', expense: { ...sample, user_id: crypto.randomUUID() } },
    400,
    'invalid_request',
  );
  equal(await sql('select count(*) from navi_pilot.daily_quota;'), '0');

  const firstPage = await expect(url, token, list, 200);
  const secondPage = await expect(url, token, { ...list, after: firstPage.next }, 200);
  equal(firstPage.items.length, 20);
  equal(secondPage.items.length, 4);
  equal(secondPage.next, null);
  const fixtures = [...firstPage.items, ...secondPage.items];
  equal(new Set(fixtures.map((row) => row.id)).size, 24);
  ok(fixtures.every((row) => row.description.length <= 240));
  equal((await expect(url, token, summary, 200)).totals, totals('10.00'));

  const created = await expect(url, token, { action: 'create', expense: sample }, 201);
  const id = created.id;
  equal(created, { id, ...sample, currency: 'EUR', paid_on: null });
  equal(await expect(url, token, { action: 'get', id }, 200), created);
  equal((await expect(url, token, summary, 200)).totals, totals('12.35'));
  const edits = { amount: '4.25', paid_on: '2026-12-03' };
  equal(await expect(url, token, { action: 'update', id, expense: edits }, 200), {
    ...created,
    ...edits,
  });
  await expect(
    url,
    token,
    { action: 'update', id, expense: { period_start: '2026-12-31' } },
    422,
    'invalid_period',
  );
  equal(await expect(url, token, { action: 'get', id }, 200), { ...created, ...edits });
  equal((await expect(url, token, summary, 200)).totals, totals('14.25'));
  await expect(url, token, { action: 'delete', id }, 204);
  await expect(url, token, { action: 'get', id }, 404, 'not_found');
  equal((await expect(url, token, summary, 200)).totals, totals('10.00'));
  console.log('HTTP CRUD: 201 create, 200 read/list/update/summary, 204 delete, 404 after deletion');
  console.log('November totals in EUR for utilities: 10.00 → 12.35 → 14.25 → 10.00. USD stays 4.50');

  for (
    const foreign of [
      fixtureId(4),
      fixtureId(5),
      fixtureId(6),
      fixtureId(7),
      fixtureId(8),
      crypto.randomUUID(),
    ]
  ) {
    await expect(url, token, { action: 'get', id: foreign }, 404, 'not_found');
    await expect(url, token, { action: 'update', id: foreign, expense: edits }, 404, 'not_found');
    await expect(url, token, { action: 'delete', id: foreign }, 404, 'not_found');
  }
  equal(await sql('select count(*) from public.expenses;'), '29');
  console.log(
    'Isolation: five excluded fixtures and one unknown ID each returned 404 for read, update and delete',
  );
  console.log(
    'RLS also denies a direct insert into a second dwelling. Input limits: 413 for oversized fixed/chunked bodies, 400 for invalid data, 20 per page',
  );

  await sql('truncate navi_pilot.daily_quota;');
  const secondWorker = await startWorker(token, databaseUrl);
  const concurrent = await Promise.all(
    Array.from({ length: 125 }, async (_, index) => {
      const response = await call(index % 2 ? url : secondWorker, token, list);
      await response.arrayBuffer();
      return response.status;
    }),
  );
  equal(concurrent.filter((status) => status === 200).length, 100);
  equal(concurrent.filter((status) => status === 429).length, 25);
  equal(await sql('select operations from navi_pilot.daily_quota;'), '100');
  await expect(url, token, { action: 'create', expense: sample }, 429, 'daily_quota_exceeded');
  equal(await sql('select count(*) from public.expenses;'), '29');
  // Seed the preceding UTC day to test daily rollover without changing the server clock.
  await sql('update navi_pilot.daily_quota set day = day - 1;');
  await expect(url, token, list, 200);
  equal(await sql('select operations from navi_pilot.daily_quota order by day;'), '100\n1');
  console.log(
    'Quota across two workers: 100 accepted, 25 returned 429, no denied write, fresh UTC day starts at 1',
  );

  await sql('update navi_pilot.scope set enabled = false;');
  await expect(url, token, list, 403, 'disabled');
  await expect(url, token, { action: 'create', expense: sample }, 403, 'disabled');
  equal(await sql('select count(*) from public.expenses;'), '29');
  await stopWorkers();
  const rotatedUrl = await startWorker(rotated, databaseUrl);
  await expect(rotatedUrl, rotated, list, 403, 'disabled');
  await expect(rotatedUrl, token, list, 401, 'unauthorized');
  await sql('update navi_pilot.scope set enabled = true;');
  await expect(rotatedUrl, rotated, list, 200);
  console.log('Switch and rotation: disabled 403, old token 401, replacement token 200');
} finally {
  try {
    await stopWorkers();
  } finally {
    await docker(['rm', '--force', container]).catch(() => {});
  }
}
