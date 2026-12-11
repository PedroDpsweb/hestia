import { serveEconomy } from './handler.ts';

// Public deployment coordinates for the temporary Hestia trial.
serveEconomy({
  mode: 'hosted',
  webOrigin: 'https://frontend-nine-nu-sarbrlf55y.vercel.app',
  authOrigin: 'https://yjmbaqjntcnqmjtcaqif.supabase.co',
  databaseAuthority: 'db.yjmbaqjntcnqmjtcaqif.supabase.co:5432',
  databaseUser: 'postgres',
});
