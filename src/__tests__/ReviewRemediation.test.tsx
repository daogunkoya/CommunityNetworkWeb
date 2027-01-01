import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError } from 'axios';
import { api } from '@/services/api';
import { accessTokenFrom, authService } from '@/services/auth';
import { canRegisterTournament, canCancelTournament, canDeleteTournament, organiserCanEdit, tournamentsService, type Tournament } from '@/services/tournaments';
import { isGameOrganiser } from '@/services/games';
import messagesService from '@/services/messages';
import { profileService } from '@/services/profile';
import { registrationService, registrationStartsSession } from '@/services/registration';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TopHeader } from '@/components/TopHeader';
import { Toaster } from '@/components/ui/toaster';
import { useAuth } from '@/hooks/useAuth';
import Contact from '@/pages/Contact';
import { toast } from 'sonner';

vi.mock('@/hooks/useAuth');
vi.mock('@/services/notifications', () => ({
  notificationsService: {
    list: vi.fn().mockResolvedValue({ notifications: [], unread_count: 0 }),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const tournament: Tournament = {
  id: 1, name: 'Test', description: '', sport: { id: 1, name: 'Tennis', color: '' },
  organiser: { id: 1, name: 'QA' }, starts_at: '2099-02-01 12:00:00', ends_at: '2099-02-02 12:00:00',
  registration_deadline: '2099-01-31 12:00:00', location: 'London', address: '', max_participants: 10,
  current_participants: 0, entry_fee: '0', prize_pool: '0', prize_description: '', skill_level: 1,
  skill_level_label: 'Beginner', rules: '', format: '', status: 'open', registration_enabled: true,
  is_full: false, user_participation: { is_registered: false, can_register: true },
};

beforeEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it('HTTP errors do not resolve as successful requests', () => {
  for (const status of [400, 401, 403, 404, 422, 500]) expect(api.defaults.validateStatus?.(status)).toBe(false);
  expect(api.defaults.validateStatus?.(201)).toBe(true);
});

it('expired protected requests clear all identities and notify the auth context', async () => {
  for (const key of ['auth_token', 'user', 'auth_user']) localStorage.setItem(key, 'old');
  const listener = vi.fn(); window.addEventListener('auth:unauthorized', listener);
  const original = api.defaults.adapter;
  api.defaults.adapter = async config => { throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {status: 401, statusText: '', headers: {}, config, data: {}}); };
  try { await expect(api.get('/profile')).rejects.toThrow(); expect(listener).toHaveBeenCalledOnce(); expect(localStorage.length).toBe(0); }
  finally { api.defaults.adapter = original; window.removeEventListener('auth:unauthorized', listener); }
});

it('session persistence and clearing use a consistent user key', () => {
  const user = { id: 1, first_name: 'QA', last_name: 'User', email: 'qa@example.com' };
  authService.setStoredUser(user); expect(authService.getStoredUser()).toEqual(user);
  localStorage.setItem('auth_user', 'old'); authService.clearStoredAuth(); expect(localStorage.length).toBe(0);
});

it('keeps the Google access token shape used by sign-in', () => {
  expect(accessTokenFrom('google-session-token')).toBe('google-session-token');
  expect(accessTokenFrom({ accessToken: 'object-session-token' })).toBe('object-session-token');
  expect(() => accessTokenFrom({})).toThrow(/access token/);
});

it('preserves the Google authentication request contract', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  await authService.socialAuth({ provider: 'google', token: 'test-id-token', userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' } });
  expect(post).toHaveBeenCalledWith('/auth', { auth_type: 2, credentials: { access_token: 'test-id-token', provider_id: 'google-id', profile: { email: 'qa@example.com', first_name: 'QA', last_name: 'User' } } });
});

it.each(['draft', 'completed', 'cancelled', 'rejected', 'pending_approval'])('blocks registration for %s tournaments', status => {
  expect(canRegisterTournament({ ...tournament, status })).toBe(false);
});

it('blocks expired, full and existing registrations but allows open future tournaments', () => {
  expect(canRegisterTournament(tournament)).toBe(true);
  expect(canRegisterTournament({ ...tournament, registration_deadline: '2000-01-01' })).toBe(false);
  expect(canRegisterTournament({ ...tournament, is_full: true })).toBe(false);
  expect(canRegisterTournament({ ...tournament, user_participation: { is_registered: true, can_register: false } })).toBe(false);
});

it('withdrawal uses the backend unregister route', async () => {
  const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: { success: true } });
  await tournamentsService.unregisterFromTournament(7);
  expect(remove).toHaveBeenCalledWith('/tournaments/7/unregister');
});

it('navigation has a labelled account menu and no fabricated notification badge', () => {
  vi.mocked(useAuth).mockReturnValue({ user: { id: 1, first_name: 'QA', last_name: 'User', email: 'qa@example.com' }, loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn() });
  render(<MemoryRouter><TopHeader /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Account menu' })).toBeInTheDocument();
  expect(screen.queryByText('2')).not.toBeInTheDocument();
});

it('contact does not report success when the server rejects delivery', async () => {
  vi.spyOn(api, 'post').mockRejectedValue(new Error('Unavailable'));
  render(<MemoryRouter><Contact /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'QA' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'qa@example.com' } });
  fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Test' } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Test message' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Send Message' }).closest('form')!);
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(toast.success).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Message')).toHaveValue('Test message');
});

it('a profile save reported as unauthenticated does not end a session the token can still read', async () => {
  localStorage.setItem('auth_token', 'still-valid');
  const listener = vi.fn();
  window.addEventListener('auth:unauthorized', listener);
  const original = api.defaults.adapter;
  api.defaults.adapter = async config => {
    if ((config.method || 'get').toLowerCase() === 'get' && config.url === '/profile') {
      return { data: { success: true, data: { id: 1, location: 'York' } }, status: 200, statusText: 'OK', headers: {}, config };
    }
    throw new AxiosError('Unauthenticated.', 'ERR_BAD_REQUEST', config, undefined, { status: 401, statusText: 'Unauthorized', headers: {}, config, data: { message: 'Unauthenticated.' } });
  };
  try {
    await expect(api.post('/profile', { location: 'York' })).rejects.toThrow();
    expect(listener).not.toHaveBeenCalled();
    expect(localStorage.getItem('auth_token')).toBe('still-valid');
  } finally {
    api.defaults.adapter = original;
    window.removeEventListener('auth:unauthorized', listener);
  }
});

it('normal logout revokes only the current session', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  localStorage.setItem('auth_token', 'current');
  await authService.logout('current');
  expect(post).toHaveBeenCalledWith('/logout', { scope: 'current' });
  expect(localStorage.getItem('auth_token')).toBeNull();
});

