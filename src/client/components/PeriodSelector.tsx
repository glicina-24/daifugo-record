import type { PeriodType } from '../../shared/period';
import type { PeriodView } from '../api/types';
import type { PeriodParams } from '../lib/periodQuery';

const TYPES: [PeriodType, string][] = [
  ['day', '日'],
  ['week', '週'],
  ['month', '月'],
  ['year', '年'],
  ['all', '累計'],
];

/** 期間セレクター（03 4-1）。未来の期間へは進めない */
export function PeriodSelector({
  view,
  params,
  onChange,
}: {
  view: PeriodView | null;
  params: PeriodParams;
  onChange: (p: PeriodParams) => void;
}) {
  const current = view?.type ?? params.period ?? 'month';
  return (
    <div className="period">
      <div className="period-types" role="group" aria-label="期間の種類">
        {TYPES.map(([type, label]) => (
          <button
            key={type}
            type="button"
            aria-pressed={current === type}
            onClick={() => onChange({ period: type, date: params.date })}
          >
            {label}
          </button>
        ))}
      </div>
      {current !== 'all' && (
        <div className="period-nav">
          <button
            type="button"
            aria-label="前の期間"
            disabled={!view?.prevDate}
            onClick={() => view?.prevDate && onChange({ period: current, date: view.prevDate })}
          >
            ◀
          </button>
          <span className="period-label">{view?.label ?? ''}</span>
          <button
            type="button"
            aria-label="次の期間"
            disabled={!view?.nextDate}
            onClick={() => view?.nextDate && onChange({ period: current, date: view.nextDate })}
          >
            ▶
          </button>
        </div>
      )}
    </div>
  );
}
