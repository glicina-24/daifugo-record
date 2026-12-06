import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { calcMatchResults } from '../../shared/calc';
import { MAX_PLAYERS, MIN_PLAYERS, TITLE_LABELS } from '../../shared/titles';
import { ApiRequestError } from '../api/client';
import { useApp } from '../api/context';
import type { MatchView, Player, PlayersResponse, PointRulesResponse } from '../api/types';
import { AddPlayerDialog } from '../components/AddPlayerDialog';
import { ErrorText } from '../components/ErrorText';
import { formatPoints, fromDateTimeLocal, toDateTimeLocal } from '../lib/format';
import { type RankEntryState, canTie, emptyRankEntry, fromRanks, isComplete, pressTie, ranksOf, tap } from './rankEntry';

type Step = 1 | 2 | 3;

function newRequestKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** SC-03 対戦登録・編集（03 4-2）：参加者選択 → 上がった順にタップ → 確認 */
export function MatchEditorPage() {
  const { id } = useParams();
  const editId = id === undefined ? null : Number(id);
  const [search] = useSearchParams();
  const fromId = search.get('from');
  const { api } = useApp();
  const navigate = useNavigate();

  const [players, setPlayers] = useState<Player[] | null>(null);
  const [lastMatchPlayerIds, setLastMatchPlayerIds] = useState<number[]>([]);
  const [pointRules, setPointRules] = useState<Record<string, number[]> | null>(null);
  const [editing, setEditing] = useState<MatchView | null>(null);
  const [loadError, setLoadError] = useState<ApiRequestError | null>(null);

  const [step, setStep] = useState<Step>(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [entry, setEntry] = useState<RankEntryState>(emptyRankEntry);
  // 新規登録では画面を開いた時刻を初期値にする（03 4-2）
  const [playedAt, setPlayedAt] = useState(() => toDateTimeLocal(new Date().toISOString()));
  // 登録画面を開くたびに重複防止キーを作る（09 Q2、K-21）
  const [requestKey] = useState(newRequestKey);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<ApiRequestError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const startFrom = (m: MatchView) => {
    setEditing(m);
    setSelected(m.results.map((r) => r.playerId));
    setEntry(fromRanks(m.results));
    setPlayedAt(toDateTimeLocal(m.playedAt));
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [p, rules] = await Promise.all([
          api.get<PlayersResponse>('/api/players'),
          api.get<PointRulesResponse>('/api/point-rules'),
        ]);
        // 元の対戦（編集・続けて記録）も読み終えてから一度に表示する。
        // 先に表示すると、参加者0人の画面を一瞬操作できてしまう
        const sourceId = editId ?? (fromId !== null ? Number(fromId) : null);
        const source =
          sourceId !== null && Number.isInteger(sourceId)
            ? (await api.get<{ match: MatchView }>(`/api/matches/${sourceId}`)).match
            : null;
        if (cancelled) return;
        if (source && editId !== null) startFrom(source);
        else if (source) setSelected(source.results.map((r) => r.playerId));
        setPlayers(p.players);
        setLastMatchPlayerIds(p.lastMatchPlayerIds);
        setPointRules(rules.pointRules);
      } catch (e) {
        if (!(e instanceof ApiRequestError)) throw e;
        if (!cancelled) setLoadError(e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, editId, fromId]);

  const names = useMemo(() => new Map((players ?? []).map((p) => [p.id, p.name])), [players]);
  const recent = (players ?? []).filter((p) => p.lastPlayedAt !== null);
  const others = (players ?? []).filter((p) => p.lastPlayedAt === null);
  const countOk = selected.length >= MIN_PLAYERS && selected.length <= MAX_PLAYERS;

  const toggle = (playerId: number) => {
    setSelected((s) => (s.includes(playerId) ? s.filter((x) => x !== playerId) : [...s, playerId]));
  };

  const goToRanks = () => {
    // 参加者が変わったら順位を入れ直す（同じなら入力済みの順位を残す）
    const unchanged = entry.entries.length === selected.length && entry.entries.every((e) => selected.includes(e.playerId));
    if (!unchanged) setEntry(emptyRankEntry);
    setStep(2);
  };

  const results = ranksOf(entry);
  // 確認ステップの称号・ポイントは共通コード（C-01）で計算する（09 Q3）
  const preview =
    step === 3 && pointRules && selected.length > 0 && isComplete(entry, selected.length)
      ? calcMatchResults(results, Object.fromEntries(Object.entries(pointRules).map(([k, v]) => [Number(k), v])))
      : [];

  const save = async () => {
    const iso = fromDateTimeLocal(playedAt);
    setSaveError(null);
    setNotice(null);
    if (iso === null) {
      setSaveError(new ApiRequestError(400, [{ code: 'E-M05', field: 'playedAt', message: '対戦日時を入力してください' }]));
      return;
    }
    setBusy(true);
    const body = { playedAt: iso, participants: results };
    try {
      const { match } =
        editing === null
          ? await api.post<{ match: MatchView }>('/api/matches', { requestKey, ...body })
          : await api.put<{ match: MatchView }>(`/api/matches/${editing.id}`, { version: editing.version, ...body });
      navigate(`/matches/${match.id}?${editing === null ? 'created' : 'updated'}=1`, { replace: true });
    } catch (e) {
      if (!(e instanceof ApiRequestError)) throw e;
      setBusy(false);
      if (e.has('E-M06') && editing !== null) {
        // ほかの人が先に保存していた：最新の内容を表示する（07 3-2）
        const { match } = await api.get<{ match: MatchView }>(`/api/matches/${editing.id}`);
        startFrom(match);
        setStep(1);
        setNotice(e.message);
        return;
      }
      setSaveError(e);
    }
  };

  if (loadError) {
    return (
      <section>
        <ErrorText error={loadError} />
        <Link to="/matches">対戦履歴へ</Link>
      </section>
    );
  }
  if (!players || !pointRules) return <p className="muted">読み込み中…</p>;

  const stepLabels = ['参加者', '順位', '確認'];
  return (
    <section>
      <h1>{editing ? '対戦を編集' : '対戦を記録'}</h1>
      <ol className="steps" aria-label="進み具合">
        {stepLabels.map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? 'step' : undefined}>
            {i + 1} {label}
          </li>
        ))}
      </ol>
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}

      {step === 1 && (
        <div>
          <p>
            参加者を選ぶ（3〜8人）　<strong>選択中 {selected.length}人</strong>
          </p>
          <button type="button" disabled={lastMatchPlayerIds.length === 0} onClick={() => setSelected(lastMatchPlayerIds)}>
            前回と同じメンバー
          </button>
          {recent.length > 0 && <h2 className="sub">最近参加した順</h2>}
          <PlayerChecks players={recent} selected={selected} onToggle={toggle} />
          {others.length > 0 && <h2 className="sub">その他</h2>}
          <PlayerChecks players={others} selected={selected} onToggle={toggle} />
          <button type="button" onClick={() => setAdding(true)}>
            ＋ 新しいプレイヤーを追加
          </button>
          <div className="actions">
            <button type="button" className="primary" disabled={!countOk} onClick={goToRanks}>
              次へ
            </button>
          </div>
          {adding && (
            <AddPlayerDialog
              onCancel={() => setAdding(false)}
              onDone={(p) => {
                // 追加した人は選択状態にする（K-19）
                setPlayers((ps) => [...(ps ?? []), p]);
                setSelected((s) => [...s, p.id]);
                setAdding(false);
              }}
            />
          )}
        </div>
      )}

      {step === 2 && (
        <div>
          <p>上がった順にタップ</p>
          <ol className="ranks">
            {selected.map((_, i) => {
              const r = results[i];
              const tied = r !== undefined && results[i - 1]?.rank === r.rank;
              return (
                <li key={i}>
                  {r ? (
                    <>
                      <span className="rank">{r.rank}位</span> {names.get(r.playerId)}
                      {tied && <span className="muted">（同順位）</span>}
                    </>
                  ) : (
                    <span className="muted">{i + 1}位 ―</span>
                  )}
                </li>
              );
            })}
          </ol>
          <div className="chips" role="group" aria-label="参加者">
            {selected.map((pid) => {
              const placed = entry.entries.some((e) => e.playerId === pid);
              return (
                <button
                  key={pid}
                  type="button"
                  aria-pressed={placed}
                  onClick={() => setEntry((s) => tap(s, pid, selected))}
                >
                  {names.get(pid)}
                </button>
              );
            })}
          </div>
          <div className="actions">
            <button
              type="button"
              aria-pressed={entry.tieNext}
              disabled={!canTie(entry, selected)}
              onClick={() => setEntry((s) => pressTie(s, selected))}
            >
              同順位
            </button>
            <button type="button" onClick={() => setEntry(emptyRankEntry)}>
              やり直し
            </button>
          </div>
          <p className="muted small">
            「同順位」を押してから名前をタップすると、直前の人と同順位になります。最後の人が自動で入った後に押すと、最下位が同順位になります。
          </p>
          <div className="actions">
            <button type="button" onClick={() => setStep(1)}>
              戻る
            </button>
            <button type="button" className="primary" disabled={!isComplete(entry, selected.length)} onClick={() => setStep(3)}>
              次へ
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <label>
            対戦日時
            <input type="datetime-local" value={playedAt} onChange={(e) => setPlayedAt(e.target.value)} />
          </label>
          {saveError?.messageFor('playedAt') && <p className="error">{saveError.messageFor('playedAt')}</p>}
          <table className="results">
            <tbody>
              {preview.map((r) => (
                <tr key={r.playerId}>
                  <td>{r.rank}位</td>
                  <td>{names.get(r.playerId)}</td>
                  <td>{TITLE_LABELS[r.title]}</td>
                  <td className="num">{formatPoints(r.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">※ 称号・ポイントは現在の設定で計算</p>
          {saveError && !saveError.messageFor('playedAt') && <ErrorText error={saveError} />}
          <div className="actions">
            <button type="button" onClick={() => setStep(2)}>
              戻る
            </button>
            <button type="button" className="primary" disabled={busy} onClick={save}>
              {editing ? '保存する' : '登録する'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function PlayerChecks({
  players,
  selected,
  onToggle,
}: {
  players: Player[];
  selected: number[];
  onToggle: (id: number) => void;
}) {
  return (
    <div className="checks">
      {players.map((p) => (
        <label key={p.id} className="check">
          <input type="checkbox" checked={selected.includes(p.id)} onChange={() => onToggle(p.id)} />
          {p.name}
        </label>
      ))}
    </div>
  );
}
