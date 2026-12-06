import { Link } from 'react-router';
import type { MatchView } from '../api/types';
import { formatShortDateTime } from '../lib/format';

/** 対戦一覧の1行：日時・人数・1位の名前（03 4-5） */
export function MatchRow({ match }: { match: MatchView }) {
  const winners = match.results.filter((r) => r.rank === 1).map((r) => r.name);
  return (
    <li>
      <Link to={`/matches/${match.id}`} className="row-link">
        <span>{formatShortDateTime(match.playedAt)}</span>
        <span>{match.playerCount}人</span>
        <span className="grow">1位 {winners.join('・')}</span>
        <span aria-hidden="true">▶</span>
      </Link>
    </li>
  );
}