it('signing out other devices keeps the current session', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  localStorage.setItem('auth_token', 'current');
  await authService.logout('others');
  expect(post).toHaveBeenCalledWith('/logout/others', { scope: 'others' });
  expect(localStorage.getItem('auth_token')).toBe('current');
});

it('signing out of all devices revokes every session', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  localStorage.setItem('auth_token', 'current');
  await authService.logout('all');
  expect(post).toHaveBeenCalledWith('/logout/all', { scope: 'all' });
  expect(localStorage.getItem('auth_token')).toBeNull();
});

it('a network or server error keeps the current token', async () => {
  vi.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline'));
  localStorage.setItem('auth_token', 'current');
  await expect(authService.logout('current')).rejects.toThrow(/still signed in/);
  expect(localStorage.getItem('auth_token')).toBe('current');
  vi.spyOn(api, 'post').mockRejectedValueOnce(new AxiosError('down', 'ERR', undefined, undefined, { status: 500, statusText: '', headers: {}, config: {} as never, data: {} }));
  await expect(authService.logout('current')).rejects.toThrow(/still signed in/);
  expect(localStorage.getItem('auth_token')).toBe('current');
});

it('a 401 logout clears the local session because the token is already invalid', async () => {
  vi.spyOn(api, 'post').mockRejectedValue(new AxiosError('Unauthorized', 'ERR', undefined, undefined, { status: 401, statusText: '', headers: {}, config: {} as never, data: {} }));
  localStorage.setItem('auth_token', 'dead');
  localStorage.setItem('user', '{}');
  await authService.logout('current');
  expect(localStorage.getItem('auth_token')).toBeNull();
  expect(localStorage.getItem('user')).toBeNull();
});

it('logout with no stored token clears the local session and does not call the server', async () => {
  const post = vi.spyOn(api, 'post');
  localStorage.setItem('user', '{}');
  await authService.logout('current');
  expect(post).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
});

it('sign out on this device anyway clears the local session', () => {
  localStorage.setItem('auth_token', 'current');
  localStorage.setItem('user', '{}');
  authService.signOutOnThisDevice();
  expect(localStorage.getItem('auth_token')).toBeNull();
  expect(localStorage.getItem('user')).toBeNull();
});

it('offers a local sign-out action when the server cannot revoke the session', async () => {
  const signOutLocally = vi.fn();
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 1, first_name: 'QA', last_name: 'User', email: 'qa@example.com' },
    loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn().mockResolvedValue({ error: new Error('offline') }),
    signOutLocally, signOutOthers: vi.fn(),
  });
  render(<MemoryRouter><TopHeader /><Toaster /></MemoryRouter>);
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Account menu' }));
  fireEvent.click(await screen.findByText('Logout'));
  const fallback = await screen.findByRole('button', { name: 'Sign out on this device anyway' });
  fireEvent.click(fallback);
  expect(signOutLocally).toHaveBeenCalledOnce();
});
it('a failed request to end other sessions leaves this session in place', async () => {
  vi.spyOn(api, 'post').mockRejectedValue(new Error('missing'));
  localStorage.setItem('auth_token', 'current');
  await expect(authService.logout('others')).rejects.toThrow(/not ended/);
  expect(localStorage.getItem('auth_token')).toBe('current');
});

it('compares a game organiser with the signed-in user', () => {
  expect(isGameOrganiser({ organiser: { id: 4 } }, 4)).toBe(true);
  expect(isGameOrganiser({ organiser: { id: '4' } }, 4)).toBe(true);
  expect(isGameOrganiser({ organiser: { id: 1 } }, 4)).toBe(false);
});

