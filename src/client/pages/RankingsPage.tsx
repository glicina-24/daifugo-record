import { Link, useSearchParams } from 'react-router';
import { RANKING_METRICS, type RankingMetric } from '../../shared/ranking';
import type { RankingsResponse } from '../api/types';
import { useApiData } from '../api/useApiData';
import { ErrorText } from '../components/ErrorText';
import { PeriodSelector } from '../components/PeriodSelector';
import { DASH, formatAverage, formatDateTime, formatPoints, formatRate } from '../lib/format';
import { periodSearch, withPeriod } from '../lib/periodQuery';
import { usePeriodParams } from '../lib/usePeriodParams';

const METRICS = Object.keys(RANKING_METRICS) as RankingMetric[];
const TAB_LABELS: Record<RankingMetric, string> = {
  totalPoints: 'ポイント',
  daifugoRate: '大富豪率',
  daihinminRate: '大貧民率',
  winCount: '優勝回数',
  averageRank: '平均順位',
  maxDaifugoStreak: '連続大富豪',
};

/** 指標ごとの値の表示（06 3章の丸め） */
export function formatMetric(metric: RankingMetric, v: number | null): string {
  if (v === null) return DASH;
  switch (metric) {
    case 'totalPoints':
      return formatPoints(v);
    case 'daifugoRate':
    case 'daihinminRate':
      return formatRate(v);
    case 'averageRank':
      return formatAverage(v);
    case 'winCount':
      return `${v}回`;
    case 'maxDaifugoStreak':
      return `${v}連続`;
  }
}

/** SC-06 ランキング（03 4-6） */
export function RankingsPage() {
  const [params, setParams] = usePeriodParams();
  const [search, setSearch] = useSearchParams();
  const raw = search.get('metric');
  const metric: RankingMetric = raw !== null && (METRICS as string[]).includes(raw) ? (raw as RankingMetric) : 'totalPoints';
  const q = periodSearch(params);
  const { data, error } = useApiData<RankingsResponse>(`/api/rankings${q ? `?${q}` : ''}`);

  const selectMetric = (m: RankingMetric) => {
    const next = new URLSearchParams(search);
    next.set('metric', m);
    setSearch(next);
  };

  return (
    <section>
      <h1>ランキング</h1>
      <PeriodSelector view={data?.period ?? null} params={params} onChange={setParams} />
      <ErrorText error={error} />
      {data && (
        <>
          <p className="card summary">
            この期間：<strong>{data.summary.matchCount}戦</strong>　参加 <strong>{data.summary.playerCount}人</strong>
          </p>
          <div className="tabs" role="tablist" aria-label="指標">
            {METRICS.map((m) => (
              <button key={m} type="button" role="tab" aria-selected={m === metric} onClick={() => selectMetric(m)}>
                {TAB_LABELS[m]}
              </button>
            ))}
          </div>
          {metric === 'totalPoints' && (
            <p className="muted small">
              現在の配点で計算しています
              {data.pointRulesUpdatedAt && `（最終変更：${formatDateTime(data.pointRulesUpdatedAt).slice(0, 10)}）`}
            </p>
          )}
          <table className="ranking" aria-label={`${RANKING_METRICS[metric].label}のランキング`}>
            <tbody>
              {data.rankings[metric].map((r) => (
                <tr key={r.playerId}>
                  <td className="num">{r.rank ?? DASH}</td>
                  <td>
                    <Link to={withPeriod(`/players/${r.playerId}`, params)}>{r.name}</Link>
                  </td>
                  <td className="num">{formatMetric(metric, r.value)}</td>
                  <td className="muted">({r.matchCount}戦)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
