import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import GameDetail from '@/pages/GameDetail';
import { useAuth } from '@/hooks/useAuth';
import { gameService, type GameEvent } from '@/services/games';
import discussionsService from '@/services/discussions';

vi.mock('@/hooks/useAuth');
vi.mock('@/services/games', async importOriginal => {
  const actual = await importOriginal<typeof import('@/services/games')>();
  return {
    ...actual,
    gameService: {
      ...actual.gameService,
      getEvent: vi.fn(),
      joinEvent: vi.fn(),
      leaveEvent: vi.fn(),
    },
  };
});
vi.mock('@/services/discussions', () => ({
  default: { getDiscussions: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const mockUseAuth = vi.mocked(useAuth);
const mockGameService = vi.mocked(gameService);
const mockDiscussions = vi.mocked(discussionsService);

const baseEvent: GameEvent = {
  id: 12,
  title: 'Evening Tennis',
  sport: 'Tennis',
  location: 'York',
  starts_at: '2099-01-01T18:00:00Z',
  starts_at_relative: 'Tomorrow',
  skill_level: 1,
  skill_level_label: 'Beginner',
  venue_booked: true,
  current_participants: 2,
  max_participants: 4,
  waiting_list_enabled: false,
  is_full: false,
  organiser: { id: 9, name: 'Alex Host' },
  participants: [],
  user_participation: { is_participating: false, is_waiting: false, can_join: true },
  created_at: '2026-12-01',
  updated_at: '2026-12-01',
};

function renderGame(event: GameEvent) {
  mockUseAuth.mockReturnValue({
    user: { id: 1, first_name: 'QA', last_name: 'User', email: 'qa@example.com' },
    loading: false,
    isLoggedIn: true,
    setUser: vi.fn(),
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutLocally: vi.fn(),
    signOutOthers: vi.fn(),
  });
  mockGameService.getEvent.mockResolvedValue(event);
  mockDiscussions.getDiscussions.mockResolvedValue({ data: [] } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/games/12']}>
        <Routes>
          <Route path="/games/:id" element={<GameDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return invalidate;
}

it('refreshes the games list after joining a game', async () => {
  mockGameService.joinEvent.mockResolvedValue({ success: true } as never);
  const invalidate = renderGame(baseEvent);
  fireEvent.click(await screen.findByRole('button', { name: 'Join Game' }));
  await waitFor(() => expect(mockGameService.joinEvent).toHaveBeenCalledWith(12));
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['games'] }));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['game', '12'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
});

it('shows the cancelled state and hides join on a cancelled game', async () => {
  renderGame({
    ...baseEvent,
    status: 'cancelled',
    cancelled_at: '2026-12-23T11:00:00Z',
    cancellation_reason: 'Organiser account deleted',
    user_participation: { is_participating: false, is_waiting: false, can_join: true },
  });
  expect(await screen.findByText('Cancelled')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('This game was cancelled: Organiser account deleted');
  expect(screen.queryByRole('button', { name: 'Join Game' })).not.toBeInTheDocument();
});

it('refreshes the games list after leaving a game', async () => {
  mockGameService.leaveEvent.mockResolvedValue({ success: true } as never);
  const invalidate = renderGame({
    ...baseEvent,
    user_participation: { is_participating: true, is_waiting: false, can_join: false },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Leave Game' }));
  await waitFor(() => expect(mockGameService.leaveEvent).toHaveBeenCalledWith(12));
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['games'] }));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['game', '12'] });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
});
