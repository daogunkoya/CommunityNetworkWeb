import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/use-toast';
import { gameService } from '../services/games';
vi.mock('../services/games', async importOriginal => { const actual = await importOriginal<typeof import('../services/games')>(); return { ...actual, gameService: { ...actual.gameService, getAvailableGameTypes: vi.fn().mockResolvedValue({ success: true, data: [{ id: 1, name: 'Football', color: '', icon_path: '' }, { id: 2, name: 'Basketball', color: '', icon_path: '' }, { id: 3, name: 'Tennis', color: '', icon_path: '' }] }) } }; });
import Games from '../pages/Games';
import { useGames } from '../hooks/useGames';

// Mock the hooks
vi.mock('../hooks/useGames');
vi.mock('../hooks/useAuth');
vi.mock('../hooks/use-toast');

const mockUseGames = vi.mocked(useGames);
const mockUseAuth = vi.mocked(useAuth);
const mockUseToast = vi.mocked(useToast);

const mockUser = {
  id: 1,
  email: 'test@example.com',
  first_name: 'John',
  last_name: 'Doe',
};

const mockEvents = [
  {
    id: 1,
    title: 'Football Match',
    location: 'Central Park',
    starts_at: '2023-12-25T14:00:00Z',
    starts_at_relative: 'Tomorrow',
    sport: 'Football',
    skill_level: 1,
    skill_level_label: 'Beginner',
    current_participants: 5,
    max_participants: 10,
    notes: 'Fun game for everyone',
    waiting_list_enabled: false, is_full: false, created_at: '2026-12-01', updated_at: '2026-12-01',
    venue_booked: true,
    organiser: {
      id: 1,
      name: 'John Doe',
      avatar: null,
    },
    participants: [],
    user_participation: {
      is_waiting: false,
      can_join: true,
      is_participating: false,
    },
  },
  {
    id: 2,
    title: 'Basketball Game',
    location: 'Sports Center',
    starts_at: '2023-12-26T16:00:00Z',
    starts_at_relative: 'In 2 days',
    sport: 'Basketball',
    skill_level: 2,
    skill_level_label: 'Intermediate',
    current_participants: 8,
    max_participants: 12,
    notes: 'Competitive game',
    waiting_list_enabled: false, is_full: false, created_at: '2026-12-01', updated_at: '2026-12-01',
    venue_booked: false,
    organiser: {
      id: 2,
      name: 'Jane Smith',
      avatar: 'profile-pictures/jane.jpg',
    },
    participants: [
      { id: 1, name: 'John Doe', avatar: null, is_waiting: false },
      { id: 2, name: 'Jane Smith', avatar: 'profile-pictures/jane.jpg', is_waiting: false },
    ],
    user_participation: {
      is_waiting: false,
      can_join: true,
      is_participating: false,
    },
  },
];

const mockSportStats = [
  { name: 'Football', count: 5, color: 'bg-blue-500' },
  { name: 'Basketball', count: 3, color: 'bg-orange-500' },
  { name: 'Tennis', count: 2, color: 'bg-green-500' },
];

const mockPagination = {
  current_page: 1,
  last_page: 3,
  per_page: 12,
  total: 25,
};

const mockUseGamesReturn = {
  events: mockEvents,
  pagination: mockPagination,
  sportStats: mockSportStats,
  isLoading: false,
  joinEvent: vi.fn(),
  leaveEvent: vi.fn(),
  isJoining: false,
  isLeaving: false,
  isLoadingEvents: false, isLoadingSportStats: false, eventsError: null, sportStatsError: null,
  createEvent: vi.fn(), updateEvent: vi.fn(), deleteEvent: vi.fn(), isCreating: false, isUpdating: false, isDeleting: false, refetchEvents: vi.fn(),
};

const mockToast = {
  toast: vi.fn(), dismiss: vi.fn(), toasts: [],
};

const createQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: { retry: false },
    mutations: { retry: false },
  },
});

