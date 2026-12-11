const maxBodyBytes = 4096;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const month = /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/;
const kinds = ['tax', 'fee', 'utility', 'insurance_premium', 'other'];
const currencies = ['EUR', 'USD', 'GBP'];

type ExpenseFields = Record<string, string | null>;

export type Operation =
  | { action: 'create'; expense: ExpenseFields }
  | { action: 'list'; after: string | null }
  | { action: 'get' | 'delete'; id: string }
  | { action: 'update'; id: string; expense: ExpenseFields }
  | { action: 'summary'; month: string };

export class InputError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

function invalid(): never {
  throw new InputError(400, 'invalid_request');
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function onlyKeys(input: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(input).some((key) => !allowed.includes(key))) invalid();
}

function matching(value: unknown, pattern: RegExp): string {
  if (typeof value !== 'string' || value !== value.trim() || !pattern.test(value)) invalid();
  return value;
}

function date(value: unknown): string {
  const text = matching(value, /^(?!0000)[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
  const timestamp = new Date(text + 'T00:00:00Z');
  if (Number.isNaN(timestamp.getTime()) || timestamp.toISOString().slice(0, 10) !== text) {
    invalid();
  }
  return text;
}

const fields = {
  kind(value: unknown) {
    if (typeof value !== 'string' || !kinds.includes(value)) invalid();
    return value;
  },
  description(value: unknown) {
    if (
      typeof value !== 'string' || !value.trim() || !value.isWellFormed() ||
      value.includes('\0') || [...value].length > 240
    ) invalid();
    return value.trim();
  },
  amount(value: unknown) {
    return matching(value, /^[0-9]{1,10}(\.[0-9]{1,2})?$/);
  },
  currency(value: unknown) {
    if (typeof value !== 'string' || !currencies.includes(value)) invalid();
    return value;
  },
  period_start: date,
  period_end: date,
  paid_on(value: unknown) {
    return value === null ? null : date(value);
  },
};

function expense(value: unknown, create: boolean): ExpenseFields {
  const input = object(value);
  onlyKeys(input, Object.keys(fields));
  if (create) {
    for (const key of ['kind', 'description', 'amount', 'period_start', 'period_end']) {
      if (!Object.hasOwn(input, key)) invalid();
    }
  } else if (Object.keys(input).length === 0) {
    invalid();
  }

  const validated: ExpenseFields = {};
  for (const key of Object.keys(input) as (keyof typeof fields)[]) {
    validated[key] = fields[key](input[key]);
  }
  if (validated.period_start && validated.period_end && validated.period_end < validated.period_start) {
    throw new InputError(422, 'invalid_period');
  }
  return validated;
}

function operation(value: unknown): Operation {
  const input = object(value);
  switch (input.action) {
    case 'create':
      onlyKeys(input, ['action', 'expense']);
      return { action: input.action, expense: expense(input.expense, true) };
    case 'list':
      onlyKeys(input, ['action', 'after']);
      return {
        action: input.action,
        after: Object.hasOwn(input, 'after') ? matching(input.after, uuid) : null,
      };
    case 'get':
    case 'delete':
      onlyKeys(input, ['action', 'id']);
      return { action: input.action, id: matching(input.id, uuid) };
    case 'update':
      onlyKeys(input, ['action', 'id', 'expense']);
      return {
        action: input.action,
        id: matching(input.id, uuid),
        expense: expense(input.expense, false),
      };
    case 'summary':
      onlyKeys(input, ['action', 'month']);
      return { action: input.action, month: matching(input.month, month) };
    default:
      invalid();
  }
}

export async function readOperation(request: Request): Promise<Operation> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') throw new InputError(415, 'unsupported_media_type');
  if (Number(request.headers.get('content-length')) > maxBodyBytes) {
    throw new InputError(413, 'body_too_large');
  }
  if (!request.body) invalid();

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  let value: unknown;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maxBodyBytes) {
        void reader.cancel().catch(() => {});
        throw new InputError(413, 'body_too_large');
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    value = JSON.parse(body + decoder.decode());
  } catch (error) {
    if (error instanceof InputError) throw error;
    invalid();
  } finally {
    reader.releaseLock();
  }
  return operation(value);
}
