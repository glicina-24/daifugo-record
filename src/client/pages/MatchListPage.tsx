import type { MatchView, PeriodView } from '../api/types';
import { useApiData } from '../api/useApiData';
import { ErrorText } from '../components/ErrorText';
import { MatchRow } from '../components/MatchRow';
import { PeriodSelector } from '../components/PeriodSelector';
import { periodSearch } from '../lib/periodQuery';
import { usePeriodParams } from '../lib/usePeriodParams';

/** SC-05 対戦履歴（03 4-5） */
export function MatchListPage() {
  const [params, setParams] = usePeriodParams();
  const q = periodSearch(params);
  const { data, error } = useApiData<{ period: PeriodView; matches: MatchView[] }>(`/api/matches${q ? `?${q}` : ''}`);
  return (
    <section>
      <h1>対戦履歴</h1>
      <PeriodSelector view={data?.period ?? null} params={params} onChange={setParams} />
      <ErrorText error={error} />
      {data &&
        (data.matches.length === 0 ? (
          <p className="muted">この期間の対戦はありません</p>
        ) : (
          <ul className="list">
            {data.matches.map((m) => (
              <MatchRow key={m.id} match={m} />
            ))}
          </ul>
        ))}
    </section>
  );
}
