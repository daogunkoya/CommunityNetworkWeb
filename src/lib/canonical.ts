const SITE = 'https://matchgrinder.com';

const PUBLIC_CANONICAL_PATHS = new Set([
  '/',
  '/signin',
  '/register',
  '/privacy',
  '/terms',
  '/eula',
  '/contact',
  '/delete-account',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/resend-verification',
]);

export function canonicalUrlForPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (PUBLIC_CANONICAL_PATHS.has(path)) {
    return path === '/' ? `${SITE}/` : `${SITE}${path}`;
  }
  if (
    path.startsWith('/games') ||
    path.startsWith('/tournament') ||
    path.startsWith('/discussion') ||
    path.startsWith('/messages') ||
    path.startsWith('/profile') ||
    path.startsWith('/dashboard') ||
    path.startsWith('/admin/reports')
  ) {
    return `${SITE}${path}`;
  }
  return `${SITE}/`;
}

export function applyCanonical(pathname: string): void {
  if (typeof document === 'undefined') return;
  const href = canonicalUrlForPath(pathname);
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
  const ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl) ogUrl.setAttribute('content', href);
}
