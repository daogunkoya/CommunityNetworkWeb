import { getStorageUrlSafe } from '@/utils/storage';

export function avatarImageSrc(avatar?: string | null): string | undefined {
  if (!avatar) return undefined;
  const value = avatar.trim();
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value) || value.startsWith('data:')) return value;
  if (value.includes('/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(value)) {
    return getStorageUrlSafe(value);
  }
  return undefined;
}

export function avatarInitials(name?: string | null, fallback = '?'): string {
  const initials = (name || '')
    .split(' ')
    .map(part => part.trim()[0])
    .filter(Boolean)
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return initials || fallback;
}
