export function publicName(
  person?: { name?: string | null; display_name?: string | null } | null,
  fallback = 'Unknown',
): string {
  const value = person?.name?.trim() || person?.display_name?.trim();
  return value || fallback;
}
