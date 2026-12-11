import { Buffer } from 'node:buffer';
import { createHash, timingSafeEqual } from 'node:crypto';
import { connect, reserveOperation, runOperation } from './database.ts';
import { InputError, readOperation } from './input.ts';

const path = '/functions/v1/navi-expenses';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
let database: ReturnType<typeof connect> | undefined;

function authorized(request: Request): boolean {
  const digest = Deno.env.get('NAVI_TOKEN_SHA256') ?? '';
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token || !/^[0-9a-f]{64}$/.test(digest)) return false;
  return timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(digest, 'hex'));
}

function errorResponse(status: number, error: string, extraHeaders?: Record<string, string>) {
  return Response.json({ error }, { status, headers: { ...headers, ...extraHeaders } });
}

async function handle(request: Request): Promise<Response> {
  const pathname = new URL(request.url).pathname;
  if (pathname !== path && pathname !== '/navi-expenses') return errorResponse(404, 'not_found');
  if (!authorized(request)) return errorResponse(401, 'unauthorized', { 'WWW-Authenticate': 'Bearer' });
  if (request.method !== 'POST') return errorResponse(405, 'method_not_allowed', { Allow: 'POST' });

  try {
    const operation = await readOperation(request);
    database ??= connect();
    const admission = await reserveOperation(database);
    if (!admission.enabled) return errorResponse(403, 'disabled');
    if (!admission.reserved) return errorResponse(429, 'daily_quota_exceeded');

    const result = await runOperation(database, operation);
    if (result.status === 204) return new Response(null, { status: 204, headers });
    return Response.json(result.body, { status: result.status, headers });
  } catch (error) {
    if (error instanceof InputError) return errorResponse(error.status, error.code);
    if (error && typeof error === 'object' && 'code' in error && error.code === '23514') {
      return errorResponse(422, 'invalid_period');
    }
    return errorResponse(503, 'unavailable');
  }
}

Deno.serve({
  hostname: Deno.env.get('NAVI_LISTEN_HOST') ?? '0.0.0.0',
  port: Number(Deno.env.get('NAVI_LISTEN_PORT') ?? '8000'),
}, handle);
