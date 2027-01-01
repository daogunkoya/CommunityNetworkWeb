import type { CreateGameEventData, GameEvent, UpdateGameEventData } from '@/services/games';

export const MAX_GAME_SKILL_LEVEL = 3;

export const GAME_SKILL_LEVELS = [
  { value: 1, label: 'Beginner' },
  { value: 2, label: 'Intermediate' },
  { value: 3, label: 'Advanced' },
] as const;

const VENUE_TEXT_FIELDS = ['location', 'address', 'city', 'state', 'postal_code', 'country'] as const;
const VENUE_COORD_FIELDS = ['latitude', 'longitude'] as const;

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

export function clearedVenueDetails() {
  return {
    address: '',
    city: '',
    state: '',
    postal_code: '',
    country: '',
    latitude: null,
    longitude: null,
    community_name: '',
    borough: '',
  };
}

function optionalVenueText(value: unknown): string | undefined {
  if (value == null) return undefined;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : undefined;
}

function optionalVenueCoord(value: unknown): number | undefined {
  if (value == null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function comparableVenue(source: Partial<CreateGameEventData> | GameEvent | null | undefined) {
  return {
    location: optionalVenueText(source?.location) || '',
    address: optionalVenueText(source?.address) || '',
    city: optionalVenueText(source?.city) || '',
    state: optionalVenueText(source?.state) || '',
    postal_code: optionalVenueText(source?.postal_code) || '',
    country: optionalVenueText(source?.country) || '',
    latitude: optionalVenueCoord(source?.latitude) ?? null,
    longitude: optionalVenueCoord(source?.longitude) ?? null,
  };
}

export function venueChanged(formData: CreateGameEventData, originalEvent?: GameEvent | null): boolean {
  if (!originalEvent) return true;
  const current = comparableVenue(formData);
  const original = comparableVenue(originalEvent);
  return (Object.keys(current) as Array<keyof typeof current>).some(key => current[key] !== original[key]);
}

function omitVenueFields(payload: UpdateGameEventData) {
  for (const field of VENUE_TEXT_FIELDS) delete payload[field];
  for (const field of VENUE_COORD_FIELDS) delete payload[field];
}

function assignChangedVenueFields(payload: UpdateGameEventData, formData: CreateGameEventData, clearMissing: boolean) {
  omitVenueFields(payload);
  for (const field of VENUE_TEXT_FIELDS) {
    const value = optionalVenueText(formData[field]);
    if (value) payload[field] = value;
    else if (clearMissing) payload[field] = null;
  }
  for (const field of VENUE_COORD_FIELDS) {
    const value = optionalVenueCoord(formData[field]);
    if (value !== undefined) payload[field] = value;
    else if (clearMissing) payload[field] = null;
  }
}

/**
 * Create always needs a location. On edit, omit venue fields when the venue is
 * unchanged. When the venue changed, send the new location and null any venue
 * field the form does not have so API PR #5 can clear stale stored values.
 */
export function buildGameEventWritePayload(
  formData: CreateGameEventData,
  originalEvent?: GameEvent | null,
): UpdateGameEventData {
  const payload: UpdateGameEventData = {
    ...formData,
    skill_level: clampGameSkillLevel(formData.skill_level),
  };

  if (originalEvent && !venueChanged(formData, originalEvent)) {
    omitVenueFields(payload);
    return payload;
  }

  assignChangedVenueFields(payload, formData, Boolean(originalEvent));
  return payload;
}
