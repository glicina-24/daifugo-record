import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { TITLE_LABELS } from '../../shared/titles';
import { ApiRequestError } from '../api/client';
import { useApp } from '../api/context';
import type { MatchView } from '../api/types';
import { useApiData } from '../api/useApiData';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorText } from '../components/ErrorText';
import { formatDateTime, formatPoints } from '../lib/format';

/** SC-04 対戦詳細（03 4-3） */
export function MatchDetailPage() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { api } = useApp();
  const navigate = useNavigate();
  const { data, error } = useApiData<{ match: MatchView }>(`/api/matches/${id}`);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<ApiRequestError | null>(null);

  if (error) {
    return (
      <section>
        <ErrorText error={error} />
        <Link to="/matches">対戦履歴へ</Link>
      </section>
    );
  }
  if (!data) return <p className="muted">読み込み中…</p>;
  const m = data.match;

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/api/matches/${m.id}`);
      navigate('/matches', { replace: true });
    } catch (e) {
      if (!(e instanceof ApiRequestError)) throw e;
      setBusy(false);
      setConfirming(false);
      setDeleteError(e);
    }
  };

  return (
    <section>
      {search.get('created') && <p className="notice" role="status">登録しました</p>}
      {search.get('updated') && <p className="notice" role="status">保存しました</p>}
      <h1>対戦詳細</h1>
      <p>
        {formatDateTime(m.playedAt)}　{m.playerCount}人
      </p>
      <table className="results">
        <tbody>
          {m.results.map((r) => (
            <tr key={r.playerId}>
              <td>{r.rank}位</td>
              <td>
                <Link to={`/players/${r.playerId}`}>{r.name}</Link>
              </td>
              <td>{TITLE_LABELS[r.title]}</td>
              <td className="num">{formatPoints(r.points)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ErrorText error={deleteError} />
      <div className="actions">
        <Link to={`/matches/${m.id}/edit`} className="button">
          編集
        </Link>
        <button type="button" className="danger" onClick={() => setConfirming(true)}>
          削除
        </button>
      </div>
      <Link to={`/matches/new?from=${m.id}`} className="button primary wide">
        続けて記録（同じメンバー）
      </Link>
      {confirming && (
        <ConfirmDialog
          title="この対戦を削除しますか？"
          confirmLabel="削除する"
          danger
          busy={busy}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        >
          <p>{formatDateTime(m.playedAt)}</p>
          <ul className="plain">
            {m.results.map((r) => (
              <li key={r.playerId}>
                {r.rank}位 {r.name}
              </li>
            ))}
          </ul>
          <p className="error">削除すると元に戻せません。</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
