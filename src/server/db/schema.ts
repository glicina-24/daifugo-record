import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

/** DB スキーマ（04 データベース設計書 3章） */

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

/** 3-1 プレイヤー */
export const players = pgTable(
  'players',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull().unique(),
    ...timestamps,
  },
  (t) => [check('players_name_not_empty', sql`${t.name} <> ''`)],
);

/** 3-2 対戦 */
export const matches = pgTable(
  'matches',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    playedAt: timestamp('played_at', { withTimezone: true }).notNull(),
    version: integer('version').notNull().default(1),
    requestKey: text('request_key').notNull().unique(),
    ...timestamps,
  },
  (t) => [index('matches_played_at_id_idx').on(t.playedAt, t.id)],
);

/** 3-3 対戦参加結果 */
export const matchResults = pgTable(
  'match_results',
  {
    matchId: bigint('match_id', { mode: 'number' })
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    playerId: bigint('player_id', { mode: 'number' })
      .notNull()
      .references(() => players.id, { onDelete: 'restrict' }),
    rank: smallint('rank').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.matchId, t.playerId] }),
    check('match_results_rank_range', sql`${t.rank} BETWEEN 1 AND 8`),
    index('match_results_player_id_match_id_idx').on(t.playerId, t.matchId),
  ],
);

/** 3-4 配点 */
export const pointRules = pgTable(
  'point_rules',
  {
    playerCount: smallint('player_count').notNull(),
    rank: smallint('rank').notNull(),
    points: integer('points').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.playerCount, t.rank] }),
    check('point_rules_player_count_range', sql`${t.playerCount} BETWEEN 3 AND 8`),
    check('point_rules_rank_range', sql`${t.rank} BETWEEN 1 AND ${t.playerCount}`),
  ],
);

/** 3-5 アプリ設定（1行だけ） */
export const appSettings = pgTable(
  'app_settings',
  {
    id: smallint('id').primaryKey().default(1),
    passphraseHash: text('passphrase_hash').notNull(),
    passphraseVersion: integer('passphrase_version').notNull().default(1),
    pointRulesUpdatedAt: timestamp('point_rules_updated_at', { withTimezone: true }),
  },
  (t) => [check('app_settings_single_row', sql`${t.id} = 1`)],
);
