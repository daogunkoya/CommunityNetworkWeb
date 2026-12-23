import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { authService } from '@/services/auth';
import { SocialAuthError } from '@/types/auth';
import { canonicalUrlForPath } from '@/lib/canonical';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

vi.mock('@/hooks/useAuth');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const root = resolve(__dirname, '../..');

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
});

it('keeps the existing Google sign-in request without a date of birth', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  await authService.socialAuth({ provider: 'google', token: 'test-id-token', userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' } });
  expect(post).toHaveBeenCalledWith('/auth', { auth_type: 2, credentials: { access_token: 'test-id-token', provider_id: 'google-id', profile: { email: 'qa@example.com', first_name: 'QA', last_name: 'User' } } });
});

it('retries Google account creation with a date of birth', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  await authService.socialAuth({
    provider: 'google',
    token: 'test-id-token',
    userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' },
    dateOfBirth: '1990-01-01',
  });
  expect(post).toHaveBeenCalledWith('/auth', {
    auth_type: 2,
    credentials: {
      access_token: 'test-id-token',
      provider_id: 'google-id',
      profile: { email: 'qa@example.com', first_name: 'QA', last_name: 'User' },
      date_of_birth: '1990-01-01',
    },
  });
});

it('surfaces the API date-of-birth requirement for a new Google account', async () => {
  vi.spyOn(api, 'post').mockRejectedValue({
    response: { status: 422, data: { success: false, message: 'Date of birth is required to create an account.', requires_date_of_birth: true } },
  });
  await expect(authService.socialAuth({ provider: 'google', token: 'test-id-token', userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' } }))
    .rejects.toMatchObject({ requiresDateOfBirth: true, message: 'Date of birth is required to create an account.' });
  expect(new SocialAuthError('x', { requiresDateOfBirth: true }).requiresDateOfBirth).toBe(true);
});

it('lets a new Google sign-up leave the date-of-birth step', async () => {
  let callback: ((response: { credential: string }) => void) | undefined;
  (window as any).google = {
    accounts: {
      id: {
        initialize: (options: { callback: (response: { credential: string }) => void }) => {
          callback = options.callback;
        },
        prompt: vi.fn(),
      },
    },
  };
  vi.spyOn(authService, 'socialAuth').mockRejectedValue(new SocialAuthError('Date of birth is required to create an account.', { requiresDateOfBirth: true }));
  const credential = `aaa.${btoa(JSON.stringify({ email: 'new@example.com', given_name: 'New', family_name: 'User', sub: 'google-new' }))}.bbb`;
  render(<MemoryRouter><GoogleAuthButton /></MemoryRouter>);
  await waitFor(() => expect(callback).toBeTypeOf('function'));
  await act(async () => {
    await callback?.({ credential });
  });
  expect(await screen.findByLabelText('Date of birth')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
  expect(screen.queryByLabelText('Date of birth')).not.toBeInTheDocument();
});

it('still renders Continue with Google and keeps delete-account in nginx, sitemap, and canonicals', () => {
  render(<MemoryRouter><GoogleAuthButton /></MemoryRouter>);
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeEnabled();
  expect(document.getElementById('google-signin-button')).not.toBeNull();
  expect(canonicalUrlForPath('/delete-account')).toBe('https://matchgrinder.com/delete-account');
  expect(readFileSync(resolve(root, 'deploy/nginx/matchgrinder.conf'), 'utf8')).toContain('delete-account');
  expect(readFileSync(resolve(root, 'public/sitemap.xml'), 'utf8')).toContain('https://matchgrinder.com/delete-account');
});