it('offers tournament delete only with no other players and cancel once it is shared', () => {
  expect(canDeleteTournament({ ...tournament, status: 'draft' }, 1)).toBe(true);
  expect(canCancelTournament({ ...tournament, status: 'draft' }, 1)).toBe(false);
  const shared = { ...tournament, status: 'open', current_participants: 3 };
  expect(canDeleteTournament(shared, 1)).toBe(false);
  expect(canCancelTournament(shared, 1)).toBe(true);
  expect(canDeleteTournament({ ...tournament, status: 'draft', current_participants: 2 }, 1)).toBe(false);
  expect(canDeleteTournament({ ...tournament, status: 'open', participants: [{ id: 1, name: 'QA', is_waiting: false }] }, 1)).toBe(true);
  expect(canDeleteTournament({ ...tournament, status: 'draft', participants: [], current_participants: 3 }, 1)).toBe(false);
  expect(canDeleteTournament({ ...tournament, status: 'open', participants: [{ id: 1, name: 'QA', is_waiting: false }], current_participants: 1, other_participants_count: 0 }, 1)).toBe(true);
  expect(canDeleteTournament({ ...tournament, status: 'open', other_participants_count: 2, participants: [] }, 1)).toBe(false);
  expect(organiserCanEdit({ ...tournament, status: 'open', user_participation: { is_registered: false, can_register: false, can_edit: true } }, 9)).toBe(true);
  expect(organiserCanEdit({ ...tournament, status: 'cancelled' }, 1)).toBe(false);
  expect(canDeleteTournament({ ...tournament, status: 'draft', organiser: { id: '1' as unknown as number, name: 'QA' } }, 1)).toBe(true);
});

it('cancel sends the optional reason and does not delete the record', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true, message: 'Tournament cancelled' } });
  await tournamentsService.cancelTournament(21, 'Weather');
  expect(post).toHaveBeenCalledWith('/tournaments/21/cancel', { reason: 'Weather' });
});

it('does not treat a later profile read as a successful save', async () => {
  const original = api.defaults.adapter;
  api.defaults.adapter = async config => {
    if ((config.method || 'get').toLowerCase() === 'get') {
      return { data: { data: { email: 'a@b.c', location: 'Old', phone: '1', first_name: 'Old' } }, status: 200, statusText: 'OK', headers: {}, config };
    }
    throw new AxiosError('Unauthenticated.', 'ERR_BAD_REQUEST', config, undefined, { status: 401, statusText: 'Unauthorized', headers: {}, config, data: { message: 'Unauthenticated.' } });
  };
  try {
    await expect(profileService.updateProfile({ email: 'a@b.c', location: 'Old', phone: '1', first_name: 'New' })).rejects.toThrow();
  } finally {
    api.defaults.adapter = original;
  }
});
it('does not start a session when email registration has no token', async () => {
  expect(registrationStartsSession({ token: null, requires_verification: true })).toBe(false);
  expect(registrationStartsSession({ token: 'session', requires_verification: false })).toBe(true);
  vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true, message: 'Check your email', data: { user: { id: 9 }, token: null, requires_verification: true } }, status: 201 });
  const result = await registrationService.register({
    first_name: 'QA', last_name: 'User', email: 'qa@example.com', password: 'secret-pass', password_confirmation: 'secret-pass',
    date_of_birth: '1990-01-01', gender: 'prefer-not-to-say', location: 'London', radius: 10,
    selectedSports: [1], skillLevels: { '1': 'beginner' }, mainGoal: 'fun', authProvider: 'email',
  });
  expect(result.requires_verification).toBe(true);
  expect(result.token).toBeNull();
  expect(registrationStartsSession(result)).toBe(false);
});

it('does not invent a sent message or sample conversations when messaging fails', async () => {
  vi.spyOn(api, 'post').mockRejectedValue({ response: { status: 500, data: { message: 'down' } } });
  await expect(messagesService.sendMessage(9, 'hello')).rejects.toThrow(/down/);
  vi.spyOn(api, 'get').mockRejectedValue(new Error('down'));
  await expect(messagesService.getConversations()).rejects.toThrow(/down/);
});

it('fails the bundle check when a test login is present', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-'));
  writeFileSync(join(dir, 'app.js'), 'button "Login with Test Account"');
  expect(() => execFileSync(process.execPath, ['scripts/check-bundle-credentials.mjs', dir], { encoding: 'utf8' })).toThrow();
  const minified = mkdtempSync(join(tmpdir(), 'bundle-min-'));
  writeFileSync(join(minified, 'app.js'), 'signIn("john"+"@"+"example.com","pw")');
  expect(() => execFileSync(process.execPath, ['scripts/check-bundle-credentials.mjs', minified], { encoding: 'utf8' })).toThrow();
  const clean = mkdtempSync(join(tmpdir(), 'bundle-ok-'));
  writeFileSync(join(clean, 'app.js'), 'Forgot your password?');
  expect(execFileSync(process.execPath, ['scripts/check-bundle-credentials.mjs', clean], { encoding: 'utf8' })).toContain('passed');
});
