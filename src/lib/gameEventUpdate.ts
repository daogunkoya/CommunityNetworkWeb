import type { CreateGameEventData, GameEvent, UpdateGameEventData } from '@/services/games';

function text(value?: string | null): string {
  return (value ?? '').trim();
}

function coord(value?: number | null): number | null {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

/** Keep the web game start time as local wall-clock `YYYY-MM-DDTHH:mm`. */
export function toGameDateTimeLocal(value?: string): string {
  if (!value) return '';
  return value.replace(' ', 'T').slice(0, 16);
}

export function gameVenueChanged(event: GameEvent, form: CreateGameEventData): boolean {
  if (text(form.location) !== text(event.location)) return true;
  if (text(form.address) !== text(event.address)) return true;
  if (text(form.city) !== text(event.city)) return true;

  const formLat = coord(form.latitude);
  const formLng = coord(form.longitude);
  const eventLat = coord(event.latitude);
  const eventLng = coord(event.longitude);

  // Event payloads currently omit coordinates. Treat missing originals as unknown,
  // not as a venue change, so a notes-only edit cannot send null lat/lng.
  if (formLat != null && formLat !== eventLat) return true;
  if (formLng != null && formLng !== eventLng) return true;
  if (eventLat != null && formLat == null) return true;
  if (eventLng != null && formLng == null) return true;

  return false;
}

export function buildGameEventUpdatePayload(
  event: GameEvent,
  form: CreateGameEventData,
): UpdateGameEventData {
  const payload: UpdateGameEventData = {
    title: form.title,
    game_type_id: form.game_type_id,
    starts_at: form.starts_at,
    skill_level: form.skill_level > 3 ? 3 : form.skill_level,
    max_participants: form.max_participants,
    waiting_list_enabled: form.waiting_list_enabled,
    notes: form.notes,
    venue_booked: form.venue_booked,
  };

  if (!gameVenueChanged(event, form)) {
    return payload;
  }

  payload.location = form.location;
  payload.address = form.address ?? '';
  payload.city = form.city ?? '';

  const latitude = coord(form.latitude);
  const longitude = coord(form.longitude);
  if (latitude != null) payload.latitude = latitude;
  if (longitude != null) payload.longitude = longitude;

  if (form.state) payload.state = form.state;
  if (form.postal_code) payload.postal_code = form.postal_code;
  if (form.country) payload.country = form.country;

  return payload;
}
