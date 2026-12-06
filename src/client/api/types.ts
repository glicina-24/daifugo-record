/** API の応答の型（09 API設計書 3章） */
import type { PeriodType } from '../../shared/period';
import type { RankingMetric } from '../../shared/ranking';
import type { PlayerStats } from '../../shared/stats';
import type { Title } from '../../shared/titles';

export interface PeriodView {
  type: PeriodType;
  label: string;
  start: string | null;
  end: string | null;
  prevDate: string | null;
  nextDate: string | null;
}

export interface Player {
  id: number;
  name: string;
  lastPlayedAt: string | null;
}

export interface PlayersResponse {
  players: Player[];
  lastMatchPlayerIds: number[];
}

export interface MatchResultView {
  playerId: number;
  name: string;
  rank: number;
  title: Title;
  points: number;
}

export interface MatchView {
  id: number;
  playedAt: string;
  version: number;
  playerCount: number;
  results: MatchResultView[];
}

export interface Summary {
  matchCount: number;
  playerCount: number;
}

export interface RankingRow {
  playerId: number;
  name: string;
  matchCount: number;
  value: number | null;
  rank: number | null;
}

export interface RankingsResponse {
  period: PeriodView;
  summary: Summary;
  pointRulesUpdatedAt: string | null;
  rankings: Record<RankingMetric, RankingRow[]>;
}

export interface PlayerStatsResponse {
  player: { id: number; name: string };
  period: PeriodView;
  stats: PlayerStats;
  history: { matchId: number; playedAt: string; playerCount: number; rank: number; title: Title; points: number }[];
}

export interface HomeResponse {
  today: { period: PeriodView; summary: Summary; top: { playerId: number; name: string; totalPoints: number } | null };
  week: { period: PeriodView; summary: Summary; top3: RankingRow[] };
  recentMatches: MatchView[];
}

export interface PointRulesResponse {
  pointRules: Record<string, number[]>;
  updatedAt: string | null;
}

export interface SessionResponse {
  admin: boolean;
  adminExpiresAt: string | null;
}

export interface ApiErrorItem {
  code: string;
  field?: string;
  message: string;
}
