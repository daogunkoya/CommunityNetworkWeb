import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { CreateGameEventModal } from '@/components/CreateGameEventModal';
import Games from '@/pages/Games';
import { useAuth } from '@/hooks/useAuth';
import { useGames } from '@/hooks/useGames';
import { gameService, type GameEvent } from '@/services/games';
import discussionsService from '@/services/discussions';
import { buildGameEventUpdatePayload, gameVenueChanged, toGameDateTimeLocal } from '@/lib/gameEventUpdate';
import type { CreateGameEventData } from '@/services/games';

vi.mock('@/hooks/useAuth');
vi.mock('@/hooks/useGames');
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/services/discussions', () => ({
  default: { getAvailableGameTypes: vi.fn() },
}));
vi.mock('@/services/games', async importOriginal => {
  const actual = await importOriginal<typeof import('@/services/games')>();
  return {
    ...actual,
    gameService: {
      ...actual.gameService,
      getAvailableGameTypes: vi.fn(),
      updateEvent: vi.fn(),
      createEvent: vi.fn(),
    },
  };
});
vi.mock('@/components/ui/AddressInput', () => ({
  default: ({
    value,
    onChange,
    onAddressSelect,
  }: {
    value: string;
    onChange: (value: string) => void;
    onAddressSelect?: (address: Record<string, unknown>) => void;
  }) => (
    <div>
      <input aria-label="Game Location" value={value} onChange={event => onChange(event.target.value)} />
      <button
        type="button"
        onClick={() => onAddressSelect?.({
          formatted_address: 'National Tennis Centre, Manchester',
          address: 'National Tennis Centre',
          city: 'Manchester',
          state: 'Greater Manchester',
          postal_code: 'M11 3FF',
          country: 'UK',
          latitude: 53.4808,
          longitude: -2.2426,
        })}
      >
        Pick new venue
      </button>
    </div>
  ),
}));

const existingEvent: GameEvent = {
  id: 44,
  title: 'Evening Tennis',
  sport: 'Tennis',
  location: 'York Sports Club',
  address: '1 Club Road',
  city: 'York',
  starts_at: '2027-07-10 18:00',
  starts_at_relative: 'Tomorrow',
  skill_level: 2,
  skill_level_label: 'Intermediate',
  venue_booked: true,
  current_participants: 2,
  max_participants: 4,
  waiting_list_enabled: false,
  is_full: false,
  game_type_id: 3,
  organiser: { id: 9, name: 'Alex Host' },
  participants: [],
  user_participation: { is_participating: true, is_waiting: false, can_join: false },
  created_at: '2026-12-01',
  updated_at: '2026-12-01',
};

const existingForm = (): CreateGameEventData => ({
  title: existingEvent.title,
  game_type_id: 3,
  skill_level: 2,
  location: existingEvent.location,
  address: existingEvent.address,
  city: existingEvent.city,
  latitude: null,
  longitude: null,
  starts_at: '2027-07-10T18:00',
  venue_booked: true,
  max_participants: 4,
  waiting_list_enabled: false,
  notes: '',
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(discussionsService.getAvailableGameTypes).mockResolvedValue({
    data: [{ id: 3, name: 'Tennis', color: '', icon_path: '' }],
  } as never);
  vi.mocked(gameService.getAvailableGameTypes).mockResolvedValue({
    success: true,
    data: [{ id: 3, name: 'Tennis', color: '', icon_path: '' }],
    message: '',
  });
  vi.mocked(gameService.updateEvent).mockResolvedValue(existingEvent);
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 9, first_name: 'Alex', last_name: 'Host', email: 'alex@example.com' },
    loading: false,
    isLoggedIn: true,
    setUser: vi.fn(),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutLocally: vi.fn(),
    signOutOthers: vi.fn(),
  });
  vi.mocked(useGames).mockReturnValue({
    events: [existingEvent],
    pagination: { current_page: 1, last_page: 1, per_page: 12, total: 1 },
    sportStats: [{ name: 'Tennis', count: 1, color: 'bg-green-500' }],
    isLoading: false,
    joinEvent: vi.fn(),
    leaveEvent: vi.fn(),
    isJoining: false,
    isLeaving: false,
    isLoadingEvents: false,
    isLoadingSportStats: false,
    eventsError: null,
    sportStatsError: null,
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
    isCreating: false,
    isUpdating: false,
    isDeleting: false,
    refetchEvents: vi.fn(),
  });
});

