export function isUniqueConstraintError(err: unknown): boolean {
  const parts: string[] = [];
  if (err instanceof Error) {
    parts.push(err.message);
    if ('cause' in err && err.cause) parts.push(String(err.cause));
  } else {
    parts.push(String(err));
  }
  const combined = parts.join(' ').toLowerCase();
  return (
    combined.includes('unique constraint failed') ||
    combined.includes('sqlite_constraint_unique')
  );
}
