import { Buffer } from 'node:buffer';
import postgres from 'postgres';

const ownerOperations = new Set(['dashboard', 'switch', 'approve', 'reject', 'revoke', 'download']);
const agentOperations = new Set(['request', 'notice', 'attach', 'get']);
const objectOperations = new Set(['approve', 'reject', 'revoke', 'download', 'attach', 'get']);
const path = '/navi-economy-import';
const maxPdfBytes = 512 * 1024;
const maxBodyBytes = Math.ceil(maxPdfBytes / 3) * 4 + 4096;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest = /^[0-9a-f]{64}$/;
const opaque = /^[a-zA-Z0-9_-]{43}$/;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

type Input = Record<string, unknown>;
type Database = ReturnType<typeof postgres>;
type Deployment = { mode: 'dedicated' } | {
  mode: 'hosted';
  webOrigin: string;
  authOrigin: string;
  databaseAuthority: string;
  databaseUser: string;
};

class InvalidRequest extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

function connect(deployment: Deployment) {
  const hosted = deployment.mode === 'hosted';
  const connection = Deno.env.get(hosted ? 'SUPABASE_DB_URL' : 'NAVI_ECONOMY_DATABASE_URL');
  const url = new URL(connection ?? '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('Invalid pilot database protocol');
  }
  if (hosted) {
    const authority = `${url.hostname}:${url.port || '5432'}`;
    if (authority !== deployment.databaseAuthority || url.username !== deployment.databaseUser ||
      url.pathname !== '/postgres' || url.search || url.hash) {
      throw new Error('Invalid hosted pilot database target');
    }
  } else if (!/^hestia_navi_economy(?:\.[a-z0-9]+)?$/.test(url.username)) {
    throw new Error('Invalid dedicated pilot role');
  }

  const options = {
    prepare: false,
    fetch_types: false,
    onnotice: () => {},
    ssl: ['127.0.0.1', 'localhost'].includes(url.hostname) ? false : { rejectUnauthorized: true },
    max: hosted ? 1 : 4,
    max_pipeline: hosted ? 1 : 0,
    connect_timeout: 5,
    idle_timeout: 20,
    connection: { statement_timeout: 5000 },
  };
  return postgres(url.href, options);
}

async function readInput(request: Request): Promise<Input> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    throw new InvalidRequest(415, 'content_type');
  }
  if (Number(request.headers.get('content-length')) > maxBodyBytes) {
    throw new InvalidRequest(413, 'body_limit');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidRequest(400, 'invalid_request');
  let length = 0;
  const decoder = new TextDecoder();
  let raw = '';
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        throw new InvalidRequest(413, 'body_limit');
      }
      raw += decoder.decode(part.value, { stream: true });
    }
    const input = JSON.parse(raw + decoder.decode());
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new InvalidRequest(400, 'invalid_request');
    }
    return input;
  } catch (error) {
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest(400, 'invalid_request');
  } finally {
    reader.releaseLock();
  }
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function hasControlCharacters(value: string) {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
}

function validate(operation: string, input: Input) {
  const allowed = operation === 'notice'
    ? ['action', 'source', 'kind', 'provider', 'amount_cents', 'period_start', 'period_end']
    : operation === 'attach'
    ? ['action', 'id', 'filename', 'pdf']
    : operation === 'approve'
    ? ['action', 'id', 'dwelling_id', 'group_id']
    : operation === 'switch'
    ? ['action', 'enabled']
    : objectOperations.has(operation)
    ? ['action', 'id']
    : ['action'];
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new InvalidRequest(400, 'invalid_fields');
  }
  if (objectOperations.has(operation) && (typeof input.id !== 'string' || !uuid.test(input.id))) {
    throw new InvalidRequest(400, 'invalid_id');
  }
  if (
    operation === 'approve' &&
    [input.dwelling_id, input.group_id].some((id) => typeof id !== 'string' || !uuid.test(id))
  ) throw new InvalidRequest(400, 'invalid_target');
  if (operation === 'switch' && typeof input.enabled !== 'boolean') {
    throw new InvalidRequest(400, 'invalid_switch');
  }
  if (operation === 'notice') {
    if (
      input.kind !== 'verified_supplier_notice' || !validDate(input.period_start) ||
      !validDate(input.period_end) || input.period_end < input.period_start ||
      typeof input.amount_cents !== 'number' || !Number.isSafeInteger(input.amount_cents) ||
      input.amount_cents < 0 || input.amount_cents > 99999999999 ||
      typeof input.provider !== 'string' || !input.provider.trim() ||
      input.provider.length > 120 || hasControlCharacters(input.provider)
    ) throw new InvalidRequest(422, 'needs_confirmation');
    if (typeof input.source !== 'string' || !digest.test(input.source)) {
      throw new InvalidRequest(400, 'invalid_source');
    }
    input.provider = input.provider.trim();
  }
  if (operation === 'attach') {
    if (
      typeof input.filename !== 'string' || hasControlCharacters(input.filename) ||
      !/^[^/\\]{1,120}\.pdf$/i.test(input.filename) ||
      typeof input.pdf !== 'string'
    ) throw new InvalidRequest(422, 'invalid_pdf');
    try {
      const bytes = atob(input.pdf);
      if (bytes.length > maxPdfBytes) throw new InvalidRequest(413, 'pdf_limit');
      if (!bytes.startsWith('%PDF-') || !bytes.trimEnd().endsWith('%%EOF')) {
        throw new InvalidRequest(422, 'invalid_pdf');
      }
      input.pdf = btoa(bytes);
    } catch (error) {
      if (error instanceof InvalidRequest) throw error;
      throw new InvalidRequest(422, 'invalid_pdf');
    }
  }
}

