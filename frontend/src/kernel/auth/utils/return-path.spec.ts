import { authReturnPath } from './return-path';

describe('authReturnPath', () => {
  it.each([
    '/dwellings',
    '/dwellings?add=true',
    '/documents',
    '/demo/navi-expenses',
    '/demo/navi-economy',
    '/economy',
    '/economy/dwellings/00000000-0000-4000-8000-000000000001/expenses/00000000-0000-4000-8000-000000000002',
    '/dwellings/00000000-0000-4000-8000-000000000001',
    '/dwellings/00000000-0000-4000-8000-000000000001?floor=00000000-0000-4000-8000-000000000002',
    '/dwellings/00000000-0000-4000-8000-000000000001/floors?floor=00000000-0000-4000-8000-000000000002',
    '/dwellings/00000000-0000-4000-8000-000000000001/floors/00000000-0000-4000-8000-000000000002/rooms/00000000-0000-4000-8000-000000000003',
    '/dwellings/00000000-0000-4000-8000-000000000001/rooms',
  ])('allows the exact route %s', (path) => {
    expect(authReturnPath(path)).toBe(path);
  });

  it.each([
    null,
    '/',
    'https://example.test/dwellings',
    '//example.test',
    '/\\example.test',
    '/%2fexample.test',
    '/dwellings/..',
    '/dwellings/00000000-0000-4000-8000-000000000001?floor=https://example.test',
    '/dwellings/00000000-0000-4000-8000-000000000001/floors/00000000-0000-4000-8000-000000000002/rooms/00000000-0000-4000-8000-000000000003?next=/other',
    '/dwellings/00000000-0000-4000-8000-000000000001/floors/00000000-0000-4000-8000-000000000002/rooms/not-a-uuid',
    '/dwellings#example',
    '/demo/navi-expenses?returnTo=https://example.test',
    '/dwellings?add=true&add=false',
    '/dwellings?returnTo=https://example.test',
    '/dwellings(aux:other)',
    ' /dwellings',
  ])('ignores the destination %s', (path) => {
    expect(authReturnPath(path)).toBeNull();
  });
});