it('keeps game start times as local wall-clock YYYY-MM-DDTHH:mm', () => {
  expect(toGameDateTimeLocal('2027-07-10 18:00')).toBe('2027-07-10T18:00');
  expect(toGameDateTimeLocal('2027-07-10T18:00:00')).toBe('2027-07-10T18:00');
});

it('sends location, address, city, latitude and longitude together when the venue changes', () => {
  const form = {
    ...existingForm(),
    location: 'National Tennis Centre, Manchester',
    address: 'National Tennis Centre',
    city: 'Manchester',
    latitude: 53.4808,
    longitude: -2.2426,
  };

  expect(gameVenueChanged(existingEvent, form)).toBe(true);
  expect(buildGameEventUpdatePayload(existingEvent, form)).toEqual(expect.objectContaining({
    location: 'National Tennis Centre, Manchester',
    address: 'National Tennis Centre',
    city: 'Manchester',
    latitude: 53.4808,
    longitude: -2.2426,
    starts_at: '2027-07-10T18:00',
  }));
});

it('does not send empty venue fields that would wipe address or coordinates', () => {
  const payload = buildGameEventUpdatePayload(existingEvent, existingForm());

  expect(gameVenueChanged(existingEvent, existingForm())).toBe(false);
  expect(payload).not.toHaveProperty('location');
  expect(payload).not.toHaveProperty('address');
  expect(payload).not.toHaveProperty('city');
  expect(payload).not.toHaveProperty('latitude');
  expect(payload).not.toHaveProperty('longitude');
  expect(payload.starts_at).toBe('2027-07-10T18:00');
});

it('updates the full venue set from the edit modal when a new address is chosen', async () => {
  render(
    <CreateGameEventModal
      open
      event={existingEvent}
      onOpenChange={vi.fn()}
      onGameCreated={vi.fn()}
    />,
  );

  expect(await screen.findByDisplayValue('York Sports Club')).toBeInTheDocument();
  expect(screen.getByDisplayValue('2027-07-10T18:00')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pick new venue' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(gameService.updateEvent).toHaveBeenCalledTimes(1));
  expect(gameService.updateEvent).toHaveBeenCalledWith(44, expect.objectContaining({
    location: 'National Tennis Centre, Manchester',
    address: 'National Tennis Centre',
    city: 'Manchester',
    latitude: 53.4808,
    longitude: -2.2426,
    starts_at: '2027-07-10T18:00',
  }));
});

it('does not wipe venue details when saving an edit that leaves the venue unchanged', async () => {
  render(
    <CreateGameEventModal
      open
      event={existingEvent}
      onOpenChange={vi.fn()}
      onGameCreated={vi.fn()}
    />,
  );

  expect(await screen.findByDisplayValue('York Sports Club')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Bring spare balls' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

  await waitFor(() => expect(gameService.updateEvent).toHaveBeenCalledTimes(1));
  const payload = vi.mocked(gameService.updateEvent).mock.calls[0][1];
  expect(payload.notes).toBe('Bring spare balls');
  expect(payload.starts_at).toBe('2027-07-10T18:00');
  expect(payload).not.toHaveProperty('latitude');
  expect(payload).not.toHaveProperty('longitude');
  expect(payload).not.toHaveProperty('address');
  expect(payload).not.toHaveProperty('city');
});

it('offers only Beginner, Intermediate and Advanced in the create and edit game modal', async () => {
  render(
    <CreateGameEventModal
      open
      event={existingEvent}
      onOpenChange={vi.fn()}
      onGameCreated={vi.fn()}
    />,
  );

  await screen.findByText('Edit Game Event');
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Skill level' }), { key: 'ArrowDown' });
  expect(await screen.findByRole('option', { name: 'Beginner' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Intermediate' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Advanced' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Expert' })).not.toBeInTheDocument();
});

it('hides Expert from the games skill filter and keeps levels 1-3', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Games />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Skill level' }), { key: 'ArrowDown' });
  expect(await screen.findByRole('option', { name: 'Beginner' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Intermediate' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Advanced' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Expert' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('option', { name: 'Advanced' }));
  expect(useGames).toHaveBeenCalledWith(
    expect.objectContaining({ skill_level: 3 }),
    expect.any(Boolean),
  );
});
