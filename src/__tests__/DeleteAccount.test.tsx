import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import DeleteAccount from '@/pages/DeleteAccount';
import { useAuth } from '@/hooks/useAuth';
import { profileService } from '@/services/profile';
import { safeReturnPath, signInUrl } from '@/lib/returnTo';
import LandingPage from '@/pages/LandingPage';
import PrivacyPolicy from '@/pages/PrivacyPolicy';

vi.mock('@/hooks/useAuth');
vi.mock('@/services/profile');

const root = resolve(__dirname, '../..');
const mockUseAuth = vi.mocked(useAuth);
const mockProfile = vi.mocked(profileService);

beforeEach(() => {
  vi.restoreAllMocks();
  mockUseAuth.mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
});

it('lets a logged-out visitor open the public deletion page', () => {
  render(<MemoryRouter><DeleteAccount /></MemoryRouter>);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Delete your MatchGrinder account');
  expect(screen.getByText(/You do not need to reinstall the app/i)).toBeInTheDocument();
  expect(screen.getByText(/After you are signed in, this page shows a delete button/i)).toBeInTheDocument();
  expect(screen.getByText(/does not delete an account just because someone typed an email address/i)).toBeInTheDocument();
  expect(screen.getByText(/cancelled and the record is kept/i)).toBeInTheDocument();
  expect(screen.getByText(/nobody else joined/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in to delete your account' })).toHaveAttribute('href', '/signin?next=%2Fdelete-account');
  expect(screen.getByRole('link', { name: 'Request deletion through Contact' })).toHaveAttribute('href', '/contact');
  expect(screen.queryByRole('button', { name: 'Delete my MatchGrinder account' })).not.toBeInTheDocument();
});

it('lets a signed-in visitor delete their own account through the existing API', async () => {
  const setUser = vi.fn();
  mockUseAuth.mockReturnValue({
    user: { id: 9, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
    loading: false, isLoggedIn: true, setUser, signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  mockProfile.deleteAccount.mockResolvedValue({ success: true, message: 'Account deleted successfully' });
  vi.spyOn(window, 'confirm').mockReturnValue(true);

  render(<MemoryRouter><DeleteAccount /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete my MatchGrinder account' }));
  await waitFor(() => expect(mockProfile.deleteAccount).toHaveBeenCalledOnce());
  expect(setUser).toHaveBeenCalledWith(null);
  expect(await screen.findByText(/every signed-in session was ended/i)).toBeInTheDocument();
});

it('does not delete the account when the confirm dialog is cancelled', async () => {
  mockUseAuth.mockReturnValue({
    user: { id: 9, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
    loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  vi.spyOn(window, 'confirm').mockReturnValue(false);

  render(<MemoryRouter><DeleteAccount /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete my MatchGrinder account' }));
  expect(mockProfile.deleteAccount).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Delete my MatchGrinder account' })).toBeInTheDocument();
});

it('shows an error and keeps the account when deletion fails', async () => {
  mockUseAuth.mockReturnValue({
    user: { id: 9, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' },
    loading: false, isLoggedIn: true, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  mockProfile.deleteAccount.mockRejectedValue(new Error('Failed to delete account'));
  vi.spyOn(window, 'confirm').mockReturnValue(true);

  render(<MemoryRouter><DeleteAccount /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete my MatchGrinder account' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to delete account');
  expect(screen.queryByText(/every signed-in session was ended/i)).not.toBeInTheDocument();
});

it('returns a signed-in visitor to the deletion page after sign-in', () => {
  expect(safeReturnPath('/delete-account')).toBe('/delete-account');
  expect(signInUrl('/delete-account')).toBe('/signin?next=%2Fdelete-account');
});

it('links the deletion page from the landing footer, privacy policy, sitemap, and nginx allowlist', () => {
  mockUseAuth.mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(<MemoryRouter><LandingPage /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Delete account' })).toHaveAttribute('href', '/delete-account');

  render(<MemoryRouter><PrivacyPolicy /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'https://matchgrinder.com/delete-account' })).toHaveAttribute('href', '/delete-account');

  const sitemap = readFileSync(resolve(root, 'public/sitemap.xml'), 'utf8');
  const nginx = readFileSync(resolve(root, 'deploy/nginx/matchgrinder.conf'), 'utf8');
  expect(sitemap).toContain('https://matchgrinder.com/delete-account');
  expect(nginx).toContain('delete-account');
});
