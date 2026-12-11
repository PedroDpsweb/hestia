const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const dwellingPath = new RegExp(
  `^/dwellings/${uuid}(?:/rooms|/floors/${uuid}/rooms/${uuid}|(?:/floors)?(?:[?]floor=${uuid})?)(?![\\s\\S])`,
  'i',
);

const economyPath = new RegExp(
  `^/economy(?:/dwellings(?:/${uuid}(?:/expenses/${uuid})?)?)?(?![\\s\\S])`,
  'i',
);

export function authReturnPath(path: string | null | undefined): string | null {
  return path &&
    (path === '/dwellings' ||
      path === '/dwellings?add=true' ||
      path === '/documents' ||
      path === '/demo/navi-expenses' ||
      path === '/demo/navi-economy' ||
      path === '/economy/dwellings?add=true' ||
      dwellingPath.test(path) ||
      economyPath.test(path))
    ? path
    : null;
}
