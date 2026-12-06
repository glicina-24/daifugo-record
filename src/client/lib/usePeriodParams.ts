import { useSearchParams } from 'react-router';
import { type PeriodParams, readPeriod } from './periodQuery';

/** URL の期間を読み書きする（ほかのクエリは残す） */
export function usePeriodParams(): [PeriodParams, (p: PeriodParams) => void] {
  const [search, setSearch] = useSearchParams();
  const params = readPeriod(search);
  const set = (p: PeriodParams) => {
    const next = new URLSearchParams(search);
    if (p.period) next.set('period', p.period);
    else next.delete('period');
    if (p.date) next.set('date', p.date);
    else next.delete('date');
    setSearch(next);
  };
  return [params, set];
}