const renderWithProviders = (component: React.ReactElement) => {
  const queryClient = createQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{component}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe('Games Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock auth hook
    mockUseAuth.mockReturnValue({
      user: mockUser,
      isLoggedIn: true,
      signIn: vi.fn(), loading: false, setUser: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
    });

    // Mock toast hook
    mockUseToast.mockReturnValue(mockToast);

    // Mock games hook
    mockUseGames.mockReturnValue(mockUseGamesReturn);
  });

  it('renders games list correctly', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getByText('Football Match')).toBeInTheDocument();
      expect(screen.getByText('Basketball Game')).toBeInTheDocument();
      expect(screen.getByText('Central Park')).toBeInTheDocument();
      expect(screen.getByText('Sports Center')).toBeInTheDocument();
    });
  });

  it('shows login required when user is not logged in', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoggedIn: false,
      signIn: vi.fn(), loading: false, setUser: vi.fn(), signUp: vi.fn(), signOut: vi.fn(), signOutLocally: vi.fn(), signOutOthers: vi.fn(),
    });

    renderWithProviders(<Games />);

    expect(screen.getByText('Login Required')).toBeInTheDocument();
    expect(screen.getByText('You need to be logged in to view games.')).toBeInTheDocument();
  });

  it('shows loading state while fetching games', () => {
    mockUseGames.mockReturnValue({
      ...mockUseGamesReturn,
      isLoading: true,
    });

    renderWithProviders(<Games />);

    expect(screen.getByText('Loading games...')).toBeInTheDocument();
  });

  it('displays sport categories correctly', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => expect(gameService.getAvailableGameTypes).toHaveBeenCalled());
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Sport' }), { key: 'ArrowDown' });
    expect(await screen.findByRole('option', { name: /Football/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Basketball/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Tennis/ })).toBeInTheDocument();
  });

  it('filters games by sport when sport category is clicked', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getByText('Football')).toBeInTheDocument();
    });

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Sport' }), { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: /Football/ }));

    // The useGames hook should be called with the sport filter
    expect(mockUseGames).toHaveBeenCalledWith(
      expect.objectContaining({
        sport: 'Football',
      }), expect.any(Boolean)
    );
  });

  it('filters games by search term', async () => {
    renderWithProviders(<Games />);

    const searchInput = screen.getByPlaceholderText('Search games...');
    fireEvent.change(searchInput, { target: { value: 'Central Park' } });

    expect(mockUseGames).toHaveBeenCalledWith(
      expect.objectContaining({
        search: 'Central Park',
      }), expect.any(Boolean)
    );
    expect(mockUseGames).not.toHaveBeenCalledWith(
      expect.objectContaining({
        location: 'Central Park',
      }), expect.any(Boolean)
    );
  });

  it('filters games by skill level', async () => {
    renderWithProviders(<Games />);

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Skill level' }), { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: 'Beginner' }));

    expect(mockUseGames).toHaveBeenCalledWith(
      expect.objectContaining({
        skill_level: 1,
      }), expect.any(Boolean)
    );
  });

  it('filters games by date range', async () => {
    renderWithProviders(<Games />);

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Date range' }), { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: 'Today' }));

    expect(mockUseGames).toHaveBeenCalledWith(
      expect.objectContaining({
        date_from: expect.any(String),
        date_to: expect.any(String),
      }), expect.any(Boolean)
    );
  });

  it('toggles my games only filter', async () => {
    renderWithProviders(<Games />);

    const myGamesToggle = screen.getByRole('button', { name: 'My Games Only' });
    expect(myGamesToggle).toHaveAttribute('title', 'Shows games you organise or have joined');
    fireEvent.click(myGamesToggle);

    expect(mockUseGames).toHaveBeenCalledWith(
      expect.objectContaining({
        my_games_only: true,
      }), expect.any(Boolean)
    );
  });

  it('does not offer Expert in the skill level filter', async () => {
    renderWithProviders(<Games />);

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Skill level' }), { key: 'ArrowDown' });
    expect(await screen.findByRole('option', { name: 'Advanced' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Expert' })).not.toBeInTheDocument();
  });

  it('joins a game when join button is clicked', async () => {
    const mockJoinEvent = vi.fn();
    mockUseGames.mockReturnValue({
      ...mockUseGamesReturn,
      joinEvent: mockJoinEvent,
    });

    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getAllByText('Join')[0]).toBeInTheDocument();
    });

    const joinButtons = screen.getAllByText('Join');
    fireEvent.click(joinButtons[0]);

    expect(mockJoinEvent).toHaveBeenCalledWith(1);
  });

  it('leaves a game when leave button is clicked', async () => {
    const mockLeaveEvent = vi.fn();
    const eventsWithParticipation = mockEvents.map(event => ({
      ...event,
      user_participation: {
        is_waiting: false,
      can_join: false,
        is_participating: true,
      },
    }));

    mockUseGames.mockReturnValue({
      ...mockUseGamesReturn,
      events: eventsWithParticipation,
      leaveEvent: mockLeaveEvent,
    });

    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getAllByText('Leave')[0]).toBeInTheDocument();
    });

    const leaveButtons = screen.getAllByText('Leave');
    fireEvent.click(leaveButtons[0]);

    expect(mockLeaveEvent).toHaveBeenCalledWith(2);
  });

  it('shows loading state when joining a game', async () => {
    mockUseGames.mockReturnValue({
      ...mockUseGamesReturn,
      isJoining: true,
    });

    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getAllByText('Joining...')[0]).toBeInTheDocument();
    });
  });

  it('shows loading state when leaving a game', async () => {
    const eventsWithParticipation = mockEvents.map(event => ({
      ...event,
      user_participation: {
        is_waiting: false,
      can_join: false,
        is_participating: true,
      },
    }));

    mockUseGames.mockReturnValue({
      ...mockUseGamesReturn,
      events: eventsWithParticipation,
      isLeaving: true,
    });

    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getAllByText('Leaving...')[0]).toBeInTheDocument();
    });
  });

  it('displays game details correctly', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getByText('Football Match')).toBeInTheDocument();
      expect(screen.getByText('Central Park')).toBeInTheDocument();
      expect(screen.getByText(/25 Dec 2023/)).toBeInTheDocument();
      expect(screen.getByText(/Tomorrow/)).toBeInTheDocument();
      expect(screen.getByText('5')).toBeInTheDocument();
      expect(screen.getByText('/ 10')).toBeInTheDocument();
      expect(screen.getByText('Beginner')).toBeInTheDocument();
      expect(screen.getByText('Venue Booked')).toBeInTheDocument();
    });
  });

  it('displays participants correctly', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getByText('Participants:')).toBeInTheDocument();
      expect(screen.getByLabelText('John Doe')).toBeInTheDocument();
      expect(screen.getByLabelText('Jane Smith')).toBeInTheDocument();
    });
  });

  it('opens create game modal when create button is clicked', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getByText('Create Game')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Create Game'));

    // The modal should be opened (this would be tested in the modal component)
    expect(screen.getByText('Create New Game')).toBeInTheDocument();
  });

  it('handles pagination correctly', async () => {
    renderWithProviders(<Games />);

    await waitFor(() => {
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
    });

    const nextPageButton = screen.getByRole('button', { name: 'Next page' });
    fireEvent.click(nextPageButton);

    expect(mockUseGames).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 2,
      }), expect.any(Boolean)
    );
  });
});
