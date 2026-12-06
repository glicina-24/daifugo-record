import { type FormEvent, useState } from 'react';
import { validateName } from '../../shared/validation/player';
import { ERROR_MESSAGES } from '../../shared/validation/errors';
import { ApiRequestError } from '../api/client';
import { useApp } from '../api/context';
import type { Player } from '../api/types';

/** プレイヤー名の入力ダイアログ（登録・名前変更。03 4-8） */
export function PlayerNameDialog({
  title,
  initialName = '',
  submitLabel,
  submit,
  onDone,
  onCancel,
}: {
  title: string;
  initialName?: string;
  submitLabel: string;
  submit: (name: string) => Promise<Player>;
  onDone: (p: Player) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // 送信前に分かる誤りはその場で示す（07 方針1）
    if (!validateName(name).ok) {
      setError(ERROR_MESSAGES['E-P01']);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onDone(await submit(name));
    } catch (err) {
      if (!(err instanceof ApiRequestError)) throw err;
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="player-dialog-title">
      <form className="dialog" onSubmit={onSubmit}>
        <h2 id="player-dialog-title">{title}</h2>
        <label>
          名前
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onCancel}>
            やめる
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

/** 新しいプレイヤーを登録するダイアログ */
export function AddPlayerDialog({ onDone, onCancel }: { onDone: (p: Player) => void; onCancel: () => void }) {
  const { api } = useApp();
  return (
    <PlayerNameDialog
      title="新しいプレイヤー"
      submitLabel="追加"
      submit={async (name) => (await api.post<{ player: Player }>('/api/players', { name })).player}
      onDone={onDone}
      onCancel={onCancel}
    />
  );
}
