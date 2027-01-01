import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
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
import { mapNotificationUrl, notificationBody, notificationHref } from '@/lib/notificationLinks';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SigninFlow } from '@/components/auth/SigninFlow';
import Messages from '@/pages/Messages';
import messagesService from '@/services/messages';

vi.mock('@/hooks/useAuth');
vi.mock('@/hooks/useGames');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/discussions', () => ({
  default: {
    getAvailableGameTypes: vi.fn(),
  },
}));
vi.mock('@/services/messages', () => ({
  default: {
    getConversations: vi.fn(),
    getMessages: vi.fn(),
    sendMessage: vi.fn(),
    startTyping: vi.fn(),
    stopTyping: vi.fn(),
    getTypingUsers: vi.fn(),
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
  return <div>path:{location.pathname}{location.search}</div>;
}

afterEach(() => {
  vi.useRealTimers();
});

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
  vi.mocked(messagesService.getConversations).mockResolvedValue({
    data: [
      { id: 15, type: 'direct', name: 'Sam Chat', unread_count: 2 },
      { id: 16, type: 'direct', name: 'Alex Chat', unread_count: 0 },
    ],
  });
  vi.mocked(messagesService.getMessages).mockResolvedValue({ data: [] });
  vi.mocked(messagesService.getTypingUsers).mockResolvedValue({ data: [] } as never);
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

it('prefills venue fields on edit and omits them when only the title changes', async () => {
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
  const payload = update.mock.calls[0][1];
  expect(payload).toEqual(expect.objectContaining({
    title: 'Updated Tennis',
    skill_level: 2,
  }));
  for (const field of ['location', 'address', 'city', 'latitude', 'longitude', 'state', 'postal_code', 'country']) {
    expect(payload).not.toHaveProperty(field);
  }
});

it('sends no venue fields when an edit only changes notes', async () => {
  const update = vi.spyOn(gameService, 'updateEvent').mockResolvedValue(joinedGame);
  const loadedWithoutCoords = {
    ...joinedGame,
    game_type_id: 3,
    organiser,
    notes: 'Bring spare balls',
    address: undefined,
    city: undefined,
    state: undefined,
    postal_code: undefined,
    country: undefined,
    latitude: undefined,
    longitude: undefined,
  };
  render(
    <MemoryRouter>
      <CreateGameEventModal
        open
        event={loadedWithoutCoords}
        onOpenChange={vi.fn()}
        onGameCreated={vi.fn()}
      />
    </MemoryRouter>,
  );

  expect(await screen.findByDisplayValue('York Courts')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Court 2 if wet' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(update).toHaveBeenCalled());
  const payload = update.mock.calls[0][1];
  expect(payload).toEqual(expect.objectContaining({ notes: 'Court 2 if wet' }));
  for (const field of ['location', 'address', 'city', 'latitude', 'longitude', 'state', 'postal_code', 'country']) {
    expect(payload).not.toHaveProperty(field);
  }
});

it('sends changed venue fields together and never posts empty strings or null coordinates', () => {
  const original = {
    ...joinedGame,
    latitude: undefined,
    longitude: undefined,
    address: undefined,
    city: undefined,
    state: undefined,
    postal_code: undefined,
    country: undefined,
  };
  const unchanged = buildGameEventWritePayload({
    game_type_id: 3,
    skill_level: 2,
    location: 'York Courts',
    address: '',
    city: '',
    latitude: null,
    longitude: null,
    starts_at: '2027-01-10T18:00',
    notes: 'Court 2 if wet',
  }, original);
  expect(unchanged.notes).toBe('Court 2 if wet');
  for (const field of ['location', 'address', 'city', 'latitude', 'longitude', 'state', 'postal_code', 'country']) {
    expect(unchanged).not.toHaveProperty(field);
  }

  const changed = buildGameEventWritePayload({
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
  }, original);
  expect(changed).toEqual(expect.objectContaining({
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

  const partialChange = buildGameEventWritePayload({
    game_type_id: 3,
    skill_level: 2,
    location: 'Typed Court',
    address: '',
    city: '',
    latitude: null,
    longitude: null,
    starts_at: '2027-01-10T18:00',
  }, original);
  expect(partialChange.location).toBe('Typed Court');
  expect(partialChange.latitude).toBeNull();
  expect(partialChange.longitude).toBeNull();
  expect(partialChange.address).toBeNull();
  expect(partialChange.city).toBeNull();
  expect(partialChange.state).toBeNull();
  expect(partialChange.postal_code).toBeNull();
  expect(partialChange.country).toBeNull();
  expect(venueFieldsFromEvent(joinedGame).city).toBe('York');
});

it('clears stale venue details when a different location is typed without a suggestion', async () => {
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

  const locationInput = await screen.findByDisplayValue('York Courts');
  fireEvent.change(locationInput, { target: { value: 'Hyde Park' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(update).toHaveBeenCalled());
  expect(update.mock.calls[0][1]).toEqual(expect.objectContaining({
    location: 'Hyde Park',
    address: null,
    city: null,
    state: null,
    postal_code: null,
    country: null,
    latitude: null,
    longitude: null,
  }));
});

it('maps API notification URLs onto the web routes and prefers structured ids', () => {
  expect(mapNotificationUrl('/discussions/44')).toBe('/discussion/44');
  expect(mapNotificationUrl('/games/12')).toBe('/games/12');
  expect(mapNotificationUrl('/tournament/8')).toBe('/tournament/8');
  expect(notificationHref({ url: '/discussions/44', discussion_id: 44, target_type: 'discussion', target_id: 44 })).toBe('/discussion/44');
  expect(notificationHref({ url: '/games/12', game_id: 12, target_type: 'game', target_id: 12 })).toBe('/games/12');
  expect(notificationHref({ url: null, tournament_id: 8, type: 'tournament_updated' })).toBe('/tournament/8');
  expect(notificationHref({ data: { url: '/discussions/19', discussion_id: 19 } })).toBe('/discussion/19');
  expect(notificationHref({ type: 'new_message', conversation_id: 15 })).toBe('/messages?conversation=15');
  expect(notificationHref({ url: '/messages/15' })).toBe('/messages?conversation=15');
  expect(notificationHref({ type: 'game_cancelled', game_event_id: 31, reason: 'Weather' })).toBe('/games/31');
});

it('shows cancellation reason text when the payload has no body', () => {
  expect(notificationBody({ type: 'game_cancelled', reason: 'The organiser deleted the game.' })).toBe('The organiser deleted the game.');
});

it('shows the unread badge before the bell is opened', async () => {
  vi.mocked(notificationsService.list).mockResolvedValue({
    unread_count: 3,
    notifications: [],
  });
  render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );
  expect(await screen.findByText('3')).toBeInTheDocument();
  expect(notificationsService.list).toHaveBeenCalled();
});

it('shows a retryable error when notifications fail to load', async () => {
  vi.mocked(notificationsService.list).mockRejectedValue(new Error('Unavailable'));
  render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Notifications' }), { button: 0, ctrlKey: false });
  expect(await screen.findByText("Couldn't load notifications.")).toBeInTheDocument();
  expect(screen.queryByText('No notifications yet.')).not.toBeInTheDocument();
  vi.mocked(notificationsService.list).mockResolvedValue({ notifications: [], unread_count: 0 });
  fireEvent.click(screen.getByRole('menuitem', { name: 'Retry' }));
  expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();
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

it('allows /discussions/:id in nginx while keeping unknown routes on the 404 handler', () => {
  const conf = readFileSync(resolve(__dirname, '../..', 'deploy/nginx/matchgrinder.conf'), 'utf8');
  expect(conf).toContain('discussion(/[^/]+)?|discussions/[^/]+');
  expect(conf).not.toContain('discussions?(/[^/]+)?');
  expect(conf).toContain('try_files $uri @spa_404');
  expect(conf).toContain('return 404');
});

it('deduplicates in-flight notification loads and ignores a stale response', async () => {
  let resolveFirst: ((value: { notifications: never[]; unread_count: number }) => void) | undefined;
  vi.mocked(notificationsService.list)
    .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
    .mockResolvedValueOnce({ unread_count: 4, notifications: [] });

  render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  await waitFor(() => expect(notificationsService.list).toHaveBeenCalledTimes(1));
  fireEvent.focus(window);
  expect(notificationsService.list).toHaveBeenCalledTimes(1);

  fireEvent.pointerDown(screen.getByRole('button', { name: 'Notifications' }), { button: 0, ctrlKey: false });
  await waitFor(() => expect(notificationsService.list).toHaveBeenCalledTimes(2));
  expect(await screen.findByText('4')).toBeInTheDocument();
  resolveFirst?.({ notifications: [], unread_count: 1 });
  await waitFor(() => expect(screen.getByText('4')).toBeInTheDocument());
  expect(screen.queryByText('1')).not.toBeInTheDocument();
});

it('lets Retry be focused from the keyboard inside the notifications menu', async () => {
  vi.mocked(notificationsService.list).mockRejectedValue(new Error('Unavailable'));
  render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Notifications' }), { button: 0, ctrlKey: false });
  const retry = await screen.findByRole('menuitem', { name: 'Retry' });
  retry.focus();
  expect(retry).toHaveFocus();
});

it('marks a notification-opened conversation read and reopens it when the same link is pushed again', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: [] } });

  function OpenConversation({ to }: { to: string }) {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate(to)}>Open chat</button>;
  }

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/messages?conversation=15&open=1']}>
        <OpenConversation to="/messages?conversation=15&open=2" />
        <Messages />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  expect(await screen.findByRole('heading', { name: 'Sam Chat' })).toBeInTheDocument();
  await waitFor(() => expect(post).toHaveBeenCalledWith('/conversations/15/read'));

  fireEvent.click(screen.getByText('Alex Chat'));
  expect(await screen.findByRole('heading', { name: 'Alex Chat' })).toBeInTheDocument();

  post.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Open chat' }));
  expect(await screen.findByRole('heading', { name: 'Sam Chat' })).toBeInTheDocument();
  await waitFor(() => expect(post).toHaveBeenCalledWith('/conversations/15/read'));
});

it('refreshes the unread badge on each 60s interval and on window focus', async () => {
  vi.useFakeTimers();
  vi.mocked(notificationsService.list)
    .mockResolvedValueOnce({ unread_count: 1, notifications: [] })
    .mockResolvedValueOnce({ unread_count: 2, notifications: [] })
    .mockResolvedValueOnce({ unread_count: 3, notifications: [] })
    .mockResolvedValueOnce({ unread_count: 4, notifications: [] })
    .mockResolvedValueOnce({ unread_count: 5, notifications: [] });

  render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  await act(async () => { await Promise.resolve(); });
  expect(screen.getByText('1')).toBeInTheDocument();

  for (const count of ['2', '3', '4']) {
    await act(async () => { vi.advanceTimersByTime(60000); await Promise.resolve(); });
    expect(screen.getByText(count)).toBeInTheDocument();
  }

  await act(async () => { fireEvent.focus(window); await Promise.resolve(); });
  expect(screen.getByText('5')).toBeInTheDocument();
  expect(notificationsService.list).toHaveBeenCalledTimes(5);
});

it('retries in the background after a failed first notification load', async () => {
  vi.useFakeTimers();
  vi.mocked(notificationsService.list)
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce({ unread_count: 2, notifications: [] });

  render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  await act(async () => { await Promise.resolve(); });
  expect(screen.queryByText('2')).not.toBeInTheDocument();

  await act(async () => { vi.advanceTimersByTime(60000); await Promise.resolve(); });
  expect(screen.getByText('2')).toBeInTheDocument();
  expect(notificationsService.list).toHaveBeenCalledTimes(2);
});

it('ignores a pending notification result after the signed-in user changes', async () => {
  let resolveFirst: ((value: { notifications: never[]; unread_count: number }) => void) | undefined;
  vi.mocked(notificationsService.list)
    .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
    .mockResolvedValueOnce({ unread_count: 2, notifications: [] });

  const view = render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  await waitFor(() => expect(notificationsService.list).toHaveBeenCalledTimes(1));
  mockUseAuth.mockReturnValue({
    user: { id: 2, email: 'other@example.com', first_name: 'Other', last_name: 'User' },
    isLoggedIn: true,
    loading: false,
    setUser: vi.fn(),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutLocally: vi.fn(),
    signOutOthers: vi.fn(),
  });
  view.rerender(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  expect(await screen.findByText('2')).toBeInTheDocument();
  resolveFirst?.({ notifications: [], unread_count: 9 });
  await waitFor(() => expect(screen.getByText('2')).toBeInTheDocument());
  expect(screen.queryByText('9')).not.toBeInTheDocument();
});

it('keeps the unread badge when the same signed-in user profile refreshes', async () => {
  vi.mocked(notificationsService.list).mockResolvedValue({ unread_count: 3, notifications: [] });
  const view = render(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  expect(await screen.findByText('3')).toBeInTheDocument();
  expect(notificationsService.list).toHaveBeenCalledTimes(1);

  mockUseAuth.mockReturnValue({
    user: { id: 1, email: 'alex@example.com', first_name: 'Alexandra', last_name: 'Host' },
    isLoggedIn: true,
    loading: false,
    setUser: vi.fn(),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutLocally: vi.fn(),
    signOutOthers: vi.fn(),
  });
  view.rerender(
    <MemoryRouter>
      <TopHeader />
    </MemoryRouter>,
  );

  expect(screen.getByText('3')).toBeInTheDocument();
  expect(notificationsService.list).toHaveBeenCalledTimes(1);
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
