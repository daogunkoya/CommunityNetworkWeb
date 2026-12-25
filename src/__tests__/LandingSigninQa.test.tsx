import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { SigninFlow } from '@/components/auth/SigninFlow';
import { RegistrationFlow } from '@/components/auth/RegistrationFlow';
import { useAuth } from '@/hooks/useAuth';
import { registrationService } from '@/services/registration';
import { LINDY_EMBED_SRC, resetLindyScheduleForTests, scheduleLindyWidget } from '@/lib/lindy';
import { registerUrl, safeReturnPath } from '@/lib/returnTo';

vi.mock('@/hooks/useAuth');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/registration', () => ({
  registrationService: {
    register: vi.fn(),
    getSports: vi.fn(),
  },
}));

const root = resolve(__dirname, '../..');

it('does not modulepreload extra vendor chunks on the landing entry', () => {
  const vite = readFileSync(resolve(root, 'vite.config.ts'), 'utf8');
  expect(vite).toContain('react: ["react", "react-dom", "react-router-dom"]');
  expect(vite).not.toContain('query: ["@tanstack/react-query"]');
  expect(vite).not.toContain('icons: ["lucide-react"]');
  expect(vite).not.toContain('http: ["axios"]');
});

function Probe({ label }: { label: string }) {
  const location = useLocation();
  return <div>{label} {location.pathname}{location.search}</div>;
}

beforeEach(() => {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverMock as typeof ResizeObserver;
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  resetLindyScheduleForTests();
  document.querySelectorAll(`script[src="${LINDY_EMBED_SRC}"]`).forEach(node => node.remove());
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  vi.mocked(registrationService.getSports).mockResolvedValue([{ id: 3, name: 'Tennis' }] as never);
});

it('lazy-loads landing, sign-in, and registration instead of shipping them in the entry module', () => {
  const app = readFileSync(resolve(root, 'src/App.tsx'), 'utf8');
  expect(app).toContain('lazy(() => import("./pages/LandingPage"))');
  expect(app).toContain("lazy(() => import('./components/auth/SigninFlow')");
  expect(app).toContain("lazy(() => import('./components/auth/RegistrationFlow')");
  expect(app).not.toMatch(/import LandingPage from/);
  expect(app).not.toMatch(/import \{ SigninFlow \}/);
  expect(app).not.toMatch(/import \{ RegistrationFlow \}/);
});

it('keeps the Lindy widget unloaded through a long idle period and loads it after interaction', () => {
  vi.useFakeTimers();
  scheduleLindyWidget();
  vi.advanceTimersByTime(15000);
  expect(document.querySelector(`script[src="${LINDY_EMBED_SRC}"]`)).toBeNull();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
  expect(document.querySelector(`script[src="${LINDY_EMBED_SRC}"]`)).not.toBeNull();
  vi.useRealTimers();
});

it('carries a safe return path through the Sign up link', () => {
  render(
    <MemoryRouter initialEntries={['/signin?next=%2Fgames']}>
      <Routes>
        <Route path="/signin" element={<SigninFlow />} />
        <Route path="/register" element={<Probe label="Register" />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
  expect(screen.getByText('Register /register?next=%2Fgames')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Continue with Google/i })).not.toBeInTheDocument();
});

it('drops an open redirect from the Sign up link', () => {
  expect(registerUrl('https://evil.example/phish')).toBe('/register');
  expect(safeReturnPath('https://evil.example/phish')).toBe('/dashboard');
  render(
    <MemoryRouter initialEntries={['/signin?next=https%3A%2F%2Fevil.example%2Fphish']}>
      <Routes>
        <Route path="/signin" element={<SigninFlow />} />
        <Route path="/register" element={<Probe label="Register" />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
  expect(screen.getByText('Register /register')).toBeInTheDocument();
});

it('returns a newly registered email user to the page they originally asked for', async () => {
  const setUser = vi.fn();
  vi.mocked(useAuth).mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser, signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  vi.mocked(registrationService.register).mockResolvedValue({
    user: { id: 4, first_name: 'New', last_name: 'Player', email: 'new@example.com' },
    token: 'new-session-token',
    requires_verification: false,
    message: 'ok',
  });

  render(
    <MemoryRouter initialEntries={['/register?next=%2Ftournament']}>
      <Routes>
        <Route path="/register" element={<RegistrationFlow />} />
        <Route path="/tournament" element={<Probe label="Tournament" />} />
        <Route path="/dashboard" element={<Probe label="Dashboard" />} />
      </Routes>
    </MemoryRouter>,
  );

  fireEvent.click(screen.getByRole('button', { name: /Sign up with email/i }));
  fireEvent.change(screen.getByPlaceholderText('Enter your email address'), { target: { value: 'new@example.com' } });
  fireEvent.change(screen.getByPlaceholderText('Create a password (min 8 characters)'), { target: { value: 'password1' } });
  fireEvent.change(screen.getByPlaceholderText('Type the same password again'), { target: { value: 'password1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

  fireEvent.change(screen.getByPlaceholderText('Enter your full name'), { target: { value: 'New Player' } });
  fireEvent.change(screen.getByLabelText('Date of Birth *'), { target: { value: '2000-01-01' } });
  fireEvent.click(screen.getByLabelText('Prefer not to say'));
  fireEvent.click(screen.getByRole('button', { name: "Let's play" }));

  fireEvent.change(screen.getByPlaceholderText('Enter postcode or city'), { target: { value: 'York' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));

  expect(await screen.findByText('Tennis')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Tennis'));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));

  expect(await screen.findByText('What level do you consider yourself?')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Beginner' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));

  fireEvent.click(screen.getByText('To find someone to practice with'));
  fireEvent.click(screen.getByRole('button', { name: 'Complete Registration' }));

  expect(await screen.findByText('Tournament /tournament')).toBeInTheDocument();
  expect(screen.queryByText(/Dashboard/)).not.toBeInTheDocument();
  await waitFor(() => expect(registrationService.register).toHaveBeenCalled());
});

it('keeps Google sign-in on the registration welcome step', () => {
  render(
    <MemoryRouter initialEntries={['/register?next=%2Fgames']}>
      <RegistrationFlow />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeEnabled();
});
