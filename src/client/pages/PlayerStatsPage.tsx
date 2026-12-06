import { Link, useParams } from 'react-router';
import { TITLES, TITLE_LABELS } from '../../shared/titles';
import type { PlayerStatsResponse } from '../api/types';
import { useApiData } from '../api/useApiData';
import { ErrorText } from '../components/ErrorText';
import { PeriodSelector } from '../components/PeriodSelector';
import { formatAverage, formatPoints, formatRate, formatShortDateTime } from '../lib/format';
import { periodSearch } from '../lib/periodQuery';
import { usePeriodParams } from '../lib/usePeriodParams';

/** SC-07 個人成績（03 4-7） */
export function PlayerStatsPage() {
  const { id } = useParams();
  const [params, setParams] = usePeriodParams();
  const q = periodSearch(params);
  const { data, error } = useApiData<PlayerStatsResponse>(`/api/players/${id}/stats${q ? `?${q}` : ''}`);

  if (error) {
    return (
      <section>
        <ErrorText error={error} />
        <Link to="/players">プレイヤー一覧へ</Link>
      </section>
    );
  }
  const s = data?.stats;
  return (
    <section>
      <h1>{data ? `${data.player.name} の成績` : '個人成績'}</h1>
      <PeriodSelector view={data?.period ?? null} params={params} onChange={setParams} />
      {data && s && (
        <>
          <dl className="stats card">
            <dt>対戦数</dt>
            <dd>{s.matchCount}戦</dd>
            <dt>累計ポイント</dt>
            <dd>{formatPoints(s.totalPoints)}</dd>
            <dt>平均順位</dt>
            <dd>{formatAverage(s.averageRank)}</dd>
            <dt>優勝回数</dt>
            <dd>{s.winCount}回</dd>
            <dt>最長連続大富豪</dt>
            <dd>{s.maxDaifugoStreak}回</dd>
            <dt>最長連続大貧民</dt>
            <dd>{s.maxDaihinminStreak}回</dd>
            {data.period.type === 'all' && (
              <>
                <dt>現在の連続大富豪</dt>
                <dd>{s.currentDaifugoStreak}回</dd>
                <dt>現在の連続大貧民</dt>
                <dd>{s.currentDaihinminStreak}回</dd>
              </>
            )}
          </dl>
          <table className="card titles">
            <caption>称号</caption>
            <tbody>
              {TITLES.map((t) => (
                <tr key={t}>
                  <td>{TITLE_LABELS[t]}</td>
                  <td className="num">{s.titleCounts[t]}回</td>
                  <td className="num">{formatRate(s.titleRates[t])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>対戦ごとの称号</h2>
          {data.history.length === 0 ? (
            <p className="muted">この期間の対戦はありません</p>
          ) : (
            <ul className="list">
              {data.history.map((h) => (
                <li key={h.matchId}>
                  <Link to={`/matches/${h.matchId}`} className="row-link">
                    <span>{formatShortDateTime(h.playedAt)}</span>
                    <span>
                      {h.rank}位/{h.playerCount}人
                    </span>
                    <span className="grow">{TITLE_LABELS[h.title]}</span>
                    <span className="num">{formatPoints(h.points)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
