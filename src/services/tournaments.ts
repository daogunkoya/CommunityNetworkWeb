import { api } from './api';

export interface Tournament {
  id: number;
  name: string;
  description: string;
  sport: { id: number; name: string; color: string };
  organiser: { id: number; name: string; display_name?: string; avatar?: string };
  starts_at: string;
  ends_at: string;
  registration_deadline: string;
  location: string;
  address: string;
  max_participants: number;
  current_participants: number;
  other_participants_count?: number;
  entry_fee: string;
  prize_pool: string;
  prize_description: string;
  skill_level: number;
  skill_level_label: string;
  rules: string;
  format: string;
  status: string;
  cancellation_reason?: string | null;
  registration_enabled: boolean;
  is_full: boolean;
  user_participation: { is_registered: boolean; can_register: boolean; can_edit?: boolean };
  participants?: Array<{ id: number; name: string; avatar?: string; is_waiting: boolean }>;
}

/** Others besides the organiser. Prefer other_participants_count, and do not treat an empty list as zero when current_participants is set. */
export function otherParticipantCount(tournament: Pick<Tournament, 'participants' | 'organiser' | 'current_participants' | 'other_participants_count'>): number {
  const listed = Array.isArray(tournament.participants)
    ? tournament.participants.filter(person => Number(person.id) !== Number(tournament.organiser?.id)).length
    : undefined;
  if (typeof tournament.other_participants_count === 'number') {
    return Math.max(tournament.other_participants_count, listed ?? 0);
  }
  if (listed === undefined) return tournament.current_participants ?? 0;
  if (tournament.participants?.length === 0 && (tournament.current_participants ?? 0) > 0) {
    return tournament.current_participants ?? 0;
  }
  return listed;
}

function sameUser(left?: number | string | null, right?: number | string | null): boolean {
  if (left == null || right == null || Number.isNaN(Number(left)) || Number.isNaN(Number(right))) return false;
  return Number(left) === Number(right);
}

export function canDeleteTournament(tournament: Tournament, userId?: number | string): boolean {
  if (!sameUser(tournament.organiser?.id, userId)) return false;
  if (['cancelled', 'completed', 'rejected'].includes(tournament.status)) return false;
  return otherParticipantCount(tournament) === 0;
}

export function canCancelTournament(tournament: Tournament, userId?: number | string): boolean {
  if (!sameUser(tournament.organiser?.id, userId)) return false;
  if (['cancelled', 'completed', 'rejected'].includes(tournament.status)) return false;
  if (tournament.status === 'draft' && otherParticipantCount(tournament) === 0) return false;
  return true;
}

export function organiserCanEdit(tournament: Pick<Tournament, 'status' | 'organiser' | 'user_participation'>, userId?: number | string): boolean {
  if (typeof tournament.user_participation?.can_edit === 'boolean') return tournament.user_participation.can_edit;
  return sameUser(tournament.organiser?.id, userId) && !['cancelled', 'completed', 'rejected'].includes(tournament.status);
}

export function canRegisterTournament(tournament: Tournament, now = Date.now()): boolean {
  return ['approved', 'open', 'filling-fast', 'almost-full', 'upcoming'].includes(tournament.status)
    && tournament.registration_enabled
    && !tournament.user_participation?.is_registered
    && !tournament.is_full
    && tournament.current_participants < tournament.max_participants
    && new Date(tournament.registration_deadline.replace(' ', 'T')).getTime() > now
    && new Date(tournament.starts_at.replace(' ', 'T')).getTime() > now;
}

export interface TournamentFilters {
  search?: string;
  game_type?: string;
  status?: string;
  location?: string;
  date_from?: string;
  date_to?: string;
  filter_by_interests?: string; // 'true' or 'false'
  page?: number;
  limit?: number;
}

export interface CreateTournamentData {
  name: string;
  description?: string;
  game_type_id: number;
  location: string;
  address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
  starts_at: string;
  ends_at: string;
  registration_deadline?: string;
  max_participants?: number;
  min_participants?: number;
  entry_fee: number;
  prize_pool?: number;
  prize_description?: string;
  skill_level?: number;
  rules?: string;
  format?: string;
  bracket_type?: string;
  status?: string;
  waiting_list_enabled?: boolean;
}

export const tournamentsService = {
  async getTournaments(filters?: TournamentFilters): Promise<{ data: Tournament[]; pagination: any; meta?: any }> {
    try {
      const response = await api.get('/tournaments', { params: filters });
      console.log('Tournaments API response:', response.data);
      return response.data;
    } catch (error: any) {
      console.error('Tournaments API error:', error);
      throw new Error('Failed to fetch tournaments');
    }
  },

  async getTournament(id: number): Promise<Tournament> {
    try {
      const response = await api.get(`/tournaments/${id}`);
      return response.data.data;
    } catch (error: any) {
      throw new Error('Failed to fetch tournament');
    }
  },

  async createTournament(data: CreateTournamentData): Promise<Tournament> {
    try {
      const response = await api.post('/tournaments', data);
      return response.data.data;
    } catch (error: any) {
      throw new Error('Failed to create tournament');
    }
  },

  async registerForTournament(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post(`/tournaments/${id}/register`);
      return response.data;
    } catch (error: any) {
      throw new Error('Failed to register for tournament');
    }
  },

  async unregisterFromTournament(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.delete(`/tournaments/${id}/unregister`);
      return response.data;
    } catch (error: any) {
      throw new Error('Failed to unregister from tournament');
    }
  },

  async getUpcomingMatches(tournamentId: number): Promise<any[]> {
    try {
      const response = await api.get(`/tournaments/${tournamentId}/matches`);
      return response.data.data;
    } catch (error: any) {
      throw new Error('Failed to fetch upcoming matches');
    }
  },

  async cancelTournament(id: number, reason?: string): Promise<{ success: boolean; message: string; data?: Tournament }> {
    try {
      const response = await api.post(`/tournaments/${id}/cancel`, { reason: reason?.trim() || null });
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to cancel tournament');
    }
  },

  async deleteTournament(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.delete(`/tournaments/${id}`);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Failed to delete tournament');
    }
  },

  async updateTournament(id: number, data: Partial<CreateTournamentData>): Promise<Tournament> {
    try {
      const response = await api.put(`/tournaments/${id}`, data);
      return response.data.data;
    } catch (error: any) {
      throw new Error('Failed to update tournament');
    }
  },

  async approveTournament(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post(`/tournaments/${id}/approve`);
      return response.data;
    } catch (error: any) {
      throw new Error('Failed to approve tournament');
    }
  },

  async rejectTournament(id: number, reason: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await api.post(`/tournaments/${id}/reject`, { reason });
      return response.data;
    } catch (error: any) {
      throw new Error('Failed to reject tournament');
    }
  },

  // Get available game types for tournaments (user's interests only)
  async getAvailableGameTypes(): Promise<{ success: boolean; data: Array<{ id: number; name: string; color: string; icon_path: string }>; message: string }> {
    try {
      const response = await api.get('/tournaments/available-game-types');
      return response.data;
    } catch (error: any) {
      console.error('Error fetching available game types for tournaments:', error);
      throw new Error(error.response?.data?.message || 'Failed to fetch available game types');
    }
  }
};
