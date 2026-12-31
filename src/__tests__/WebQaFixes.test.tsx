import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { SigninFlow } from '@/components/auth/SigninFlow';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { authService } from '@/services/auth';
import { gameService } from '@/services/games';
import { isAtLeastMinimumAge } from '@/lib/age';

vi.mock('@/hooks/useAuth');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const root = resolve(__dirname, '../..');

function hslTripletToRgb(triplet: string): [number, number, number] {
  const [hRaw, sRaw, lRaw] = triplet.trim().split(/\s+/);
  const h = Number(hRaw);
  const s = Number(sRaw.replace('%', '')) / 100;
  const l = Number(lRaw.replace('%', '')) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255)) as [number, number, number];
}

function relativeLuminance([r, g, b]: [number, number, number]) {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: [number, number, number], b: [number, number, number]) {
  const lighter = Math.max(relativeLuminance(a), relativeLuminance(b));
  const darker = Math.min(relativeLuminance(a), relativeLuminance(b));
  return (lighter + 0.05) / (darker + 0.05);
}

function cssVar(css: string, name: string) {
  const match = css.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`missing ${name}`);
  return match[1].trim();
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
});

it('stores light theme surfaces as HSL so the sign-in divider sits on white', () => {
  const css = readFileSync(resolve(root, 'src/index.css'), 'utf8');
  for (const name of ['--background', '--card', '--popover', '--muted', '--primary-foreground', '--accent-foreground']) {
    expect(cssVar(css, name)).toBe('0 0% 100%');
  }
  expect(css).not.toMatch(/--(?:background|card|popover|muted|primary-foreground|accent-foreground):\s*255 255 255/);

  const background = hslTripletToRgb(cssVar(css, '--background'));
  const mutedForeground = hslTripletToRgb(cssVar(css, '--muted-foreground'));
  const foreground = hslTripletToRgb(cssVar(css, '--foreground'));
  expect(background).toEqual([255, 255, 255]);
  expect(contrastRatio(mutedForeground, background)).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
});

it('keeps Continue with Google on the sign-in page next to the email divider', () => {
  render(
    <MemoryRouter initialEntries={['/signin']}>
      <SigninFlow />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeEnabled();
  expect(screen.getByText(/Or continue with email/i)).toBeInTheDocument();
  expect(document.getElementById('google-signin-button')).not.toBeNull();
});

it('preserves the Google authentication request contract and 13+ minimum age', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  await authService.socialAuth({ provider: 'google', token: 'test-id-token', userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' } });
  expect(post).toHaveBeenCalledWith('/auth', { auth_type: 2, credentials: { access_token: 'test-id-token', provider_id: 'google-id', profile: { email: 'qa@example.com', first_name: 'QA', last_name: 'User' } } });
  expect(isAtLeastMinimumAge('2014-01-01', new Date('2026-12-31'))).toBe(false);
  expect(isAtLeastMinimumAge('2013-12-31', new Date('2026-12-31'))).toBe(true);
});

it('sends games search text as search and leaves location unused unless a real location filter is set', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: [], pagination: { current_page: 1, last_page: 1, per_page: 12, total: 0 } } });
  await gameService.getEvents({ search: 'evening tennis', game_type: 'Tennis' });
  expect(get).toHaveBeenCalledWith('/events?search=evening+tennis&game_type=Tennis');

  get.mockClear();
  await gameService.getEvents({ location: 'York' });
  expect(get).toHaveBeenCalledWith('/events?location=York');
});

it('does not cache missing /assets responses and hides the nginx version on port 80', () => {
  const conf = readFileSync(resolve(root, 'deploy/nginx/matchgrinder.conf'), 'utf8');
  expect(conf).toContain('try_files $uri =404');
  expect(conf).toContain('add_header Cache-Control "public, max-age=31536000, immutable";');
  expect(conf).not.toContain('add_header Cache-Control "public, max-age=31536000, immutable" always;');
  expect(conf).toContain('location @assets_404');
  expect(conf).toContain('Cache-Control "no-store" always');

  const port80Blocks = [...conf.matchAll(/server \{[^}]*listen 80;[^}]*\}/gs)].map(match => match[0]);
  expect(port80Blocks.length).toBeGreaterThanOrEqual(2);
  for (const block of port80Blocks) {
    expect(block).toContain('server_tokens off;');
  }
});

it('gates the HTTPS www redirect until the certificate covers www', () => {
  const conf = readFileSync(resolve(root, 'deploy/nginx/matchgrinder.conf'), 'utf8');
  expect(conf).toContain('listen 80;');
  expect(conf).toContain('server_name www.matchgrinder.com');
  expect(conf).toMatch(/#\s*server \{[\s\S]*#\s*listen 443 ssl;[\s\S]*#\s*server_name www\.matchgrinder\.com;/);
  expect(conf).toContain('docs/www-domain-runbook.md');

  const uncommented = conf.replace(/^\s*#.*$/gm, '');
  expect(uncommented).not.toMatch(/listen 443 ssl;\s*server_name www\.matchgrinder\.com;/);

  const runbook = readFileSync(resolve(root, 'docs/www-domain-runbook.md'), 'utf8');
  expect(runbook).toContain('13.43.192.8');
  expect(runbook).toContain('sudo certbot --nginx -d matchgrinder.com -d www.matchgrinder.com --expand');
  expect(runbook).toContain('sudo nginx -t');
  expect(runbook).not.toMatch(/AKIA[0-9A-Z]{16}/);
  expect(runbook.toLowerCase()).not.toContain('aws_secret_access_key');
});
