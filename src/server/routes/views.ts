import { Hono } from 'hono';
import { calcMatchResults } from '../../shared/calc';
import { type Period, periodOf } from '../../shared/period';
import { RANKING_METRICS, type RankingMetric, rankByMetric } from '../../shared/ranking';
import { computePlayerStats, matchesInPeriod, periodSummary } from '../../shared/stats';
import type { Db } from '../db/client';
import { parseId } from '../http/body';
import { apiError } from '../http/errors';
import { parsePeriodQuery, periodView } from '../http/period';
import { loadMatchesInPeriod, loadRecentMatches, toMatchView } from '../repo/matches';
import { loadPlayer, loadPlayers } from '../repo/players';
import { loadPointRulesUpdatedAt, loadPointTable } from '../repo/pointRules';
import type { AppEnv } from '../types';

export const HOME_RECENT_MATCHES = 5;
export const HOME_WEEK_TOP = 3;

/** 期間内の集計に必要なものを1回で読む（06 6章） */
async function loadForPeriod(db: Db, period: Period) {
  const [matches, table, players] = await Promise.all([loadMatchesInPeriod(db, period), loadPointTable(db), loadPlayers(db)]);
  const names = new Map(players.map((p) => [p.id, p.name]));
  const stats = computePlayerStats(players.map((p) => p.id), matches, table, period);
  return { matches, table, players, names, stats };
}

export const viewRoutes = new Hono<AppEnv>()
  /** V-02, V-04 ランキング・期間サマリ。6指標をまとめて返す */
  .get('/api/rankings', async (c) => {
    const { db, now } = c.get('deps');
    const period = parsePeriodQuery(c.req.query('period'), c.req.query('date'), now());
    const [{ matches, names, stats }, updatedAt] = await Promise.all([loadForPeriod(db, period), loadPointRulesUpdatedAt(db)]);
    const rankings = Object.fromEntries(
      (Object.keys(RANKING_METRICS) as RankingMetric[]).map((m) => [m, rankByMetric(stats, names, m)]),
    );
    return c.json({
      period: periodView(period, now()),
      summary: periodSummary(matches, period),
      pointRulesUpdatedAt: updatedAt?.toISOString() ?? null,
      rankings,
    });
  })
  /** V-03 個人成績 */
  .get('/api/players/:id/stats', async (c) => {
    const { db, now } = c.get('deps');
    const id = parseId(c.req.param('id'));
    const period = parsePeriodQuery(c.req.query('period'), c.req.query('date'), now());
    const player = await loadPlayer(db, id);
    if (!player) throw apiError(404, 'NOT_FOUND');
    const { matches, table, stats } = await loadForPeriod(db, period);
    const history = matchesInPeriod(matches, period)
      .reverse()
      .flatMap((m) => {
        const r = calcMatchResults(m.results, table).find((x) => x.playerId === id);
        return r
          ? [{ matchId: m.id, playedAt: m.playedAt.toISOString(), playerCount: m.results.length, rank: r.rank, title: r.title, points: r.points }]
          : [];
      });
    return c.json({
      player,
      period: periodView(period, now()),
      stats: stats.find((s) => s.playerId === id),
      history,
    });
  })
  /** V-01 ホーム（03 4-4、06 3-1） */
  .get('/api/home', async (c) => {
    const { db, now } = c.get('deps');
    const t = now();
    const day = periodOf('day', t);
    const week = periodOf('week', t);
    const [today, thisWeek, recent] = await Promise.all([
      loadForPeriod(db, day),
      loadForPeriod(db, week),
      loadRecentMatches(db, HOME_RECENT_MATCHES),
    ]);
    const todaySummary = periodSummary(today.matches, day);
    const todayFirst = rankByMetric(today.stats, today.names, 'totalPoints')[0];
    const top =
      todaySummary.matchCount > 0 && todayFirst && todayFirst.rank !== null
        ? { playerId: todayFirst.playerId, name: todayFirst.name, totalPoints: todayFirst.value }
        : null;
    const top3 = rankByMetric(thisWeek.stats, thisWeek.names, 'totalPoints')
      .filter((r) => r.rank !== null)
      .slice(0, HOME_WEEK_TOP);
    return c.json({
      today: { period: periodView(day, t), summary: todaySummary, top },
      week: { period: periodView(week, t), summary: periodSummary(thisWeek.matches, week), top3 },
      recentMatches: recent.map((m) => toMatchView(m, thisWeek.table, thisWeek.names)),
    });
  });
