import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { useAuth } from '@/hooks/useAuth';
import { isAtLeastMinimumAge, maximumDateOfBirthForMinimumAge } from '@/lib/age';
import { avatarImageSrc, avatarInitials } from '@/lib/avatars';
import { canonicalUrlForPath } from '@/lib/canonical';
import { formatDateWithYear, formatGameWhen } from '@/lib/dates';
import { featuredTournament } from '@/lib/featuredTournament';
import type { Tournament } from '@/services/tournaments';
import GameDetail from '@/pages/GameDetail';
import { gameService, type GameEvent } from '@/services/games';
import discussionsService from '@/services/discussions';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router-dom';

vi.mock('@/hooks/useAuth');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/games', async importOriginal => {
  const actual = await importOriginal<typeof import('@/services/games')>();
  return { ...actual, gameService: { ...actual.gameService, getEvent: vi.fn() } };
});
vi.mock('@/services/discussions', () => ({ default: { getDiscussions: vi.fn() } }));

const root = resolve(__dirname, '../..');

it('keeps Google sign-in available and uses a darker accessible button colour', () => {
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(<MemoryRouter><GoogleAuthButton /></MemoryRouter>);
  const button = screen.getByRole('button', { name: /Continue with Google/i });
  expect(button).toBeEnabled();
  expect(button.className).toContain('bg-[#0B57D0]');
});

it('rejects under-13 dates of birth and keeps the minimum age at 13', () => {
  expect(isAtLeastMinimumAge('2016-12-23', new Date('2026-12-23'))).toBe(false);
  expect(isAtLeastMinimumAge('2013-12-23', new Date('2026-12-23'))).toBe(true);
  expect(maximumDateOfBirthForMinimumAge(new Date(2026, 11, 23))).toBe('2013-12-23');
  expect(maximumDateOfBirthForMinimumAge(new Date(2026, 0, 1, 0, 30))).toBe('2013-01-01');
  const terms = readFileSync(resolve(root, 'src/pages/TermsOfService.tsx'), 'utf8');
  expect(terms).toContain('at least 13 years old');
});

it('sets a per-route canonical and formats dates with the year', () => {
  expect(canonicalUrlForPath('/privacy')).toBe('https://matchgrinder.com/privacy');
  expect(canonicalUrlForPath('/')).toBe('https://matchgrinder.com/');
  expect(formatDateWithYear('2027-06-15 18:00')).toMatch(/2027/);
  expect(formatGameWhen('2027-06-15 18:00', 'in 6 months')).toMatch(/2027/);
});

it('prefers an upcoming active tournament over a cancelled past one', () => {
  const cancelled = {
    id: 11, name: 'Old Cup', status: 'cancelled', starts_at: '2025-09-09 10:00:00',
  } as Tournament;
  const upcoming = {
    id: 21, name: 'Winter Open', status: 'open', starts_at: '2027-01-15 10:00:00',
  } as Tournament;
  expect(featuredTournament([cancelled, upcoming], Date.parse('2026-12-23'))?.id).toBe(21);
});

it('does not treat raw avatar codes as image URLs', () => {
  expect(avatarImageSrc('AU')).toBeUndefined();
  expect(avatarImageSrc('https://example.com/a.png')).toBe('https://example.com/a.png');
  expect(avatarInitials('Apple User')).toBe('AU');
});

it('hides Leave Game for the organiser', async () => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 9, first_name: 'Alex', last_name: 'Host', email: 'alex@example.com' },
    loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  const event: GameEvent = {
    id: 12, title: 'Evening Tennis', sport: 'Tennis', location: 'York',
    starts_at: '2099-01-01T18:00:00Z', starts_at_relative: 'Tomorrow',
    skill_level: 1, skill_level_label: 'Beginner', venue_booked: true,
    current_participants: 1, max_participants: 4, waiting_list_enabled: false, is_full: false,
    organiser: { id: 9, name: 'Alex Host' }, participants: [],
    user_participation: { is_participating: true, is_waiting: false, can_join: false },
    created_at: '2026-12-01', updated_at: '2026-12-01',
  };
  vi.mocked(gameService.getEvent).mockResolvedValue(event);
  vi.mocked(discussionsService.getDiscussions).mockResolvedValue({ data: [] } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/games/12']}>
        <Routes>
          <Route path="/games/:id" element={<GameDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Leave Game' })).not.toBeInTheDocument();
});

it('disconnects the Lindy observer after the widget appears', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const source = readFileSync(resolve(__dirname, '../lib/lindy.ts'), 'utf8');
  expect(source).toContain('observer?.disconnect()');
  expect(source).toContain('disconnectLindyObserver');
});

it('prepares cache headers, HTTP/2, hidden nginx version, and security.txt', () => {
  const conf = readFileSync(resolve(root, 'deploy/nginx/matchgrinder.conf'), 'utf8');
  expect(conf).toContain('listen 443 ssl http2');
  expect(conf).toContain('server_tokens off');
  expect(conf).toContain('Cache-Control "public, max-age=31536000, immutable"');
  expect(conf).toContain('Cache-Control "no-cache"');
  const security = readFileSync(resolve(root, 'public/.well-known/security.txt'), 'utf8');
  expect(security).toContain('Contact: mailto:privacy@matchgrinder.com');
});
