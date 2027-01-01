export interface NotificationLinkSource {
  url?: string | null;
  game_id?: number | string | null;
  game_event_id?: number | string | null;
  discussion_id?: number | string | null;
  tournament_id?: number | string | null;
  conversation_id?: number | string | null;
  reason?: string | null;
  target_type?: string | null;
  target_id?: number | string | null;
  type?: string | null;
  data?: Record<string, unknown> | null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function firstPresent(...values: unknown[]): string | null {
  for (const value of values) {
    if (value == null || value === '') continue;
    return String(value);
  }
  return null;
}

function pathFromUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Fall through and treat the value as a path.
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/** Map API notification URLs onto the web routes `/games/:id`, `/discussion/:id`, `/tournament/:id`. */
export function mapNotificationUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const path = pathFromUrl(url);
  if (!path) return null;

  const discussions = path.match(/^\/discussions\/([^/?#]+)/i);
  if (discussions) return `/discussion/${discussions[1]}`;

  const discussion = path.match(/^\/discussion\/([^/?#]+)/i);
  if (discussion) return `/discussion/${discussion[1]}`;

  const games = path.match(/^\/games\/([^/?#]+)/i);
  if (games) return `/games/${games[1]}`;

  const game = path.match(/^\/game\/([^/?#]+)/i);
  if (game) return `/games/${game[1]}`;

  const tournaments = path.match(/^\/tournaments\/([^/?#]+)/i);
  if (tournaments) return `/tournament/${tournaments[1]}`;

  const tournament = path.match(/^\/tournament\/([^/?#]+)/i);
  if (tournament) return `/tournament/${tournament[1]}`;

  const messages = path.match(/^\/messages\/([^/?#]+)/i);
  if (messages) return `/messages?conversation=${messages[1]}`;

  return path;
}

export function notificationHref(notification: NotificationLinkSource | null | undefined): string | null {
  if (!notification) return null;
  const nested = asRecord(notification.data);
  const source = { ...nested, ...notification };

  const targetType = String(source.target_type || '').toLowerCase();
  const targetId = firstPresent(source.target_id);
  const discussionId = firstPresent(source.discussion_id, targetType === 'discussion' ? targetId : null);
  const gameId = firstPresent(
    source.game_id,
    source.game_event_id,
    targetType === 'game' ? targetId : null,
  );
  const tournamentId = firstPresent(source.tournament_id, targetType === 'tournament' ? targetId : null);
  const conversationId = firstPresent(
    source.conversation_id,
    targetType === 'conversation' || targetType === 'message' ? targetId : null,
  );
  const type = String(source.type || '').toLowerCase();

  if (discussionId) return `/discussion/${discussionId}`;
  if (gameId) return `/games/${gameId}`;
  if (tournamentId) return `/tournament/${tournamentId}`;
  if (conversationId || type === 'new_message') {
    return conversationId ? `/messages?conversation=${conversationId}` : '/messages';
  }

  const mapped = mapNotificationUrl(typeof source.url === 'string' ? source.url : null);
  if (mapped) return mapped;

  return null;
}

export function notificationTitle(notification: NotificationLinkSource | null | undefined): string {
  if (!notification) return 'Notification';
  const nested = asRecord(notification.data);
  const title = nested.title ?? (notification as { title?: unknown }).title;
  return title ? String(title) : 'Notification';
}

export function notificationBody(notification: NotificationLinkSource | null | undefined): string {
  if (!notification) return '';
  const nested = asRecord(notification.data);
  const body = nested.body || nested.message || (notification as { body?: unknown }).body || '';
  const reason = nested.reason || (notification as { reason?: unknown }).reason || '';
  const bodyText = body ? String(body) : '';
  const reasonText = reason ? String(reason) : '';
  if (bodyText && reasonText && !bodyText.includes(reasonText)) return `${bodyText} ${reasonText}`;
  return bodyText || reasonText;
}
