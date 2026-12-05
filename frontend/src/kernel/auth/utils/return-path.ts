export function authReturnPath(path: string | null | undefined): string | null {
  return path === '/dwellings' || path === '/dwellings?add=true' || path === '/documents'
    ? path
    : null;
}
