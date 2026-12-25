export const MINIMUM_AGE = 13;

export function ageFromDateOfBirth(dateOfBirth: string, now = new Date()): number | null {
  if (!dateOfBirth) return null;
  const born = new Date(dateOfBirth);
  if (Number.isNaN(born.getTime())) return null;
  let age = now.getFullYear() - born.getFullYear();
  const monthDiff = now.getMonth() - born.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < born.getDate())) age -= 1;
  return age;
}

export function isAtLeastMinimumAge(dateOfBirth: string, now = new Date()): boolean {
  const age = ageFromDateOfBirth(dateOfBirth, now);
  return age !== null && age >= MINIMUM_AGE;
}

export function maximumDateOfBirthForMinimumAge(now = new Date()): string {
  const latest = new Date(now.getFullYear() - MINIMUM_AGE, now.getMonth(), now.getDate());
  const year = latest.getFullYear();
  const month = String(latest.getMonth() + 1).padStart(2, '0');
  const day = String(latest.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
