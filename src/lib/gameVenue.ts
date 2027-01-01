import type { CreateGameEventData, GameEvent } from '@/services/games';

export const MAX_GAME_SKILL_LEVEL = 3;

export const GAME_SKILL_LEVELS = [
  { value: 1, label: 'Beginner' },
  { value: 2, label: 'Intermediate' },
  { value: 3, label: 'Advanced' },
] as const;

export function clampGameSkillLevel(level: number | string | null | undefined): number {
  const parsed = typeof level === 'string' ? parseInt(level, 10) : Number(level);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  if (parsed > MAX_GAME_SKILL_LEVEL) return MAX_GAME_SKILL_LEVEL;
  return parsed;
}

export function venueFieldsFromEvent(event: Pick<GameEvent, 'location' | 'address' | 'city' | 'state' | 'postal_code' | 'country' | 'latitude' | 'longitude' | 'borough' | 'community'>) {
  return {
    location: event.location || '',
    address: event.address || '',
    city: event.city || '',
    state: event.state || '',
    postal_code: event.postal_code || '',
    country: event.country || '',
    latitude: event.latitude ?? null,
    longitude: event.longitude ?? null,
    community_name: event.community?.name || '',
    borough: event.borough || '',
  };
}

function optionalVenueText(value: string | undefined): string | undefined {
  if (value == null) return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Always send the core venue set together so an edit cannot persist location alone. */
export function buildGameEventWritePayload(formData: CreateGameEventData): CreateGameEventData {
  const payload: CreateGameEventData = {
    ...formData,
    skill_level: clampGameSkillLevel(formData.skill_level),
    location: formData.location,
    address: formData.address ?? '',
    city: formData.city ?? '',
    latitude: formData.latitude ?? null,
    longitude: formData.longitude ?? null,
  };

  const state = optionalVenueText(formData.state);
  const postalCode = optionalVenueText(formData.postal_code);
  const country = optionalVenueText(formData.country);

  if (state) payload.state = state;
  else delete payload.state;
  if (postalCode) payload.postal_code = postalCode;
  else delete payload.postal_code;
  if (country) payload.country = country;
  else delete payload.country;

  return payload;
}
