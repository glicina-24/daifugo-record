/**
 * 「上がった順にタップ」の順位入力（03 4-2、K-16）。
 * 上がった人から順に名前をタップする。残りが1人になったら、その人を自動で最下位に入れる。
 * 同順位は「同順位」ボタンで入れる：
 * - 残りがいる間：押してから次にタップした人を、直前の人と同順位にする
 * - 最後の人が自動で入った後：その人を直前の人と同順位にする（最下位の同順位）
 * 規則違反の順位は作れない（02 M-01 の順位の規則を常に満たす）。
 */
export interface RankEntry {
  playerId: number;
  /** 直前の人と同順位か */
  tied: boolean;
  /** 残り1人として自動で入ったか */
  auto: boolean;
}

export interface RankEntryState {
  entries: readonly RankEntry[];
  /** 次にタップする人を直前の人と同順位にする */
  tieNext: boolean;
}

export const emptyRankEntry: RankEntryState = { entries: [], tieNext: false };

/** 上がった順の各人の順位（同順位は前の人と同じ、次は飛ばす） */
export function ranksOf(state: RankEntryState): { playerId: number; rank: number }[] {
  const result: { playerId: number; rank: number }[] = [];
  state.entries.forEach((e, i) => {
    const prev = result[i - 1];
    result.push({ playerId: e.playerId, rank: e.tied && prev ? prev.rank : i + 1 });
  });
  return result;
}

function remainingCount(state: RankEntryState, participantIds: readonly number[]) {
  return participantIds.filter((id) => !state.entries.some((e) => e.playerId === id)).length;
}

/**
 * 名前をタップする。まだなら次の順位に入れる。入っている人をもう一度タップすると取り消す
 * （自動で入った最下位の人も外す。先頭になった人の同順位は外す）。
 */
export function tap(state: RankEntryState, playerId: number, participantIds: readonly number[]): RankEntryState {
  if (state.entries.some((e) => e.playerId === playerId)) {
    const entries = state.entries
      .filter((e) => e.playerId !== playerId && !e.auto)
      .map((e, i) => (i === 0 ? { ...e, tied: false } : e));
    return { entries, tieNext: false };
  }
  const entries: RankEntry[] = [
    ...state.entries,
    { playerId, tied: state.tieNext && state.entries.length > 0, auto: false },
  ];
  const remaining = participantIds.filter((id) => !entries.some((e) => e.playerId === id));
  if (remaining.length === 1) entries.push({ playerId: remaining[0] as number, tied: false, auto: true });
  return { entries, tieNext: false };
}

/** 「同順位」ボタンを押せるか */
export function canTie(state: RankEntryState, participantIds: readonly number[]): boolean {
  const last = state.entries[state.entries.length - 1];
  if (remainingCount(state, participantIds) > 0) return state.entries.length >= 1;
  return last !== undefined && last.auto && !last.tied && state.entries.length >= 2;
}

/** 「同順位」ボタン */
export function pressTie(state: RankEntryState, participantIds: readonly number[]): RankEntryState {
  if (!canTie(state, participantIds)) return state;
  if (remainingCount(state, participantIds) > 0) return { ...state, tieNext: !state.tieNext };
  return {
    entries: state.entries.map((e, i) => (i === state.entries.length - 1 ? { ...e, tied: true } : e)),
    tieNext: false,
  };
}

/** 全員の順位が埋まったか */
export function isComplete(state: RankEntryState, participantCount: number): boolean {
  return state.entries.length === participantCount;
}

/** 保存済みの順位から始める（編集モード） */
export function fromRanks(results: readonly { playerId: number; rank: number }[]): RankEntryState {
  const sorted = [...results].sort((a, b) => a.rank - b.rank);
  return {
    entries: sorted.map((r, i) => ({ playerId: r.playerId, tied: i > 0 && sorted[i - 1]?.rank === r.rank, auto: false })),
    tieNext: false,
  };
}