async function identifyOwner(token: string, deployment: Deployment): Promise<string> {
  const base = Deno.env.get('SUPABASE_URL');
  const publishable = Deno.env.get('SUPABASE_ANON_KEY');
  if (!base || !publishable ||
    (deployment.mode === 'hosted' && base.replace(/\/$/, '') !== deployment.authOrigin)) {
    throw new Error('Invalid Auth configuration');
  }
  const response = await fetch(new URL('/auth/v1/user', base), {
    headers: { Authorization: 'Bearer ' + token, apikey: publishable },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (response.status >= 500) throw new Error('Auth unavailable');
  if (!response.ok) throw new InvalidRequest(401, 'unauthorized');
  const user = await response.json();
  if (typeof user.id !== 'string' || !uuid.test(user.id) || user.is_anonymous) {
    throw new InvalidRequest(401, 'unauthorized');
  }
  return user.id;
}

function runEconomy(
  sql: Database,
  operation: string,
  hash: string | null,
  actor: string | null,
  dwelling: string,
  group: string,
  input: Input,
) {
  return sql`
    select navi_economy.run(${operation}, ${hash}, ${actor}::uuid,
      ${dwelling}::uuid, ${group}::uuid, ${sql.json(input as postgres.JSONValue)}) as result
  `;
}

export function serveEconomy(deployment: Deployment) {
  let database: Database | undefined;
  const allowedOrigin = deployment.mode === 'hosted'
    ? deployment.webOrigin
    : Deno.env.get('NAVI_ECONOMY_WEB_ORIGIN');

  return Deno.serve({
    hostname: Deno.env.get('NAVI_ECONOMY_LISTEN_HOST') ?? '0.0.0.0',
    port: Number(Deno.env.get('NAVI_ECONOMY_LISTEN_PORT') ?? '8000'),
  }, async (request) => {
    const origin = request.headers.get('origin');
    const cors: Record<string, string> = {};
    if (origin && origin === allowedOrigin) {
      cors['Access-Control-Allow-Origin'] = origin;
      cors['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
      cors['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
      cors.Vary = 'Origin';
    }
    const responseHeaders = { ...headers, ...cors };
    const answer = (status: number, body: Input) =>
      Response.json(body, { status, headers: responseHeaders });
    const pathname = new URL(request.url).pathname;
    if (pathname !== path && pathname !== '/functions/v1' + path) {
      return answer(404, { error: 'not_found' });
    }
    if (request.method === 'OPTIONS' && origin && origin === allowedOrigin) {
      return new Response(null, { status: 204, headers: responseHeaders });
    }
    if (request.method !== 'POST' || (origin && origin !== allowedOrigin)) {
      return answer(403, { error: 'unavailable' });
    }
    const token = /^Bearer ([a-zA-Z0-9._-]+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!token || token.length > 4096) return answer(401, { error: 'unauthorized' });
    try {
      const input = await readInput(request);
      const operation = String(input.action);
      const ownerOperation = ownerOperations.has(operation);
      if (!ownerOperation && !agentOperations.has(operation)) {
        return answer(400, { error: 'invalid_operation' });
      }
      validate(operation, input);
      let actor: string | null = null;
      let hash: string | null = null;
      if (ownerOperation) actor = await identifyOwner(token, deployment);
      else {
        if (!opaque.test(token)) return answer(401, { error: 'unauthorized' });
        hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
          .toString('hex');
      }

      if (deployment.mode === 'dedicated') {
        const dwelling = Deno.env.get('NAVI_ECONOMY_DWELLING_ID') ?? '';
        const group = Deno.env.get('NAVI_ECONOMY_GROUP_ID') ?? '';
        if (!uuid.test(dwelling) || !uuid.test(group)) return answer(403, { error: 'unavailable' });
        database ??= connect(deployment);
        const [row] = await runEconomy(database, operation, hash, actor, dwelling, group, input);
        const { status, ...body } = row.result;
        return answer(status, body);
      }

      database ??= connect(deployment);
      const [row] = await database.begin(async (transaction) => {
        // postgres.js supplies a tag at runtime. Its TransactionSql type omits the call signature.
        const tx = transaction as unknown as Database;
        await tx`set local role hestia_navi_economy`;
        await tx`set local row_security = on`;
        const [identity] = await tx`
          select exists (
            select 1 from pg_catalog.pg_roles role
            where role.rolname = current_user and current_user = 'hestia_navi_economy'
              and session_user <> current_user
              and not (role.rolcanlogin or role.rolsuper or role.rolinherit or role.rolcreaterole
                or role.rolcreatedb or role.rolreplication or role.rolbypassrls)
              and not exists (
                select 1 from pg_catalog.pg_auth_members membership where membership.member = role.oid
              )
          ) as restricted
        `;
        if (identity?.restricted !== true) throw new Error('Restricted pilot role unavailable');
        const [scope] = await tx`select dwelling_id, group_id from navi_economy.scope`;
        if (!scope) return [];
        return await runEconomy(tx, operation, hash, actor, scope.dwelling_id, scope.group_id, input);
      });
      if (!row) return answer(403, { error: 'unavailable' });
      const { status, ...body } = row.result;
      return answer(status, body);
    } catch (error) {
      if (error instanceof InvalidRequest) return answer(error.status, { error: error.code });
      return answer(503, { error: 'unavailable' });
    }
  });
}
