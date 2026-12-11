import postgres from 'postgres';
import type { Operation } from './input.ts';

const pageSize = 20;
const login = 'hestia_navi';

export function connect() {
  const url = new URL(Deno.env.get('NAVI_DATABASE_URL') ?? '');
  const isLocal = ['127.0.0.1', 'localhost'].includes(url.hostname);
  const isPilotLogin = url.username === login || url.username.startsWith(login + '.');
  if (!isPilotLogin || !['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('Invalid pilot database configuration');
  }

  const options = {
    prepare: false,
    fetch_types: false,
    onnotice: () => {},
    ssl: isLocal ? false : { rejectUnauthorized: true },
    max: 4,
    // Keep one in-flight query per socket on Edge Runtime and transaction poolers.
    max_pipeline: 0,
    connect_timeout: 5,
    idle_timeout: 20,
    connection: { statement_timeout: 5000 },
  };
  return postgres(url.href, options);
}

type Database = ReturnType<typeof connect>;

export async function reserveOperation(database: Database) {
  // The WHERE clause is re-evaluated after any concurrent update of the daily row.
  const [admission] = await database<{ enabled: boolean; reserved: boolean }[]>`
    with reservation as (
      insert into navi_pilot.daily_quota as quota (day, operations)
      select (statement_timestamp() at time zone 'UTC')::date, 1
      from navi_pilot.scope
      on conflict (day) do update set operations = quota.operations + 1
      where quota.operations < 100
      returning operations
    )
    select exists (select 1 from navi_pilot.scope) as enabled,
           exists (select 1 from reservation) as reserved
  `;
  return admission;
}

export async function runOperation(database: Database, operation: Operation) {
  // RLS supplies the scope for all queries, including lookup by a user-supplied UUID.
  const columns = database`
    id, kind, left(description, 240) as description, amount::text as amount,
    currency::text as currency, period_start::text as period_start,
    period_end::text as period_end, paid_on::text as paid_on
  `;

  switch (operation.action) {
    case 'create': {
      const expense = operation.expense;
      const [created] = await database`
        insert into public.expenses
          (user_id, space_id, kind, description, amount, currency, period_start, period_end, paid_on)
        select scope.user_id, scope.space_id, ${expense.kind}, ${expense.description},
               ${expense.amount}, ${expense.currency ?? 'EUR'},
               ${expense.period_start}, ${expense.period_end}, ${expense.paid_on ?? null}
        from navi_pilot.scope as scope
        returning ${columns}
      `;
      return created ? { status: 201, body: created } : { status: 403, body: { error: 'disabled' } };
    }
    case 'list': {
      const rows = await database<{ id: string }[]>`
        select ${columns} from public.expenses
        where (${operation.after}::uuid is null or id > ${operation.after}::uuid)
        order by id limit ${pageSize + 1}
      `;
      const items = rows.slice(0, pageSize);
      return {
        status: 200,
        body: { items, next: rows.length > pageSize ? items[pageSize - 1].id : null },
      };
    }
    case 'get': {
      const [found] = await database`
        select ${columns} from public.expenses where id = ${operation.id}
      `;
      return found ? { status: 200, body: found } : missing;
    }
    case 'update': {
      const [updated] = await database`
        update public.expenses set ${database(operation.expense)}
        where id = ${operation.id} returning ${columns}
      `;
      return updated ? { status: 200, body: updated } : missing;
    }
    case 'delete': {
      const [deleted] = await database`
        delete from public.expenses where id = ${operation.id} returning id
      `;
      return deleted ? { status: 204, body: null } : missing;
    }
    case 'summary': {
      const start = operation.month + '-01';
      const totals = await database`
        select kind, currency::text as currency, sum(amount)::text as amount
        from public.expenses
        where period_start >= ${start}::date
          and period_start < ${start}::date + interval '1 month'
        group by kind, currency order by kind, currency
      `;
      return { status: 200, body: { month: operation.month, totals } };
    }
  }
}

const missing = { status: 404, body: { error: 'not_found' } };
