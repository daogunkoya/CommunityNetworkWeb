const RETURN_KEY = 'mg_return_to';

const ALLOWED_PATH = [
  /^\/$/,
  /^\/dashboard\/?$/,
  /^\/discussion(?:\/[^/]+)?\/?$/,
  /^\/discussions\/[^/]+\/?$/,
  /^\/games(?:\/[^/]+)?\/?$/,
  /^\/tournament(?:\/[^/]+)?\/?$/,
  /^\/messages\/?$/,
  /^\/profile\/?$/,
  /^\/admin\/reports\/?$/,
  /^\/privacy\/?$/,
  /^\/terms\/?$/,
  /^\/eula\/?$/,
  /^\/contact\/?$/,
  /^\/delete-account\/?$/,
];

function decodeRepeatedly(value: string): string | null {
  let current = value;
  for (let i = 0; i < 3; i += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) return current;
      current = next;
    } catch {
      return null;
    }
  }
  return current;
}

/** Same-origin path only. Rejects protocol-relative URLs, schemes, and unknown routes. */
export function safeReturnPath(raw: unknown, fallback = '/dashboard'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  const decoded = decodeRepeatedly(trimmed);
  if (!decoded) return fallback;
  if (!decoded.startsWith('/') || decoded.startsWith('//')) return fallback;
  if (decoded.includes('\\') || decoded.includes('://') || decoded.includes('..')) return fallback;

  const path = decoded.split('#')[0];
  const pathname = path.split('?')[0] || '/';
  if (pathname === '/signin' || pathname === '/auth' || pathname === '/register') return fallback;
  if (!ALLOWED_PATH.some(pattern => pattern.test(pathname))) return fallback;
  return path;
}

export function rememberReturnPath(path: string): void {
  const safe = safeReturnPath(path, '');
  if (!safe) return;
  try {
    sessionStorage.setItem(RETURN_KEY, safe);
  } catch {
    // Ignore storage failures; the query string still carries the return path.
  }
}

export function readReturnPath(search: string, stateFrom?: { pathname?: string; search?: string } | null): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const fromQuery = params.get('next');
  if (fromQuery) return safeReturnPath(fromQuery);

  if (stateFrom?.pathname) {
    return safeReturnPath(`${stateFrom.pathname}${stateFrom.search || ''}`);
  }

  try {
    const stored = sessionStorage.getItem(RETURN_KEY);
    if (stored) return safeReturnPath(stored);
  } catch {
    // Fall through to the default landing page after sign-in.
  }

  return '/dashboard';
}

export function clearReturnPath(): void {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function signInReason(path: string): string {
  const pathname = safeReturnPath(path, '/dashboard').split('?')[0];
  if (pathname.startsWith('/games')) return 'Sign in to view games and join a match.';
  if (pathname.startsWith('/tournament')) return 'Sign in to view tournaments.';
  if (pathname.startsWith('/messages')) return 'Sign in to view your messages.';
  if (pathname.startsWith('/discussion')) return 'Sign in to view discussions.';
  if (pathname.startsWith('/admin')) return 'Sign in with an admin account to review reports.';
  if (pathname.startsWith('/profile')) return 'Sign in to view your profile.';
  if (pathname.startsWith('/dashboard')) return 'Sign in to open your dashboard.';
  return 'Sign in to continue to the page you requested.';
}

export function withReturnPath(path: string, fromPath: string): string {
  const safe = safeReturnPath(fromPath, '');
  if (!safe || safe === '/dashboard') return path;
  rememberReturnPath(safe);
  const join = path.includes('?') ? '&' : '?';
  return `${path}${join}next=${encodeURIComponent(safe)}`;
}

export function signInUrl(fromPath: string): string {
  const safe = safeReturnPath(fromPath, '');
  if (!safe) return '/signin';
  rememberReturnPath(safe);
  return `/signin?next=${encodeURIComponent(safe)}`;
}

export function registerUrl(fromPath: string): string {
  return withReturnPath('/register', fromPath);
}
