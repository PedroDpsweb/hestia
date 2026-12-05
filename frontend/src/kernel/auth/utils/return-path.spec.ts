import { authReturnPath } from './return-path';

describe('authReturnPath', () => {
  it.each([
    '/dwellings',
    '/dwellings?add=true',
    '/documents',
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
    '/dwellings#example',
    '/dwellings?add=true&add=false',
    '/dwellings?returnTo=https://example.test',
    '/dwellings(aux:other)',
    ' /dwellings',
  ])('ignores the destination %s', (path) => {
    expect(authReturnPath(path)).toBeNull();
  });
});
