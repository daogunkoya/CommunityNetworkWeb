import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { SigninFlow } from '@/components/auth/SigninFlow';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import AdminReports from '@/pages/AdminReports';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { registerUrl, safeReturnPath, signInReason, signInUrl } from '@/lib/returnTo';
import { reporterDisplayName, reportsFromResponse } from '@/lib/reports';
import { LINDY_EMBED_SRC, resetLindyScheduleForTests, scheduleLindyWidget } from '@/lib/lindy';
import { authService } from '@/services/auth';

vi.mock('@/hooks/useAuth');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const root = resolve(__dirname, '../..');

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  resetLindyScheduleForTests();
  document.querySelectorAll(`script[src="${LINDY_EMBED_SRC}"]`).forEach(node => node.remove());
});

it('rejects open redirects and keeps in-app return paths', () => {
  expect(safeReturnPath('/games')).toBe('/games');
  expect(safeReturnPath('/tournament/12')).toBe('/tournament/12');
  expect(safeReturnPath('/messages')).toBe('/messages');
  expect(safeReturnPath('https://evil.example/phish')).toBe('/dashboard');
  expect(safeReturnPath('//evil.example')).toBe('/dashboard');
  expect(safeReturnPath('/\\evil')).toBe('/dashboard');
  expect(safeReturnPath('/signin')).toBe('/dashboard');
  expect(safeReturnPath('/not-a-real-route')).toBe('/dashboard');
  expect(signInUrl('/games')).toBe('/signin?next=%2Fgames');
  expect(registerUrl('/games')).toBe('/register?next=%2Fgames');
  expect(registerUrl('https://evil.example/phish')).toBe('/register');
  expect(signInReason('/games')).toMatch(/games/i);
});

it('sends logged-out visitors to sign-in with the original games path', () => {
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(
    <MemoryRouter initialEntries={['/games']}>
      <Routes>
        <Route path="/games" element={<ProtectedRoute><div>Games</div></ProtectedRoute>} />
        <Route path="/signin" element={<div>Sign in page</div>} />
      </Routes>
    </MemoryRouter>
  );
  expect(screen.getByText('Sign in page')).toBeInTheDocument();
});

it('explains why sign-in is required and keeps Google sign-in on the page', () => {
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(
    <MemoryRouter initialEntries={['/signin?next=%2Fgames']}>
      <SigninFlow />
    </MemoryRouter>
  );
  expect(screen.getByRole('status')).toHaveTextContent('Sign in to view games and join a match.');
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
});

it('returns a signed-in visitor to the requested page', async () => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 1, first_name: 'QA', last_name: 'User', email: 'qa@example.com' },
    loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(
    <MemoryRouter initialEntries={['/signin?next=%2Ftournament']}>
      <Routes>
        <Route path="/signin" element={<SigninFlow />} />
        <Route path="/tournament" element={<div>Tournament list</div>} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByText('Tournament list')).toBeInTheDocument();
});

it('keeps the Google authentication request contract', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  await authService.socialAuth({ provider: 'google', token: 'test-id-token', userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' } });
  expect(post).toHaveBeenCalledWith('/auth', { auth_type: 2, credentials: { access_token: 'test-id-token', provider_id: 'google-id', profile: { email: 'qa@example.com', first_name: 'QA', last_name: 'User' } } });
});

it('renders the Google sign-in button used by the live login page', () => {
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(<MemoryRouter><GoogleAuthButton /></MemoryRouter>);
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeEnabled();
});

it('parses paginated admin reports and reporter names without a name column', () => {
  const payload = {
    success: true,
    data: {
      data: [{ id: 9, reporter: { id: 2, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' } }],
      current_page: 1,
      last_page: 1,
      total: 1,
    },
  };
  expect(reportsFromResponse(payload)).toHaveLength(1);
  expect(reporterDisplayName({ id: 2, first_name: 'Ada', last_name: 'Lovelace' })).toBe('Ada Lovelace');
});

it('leaves the loading state when the reports API fails', async () => {
  vi.spyOn(api, 'get').mockRejectedValue({ response: { data: { message: 'Failed to fetch reports' } } });
  render(<MemoryRouter><AdminReports /></MemoryRouter>);
  expect(screen.getAllByText('Loading reports...').length).toBeGreaterThan(0);
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to fetch reports');
  expect(screen.queryByText('Loading reports...')).not.toBeInTheDocument();
});

it('renders reports from a Laravel paginator payload', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        data: [{
          id: 3, reporter_id: 2, reportable_id: 8, reportable_type: 'App\\Models\\Discussion',
          reason: 'spam', notes: null, status: 'pending', created_at: '2026-12-20T10:00:00Z',
          reporter: { id: 2, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
          reportable: { id: 8, title: 'Weekend hit' },
        }],
        current_page: 1, last_page: 1, total: 1,
      },
    },
  });
  render(<MemoryRouter><AdminReports /></MemoryRouter>);
  expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  expect(screen.getByText('Weekend hit')).toBeInTheDocument();
  expect(screen.queryByText('Loading reports...')).not.toBeInTheDocument();
});

it('does not load the Lindy widget until the first interaction', async () => {
  vi.useFakeTimers();
  scheduleLindyWidget();
  expect(document.querySelector(`script[src="${LINDY_EMBED_SRC}"]`)).toBeNull();
  vi.advanceTimersByTime(10000);
  expect(document.querySelector(`script[src="${LINDY_EMBED_SRC}"]`)).toBeNull();
  window.dispatchEvent(new Event('pointerdown'));
  expect(document.querySelector(`script[src="${LINDY_EMBED_SRC}"]`)).not.toBeNull();
  vi.useRealTimers();
});

it('prepares nginx redirects, compression, security headers, and preserved API behaviour', () => {
  const conf = readFileSync(resolve(root, 'deploy/nginx/matchgrinder.conf'), 'utf8');
  const headers = readFileSync(resolve(root, 'deploy/nginx/matchgrinder-security-headers.conf'), 'utf8');
  expect(conf).toContain('server_name www.matchgrinder.com');
  expect(conf).toContain('return 301 https://matchgrinder.com$request_uri');
  expect(conf).toContain('gzip_types');
  expect(conf).toContain('application/javascript');
  expect(conf).toContain('text/css');
  expect(conf).toContain('location = /api');
  expect(conf).toContain('return 301 /api/');
  expect(conf).toContain('location /api/');
  expect(conf).toContain('try_files $uri @spa_404');
  expect(conf).toContain('return 404');
  expect(headers).toContain('Strict-Transport-Security "max-age=300"');
  expect(headers).toContain('Content-Security-Policy');
  expect(headers).toContain('https://accounts.google.com');
  expect(headers).toContain('https://api.lindy.ai');
  expect(headers).toContain('X-Frame-Options "DENY"');
  expect(headers).toContain('X-Content-Type-Options "nosniff"');
  expect(headers).toContain('Referrer-Policy');
  expect(headers).toContain('Permissions-Policy');
});
