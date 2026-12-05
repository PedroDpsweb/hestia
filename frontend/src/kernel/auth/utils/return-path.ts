const roomsPath =
  /^\/dwellings\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/rooms$(?![\s\S])/;

export function authReturnPath(path: string | null | undefined): string | null {
  return path &&
    (path === '/dwellings' ||
      path === '/dwellings?add=true' ||
      path === '/documents' ||
      roomsPath.test(path))
    ? path
    : null;
}
