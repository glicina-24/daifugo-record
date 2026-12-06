import { Link } from 'react-router';
import type { HomeResponse } from '../api/types';
import { useApiData } from '../api/useApiData';
import { ErrorText } from '../components/ErrorText';
import { MatchRow } from '../components/MatchRow';
import { formatPoints } from '../lib/format';

/** SC-02 ホーム（03 4-4、K-20） */
export function HomePage() {
  const { data, error } = useApiData<HomeResponse>('/api/home');
  return (
    <section>
      <ErrorText error={error} />
      {data && (
        <>
          <div className="card summary">
            <p>
              今日 <strong>{data.today.summary.matchCount}戦</strong>　今週 <strong>{data.week.summary.matchCount}戦</strong>
            </p>
            {data.today.top && (
              <p>
                今日の首位 <Link to={`/players/${data.today.top.playerId}?period=day`}>{data.today.top.name}</Link>{' '}
                {formatPoints(data.today.top.totalPoints)}
              </p>
            )}
          </div>
          <div className="card">
            <h2>今週のランキング</h2>
            {data.week.top3.length === 0 ? (
              <p className="muted">今週の対戦はまだありません</p>
            ) : (
              <ol className="top3">
                {data.week.top3.map((r) => (
                  <li key={r.playerId}>
                    {r.rank} {r.name} {formatPoints(r.value)}
                  </li>
                ))}
              </ol>
            )}
            <Link to="/rankings?period=week">もっと見る</Link>
          </div>
          <div className="card">
            <h2>最近の対戦</h2>
            {data.recentMatches.length === 0 ? (
              <p className="muted">まだ対戦がありません</p>
            ) : (
              <ul className="list">
                {data.recentMatches.map((m) => (
                  <MatchRow key={m.id} match={m} />
                ))}
              </ul>
            )}
          </div>
          <Link to="/matches/new" className="button primary wide">
            ＋ 対戦を記録する
          </Link>
        </>
      )}
    </section>
  );
}
