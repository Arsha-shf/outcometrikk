function segments(pathname: string): string[] {
  return pathname.split('/').filter(Boolean);
}

export function isExactRoute(pathname: string, route: string): boolean {
  const actual = segments(pathname);
  const expected = segments(route);
  return (
    actual.length === expected.length &&
    expected.every((segment, index) => actual[index] === segment)
  );
}

export function isRouteOrChild(pathname: string, route: string): boolean {
  const actual = segments(pathname);
  const expected = segments(route);
  return (
    actual.length >= expected.length &&
    expected.every((segment, index) => actual[index] === segment)
  );
}

export function decodeRouteSegment(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const decoded = decodeURIComponent(value);
    return decoded || null;
  } catch {
    return null;
  }
}
