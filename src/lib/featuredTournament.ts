import type { Tournament } from '@/services/tournaments';

const INACTIVE = new Set(['cancelled', 'completed', 'rejected', 'draft']);

export function featuredTournament(tournaments: Tournament[], now = Date.now()): Tournament | undefined {
  return tournaments.find(tournament => {
    if (INACTIVE.has(tournament.status)) return false;
    const starts = new Date(tournament.starts_at.replace(' ', 'T')).getTime();
    return Number.isFinite(starts) && starts > now;
  });
}
