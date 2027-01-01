import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import Games from '@/pages/Games';
import { CreateGameEventModal } from '@/components/CreateGameEventModal';
import { TopHeader } from '@/components/TopHeader';
import { useAuth } from '@/hooks/useAuth';
import { useGames } from '@/hooks/useGames';
import { gameService, type GameEvent } from '@/services/games';
import discussionsService from '@/services/discussions';
import { notificationsService } from '@/services/notifications';
import { api } from '@/services/api';
import { authService } from '@/services/auth';
import { isAtLeastMinimumAge } from '@/lib/age';
import { buildGameEventWritePayload, venueFieldsFromEvent } from '@/lib/gameVenue';
import { mapNotificationUrl, notificationHref } from '@/lib/notificationLinks';
import { SigninFlow } from '@/components/auth/SigninFlow';

vi.mock('@/hooks/useAuth');
vi.mock('@/hooks/useGames');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/discussions', () => ({
  default: {
    getAvailableGameTypes: vi.fn(),
  },
}));
vi.mock('@/services/notifications', () => ({
  notificationsService: {
    list: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));

const mockUseAuth = vi.mocked(useAuth);
const mockUseGames = vi.mocked(useGames);

const organiser = { id: 1, name: 'Alex Host', avatar: undefined };
const joinedGame: GameEvent = {
  id: 22,
  title: 'Joined Tennis',
  sport: 'Tennis',
  location: 'York Courts',
  address: '1 Court Lane',
  city: 'York',
  state: 'North Yorkshire',
  postal_code: 'YO1 1AA',
  country: 'UK',
  latitude: 53.96,
  longitude: -1.08,
  starts_at: '2027-01-10T18:00:00Z',
  starts_at_relative: 'Tomorrow',
  skill_level: 2,
  skill_level_label: 'Intermediate',
  venue_booked: false,
  current_participants: 2,
  max_participants: 4,
  waiting_list_enabled: false,
  is_full: false,
  organiser: { id: 9, name: 'Other Host' },
  participants: [{ id: 1, name: 'Alex Host', is_waiting: false }],
  user_participation: { is_participating: true, is_waiting: false, can_join: false },
  created_at: '2026-12-01',
  updated_at: '2026-12-01',
};

const gamesHook = {
  events: [joinedGame],
  pagination: { current_page: 1, last_page: 1, per_page: 12, total: 1 },
  sportStats: [{ name: 'Tennis', count: 1, color: 'bg-green-500' }],
  isLoading: false,
  joinEvent: vi.fn(),
  leaveEvent: vi.fn(),
  deleteEvent: vi.fn(),
  isJoining: false,
  isLeaving: false,
  isDeleting: false,
  isLoadingEvents: false,
  isLoadingSportStats: false,
  eventsError: null,
  sportStatsError: null,
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  isCreating: false,
  isUpdating: false,
  refetchEvents: vi.fn(),
};

function renderGames() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Games />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function LocationProbe() {
  const location = useLocation();
  return <div>path:{location.pathname}</div>;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({
    user: { id: 1, email: 'alex@example.com', first_name: 'Alex', last_name: 'Host' },
    isLoggedIn: true,
    loading: false,
    setUser: vi.fn(),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutLocally: vi.fn(),
    signOutOthers: vi.fn(),
  });
  mockUseGames.mockReturnValue(gamesHook as any);
  vi.spyOn(gameService, 'getAvailableGameTypes').mockResolvedValue({
    success: true,
    data: [{ id: 3, name: 'Tennis', color: '', icon_path: '' }],
    message: '',
  });
  vi.mocked(discussionsService.getAvailableGameTypes).mockResolvedValue({
    success: true,
    data: [{ id: 3, name: 'Tennis', color: '', icon_path: '' }],
    message: '',
  });
  vi.mocked(notificationsService.list).mockResolvedValue({ notifications: [], unread_count: 0 });
  vi.mocked(notificationsService.markAsRead).mockResolvedValue(undefined);
  vi.mocked(notificationsService.markAllAsRead).mockResolvedValue(undefined);
});

it('hides Expert from the games skill filter and keeps levels 1-3', async () => {
  renderGames();
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Skill level' }), { key: 'ArrowDown' });
  expect(await screen.findByRole('option', { name: 'Beginner' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Intermediate' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Advanced' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Expert' })).not.toBeInTheDocument();
});

it('asks the API for my_games_only and still shows a joined game the user does not organise', async () => {
  renderGames();
  const toggle = screen.getByRole('button', { name: 'My Games Only' });
  expect(toggle).toHaveAttribute('title', 'Shows games you organise or have joined');
  fireEvent.click(toggle);

  expect(mockUseGames).toHaveBeenCalledWith(
    expect.objectContaining({ my_games_only: true }),
    expect.any(Boolean),
  );
  expect(await screen.findByText('Joined Tennis')).toBeInTheDocument();
  expect(screen.getByText('York Courts')).toBeInTheDocument();
});

it('prefills venue fields on edit and sends them together on save', async () => {
  const update = vi.spyOn(gameService, 'updateEvent').mockResolvedValue(joinedGame);
  render(
    <MemoryRouter>
      <CreateGameEventModal
        open
        event={{ ...joinedGame, game_type_id: 3, organiser }}
        onOpenChange={vi.fn()}
        onGameCreated={vi.fn()}
      />
    </MemoryRouter>,
  );

  expect(await screen.findByDisplayValue('York Courts')).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Expert' })).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Game title'), { target: { value: 'Updated Tennis' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(update).toHaveBeenCalled());
  expect(update).toHaveBeenCalledWith(22, expect.objectContaining({
    title: 'Updated Tennis',
    location: 'York Courts',
    address: '1 Court Lane',
    city: 'York',
    latitude: 53.96,
    longitude: -1.08,
    state: 'North Yorkshire',
    postal_code: 'YO1 1AA',
    country: 'UK',
    skill_level: 2,
  }));
});

it('builds a write payload that keeps venue fields together and caps skill at 3', () => {
  const payload = buildGameEventWritePayload({
    game_type_id: 3,
    skill_level: 4,
    location: 'New Leisure Centre',
    address: '99 New Road',
    city: 'Manchester',
    latitude: 53.4808,
    longitude: -2.2426,
    state: 'Greater Manchester',
    postal_code: 'M1 1AA',
    country: 'UK',
    starts_at: '2027-01-12T18:00',
  });
  expect(payload).toEqual(expect.objectContaining({
    skill_level: 3,
    location: 'New Leisure Centre',
    address: '99 New Road',
    city: 'Manchester',
    latitude: 53.4808,
    longitude: -2.2426,
    state: 'Greater Manchester',
    postal_code: 'M1 1AA',
    country: 'UK',
  }));
  expect(venueFieldsFromEvent(joinedGame).city).toBe('York');
});

it('maps API notification URLs onto the web routes and prefers structured ids', () => {
  expect(mapNotificationUrl('/discussions/44')).toBe('/discussion/44');
  expect(mapNotificationUrl('/games/12')).toBe('/games/12');
  expect(mapNotificationUrl('/tournament/8')).toBe('/tournament/8');
  expect(notificationHref({ url: '/discussions/44', discussion_id: 44, target_type: 'discussion', target_id: 44 })).toBe('/discussion/44');
  expect(notificationHref({ url: '/games/12', game_id: 12, target_type: 'game', target_id: 12 })).toBe('/games/12');
  expect(notificationHref({ url: null, tournament_id: 8, type: 'tournament_updated' })).toBe('/tournament/8');
  expect(notificationHref({ data: { url: '/discussions/19', discussion_id: 19 } })).toBe('/discussion/19');
});

it('opens mapped notification links from the header list', async () => {
  vi.mocked(notificationsService.list).mockResolvedValue({
    unread_count: 2,
    notifications: [
      {
        id: 'n-disc',
        title: 'New Reply',
        body: 'Sam commented on Rules',
        href: '/discussion/44',
        read_at: null,
        url: '/discussions/44',
        discussion_id: 44,
      },
      {
        id: 'n-tour',
        title: 'Tournament updated',
        body: 'Winter Open changed',
        href: '/tournament/8',
        read_at: null,
        url: null,
        tournament_id: 8,
      },
    ],
  });

  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <TopHeader />
      <Routes>
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );

  fireEvent.pointerDown(screen.getByRole('button', { name: 'Notifications' }), { button: 0, ctrlKey: false });
  expect(await screen.findByText('New Reply')).toBeInTheDocument();
  fireEvent.click(screen.getByText('New Reply'));
  expect(await screen.findByText('path:/discussion/44')).toBeInTheDocument();
  expect(notificationsService.markAsRead).toHaveBeenCalledWith('n-disc');
});

it('keeps Google sign-in, auth_type 2, the new-account date of birth step, and the 13+ minimum age', async () => {
  mockUseAuth.mockReturnValue({
    user: null, loading: false, isLoggedIn: false, setUser: vi.fn(), signUp: vi.fn(), signIn: vi.fn(),
    signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
  });
  render(
    <MemoryRouter initialEntries={['/signin']}>
      <SigninFlow />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeEnabled();
  expect(document.getElementById('google-signin-button')).not.toBeNull();

  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  await authService.socialAuth({
    provider: 'google',
    token: 'test-id-token',
    userData: { id: 'google-id', email: 'qa@example.com', name: 'QA User' },
  });
  expect(post).toHaveBeenCalledWith('/auth', {
    auth_type: 2,
    credentials: {
      access_token: 'test-id-token',
      provider_id: 'google-id',
      profile: { email: 'qa@example.com', first_name: 'QA', last_name: 'User' },
    },
  });
  expect(isAtLeastMinimumAge('2014-01-01', new Date('2026-12-31'))).toBe(false);
  expect(isAtLeastMinimumAge('2013-12-31', new Date('2026-12-31'))).toBe(true);
});
