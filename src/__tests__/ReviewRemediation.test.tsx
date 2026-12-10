import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError } from 'axios';
import { api } from '@/services/api';
import { authService } from '@/services/auth';
import { canRegisterTournament, tournamentsService, type Tournament } from '@/services/tournaments';
import { TopHeader } from '@/components/TopHeader';
import { useAuth } from '@/hooks/useAuth';
import Contact from '@/pages/Contact';
import { toast } from 'sonner';

vi.mock('@/hooks/useAuth');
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
  vi.mocked(useAuth).mockReturnValue({ user: { id: 1, first_name: 'QA', last_name: 'User', email: 'qa@example.com' }, loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(), signOut: vi.fn() });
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
