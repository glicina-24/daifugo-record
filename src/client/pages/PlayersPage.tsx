import { useState } from 'react';
import { Link } from 'react-router';
import { useApp } from '../api/context';
import type { Player, PlayersResponse } from '../api/types';
import { useApiData } from '../api/useApiData';
import { AddPlayerDialog, PlayerNameDialog } from '../components/AddPlayerDialog';
import { ErrorText } from '../components/ErrorText';

/** SC-09 プレイヤー一覧（03 4-8）：名前の順、登録・名前変更 */
export function PlayersPage() {
  const { api } = useApp();
  const { data, error, reload } = useApiData<PlayersResponse>('/api/players');
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Player | null>(null);
  const players = [...(data?.players ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ja'));

  return (
    <section>
      <h1>プレイヤー一覧</h1>
      <ErrorText error={error} />
      <button type="button" className="primary" onClick={() => setAdding(true)}>
        ＋ 追加
      </button>
      <ul className="list">
        {players.map((p) => (
          <li key={p.id} className="row">
            <Link to={`/players/${p.id}`} className="grow">
              {p.name}
            </Link>
            <button type="button" aria-label={`${p.name}の名前変更`} onClick={() => setRenaming(p)}>
              名前変更
            </button>
          </li>
        ))}
      </ul>
      {adding && (
        <AddPlayerDialog
          onCancel={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
      {renaming && (
        <PlayerNameDialog
          title="名前変更"
          initialName={renaming.name}
          submitLabel="変更"
          submit={async (name) => (await api.patch<{ player: Player }>(`/api/players/${renaming.id}`, { name })).player}
          onCancel={() => setRenaming(null)}
          onDone={() => {
            setRenaming(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
