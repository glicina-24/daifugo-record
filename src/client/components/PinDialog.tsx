import { type FormEvent, useState } from 'react';
import { type Api, ApiRequestError } from '../api/client';

/** SC-11 管理者 PIN 入力。いまの画面に重ねて表示する */
export function PinDialog({ api, onSuccess, onCancel }: { api: Api; onSuccess: () => void; onCancel: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/admin/session', { pin });
      onSuccess();
    } catch (err) {
      if (!(err instanceof ApiRequestError)) throw err;
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="pin-title">
      <form className="dialog" onSubmit={submit}>
        <h2 id="pin-title">管理者PIN</h2>
        <p className="muted">管理者の操作にはPINが必要です。</p>
        <label>
          PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            autoFocus
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onCancel}>
            やめる
          </button>
          <button type="submit" className="primary" disabled={busy || pin === ''}>
            OK
          </button>
        </div>
      </form>
    </div>
  );
}
