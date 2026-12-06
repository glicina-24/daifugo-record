import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { ERROR_MESSAGES } from '../../shared/validation/errors';
import { validatePassphraseChange } from '../../shared/validation/passphrase';
import { ApiRequestError } from '../api/client';
import { useApp } from '../api/context';
import { ConfirmDialog } from '../components/ConfirmDialog';

/** SC-13 合言葉変更（03 4-10）。変更すると本人を含め全員が再入力（K-12） */
export function PassphrasePage() {
  const { api } = useApp();
  const navigate = useNavigate();
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validatePassphraseChange(passphrase, confirmation);
    if (!result.ok) {
      setError(ERROR_MESSAGES[result.errors[0]?.code as keyof typeof ERROR_MESSAGES]);
      return;
    }
    setError(null);
    setConfirming(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await api.put('/api/admin/passphrase', { passphrase, confirmation });
      navigate('/login', { replace: true });
    } catch (e) {
      if (!(e instanceof ApiRequestError)) throw e;
      setError(e.message);
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <section>
      <h1>合言葉の変更</h1>
      <form onSubmit={onSubmit} className="card">
        <label>
          新しい合言葉
          <input type="password" autoComplete="new-password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
        </label>
        <label>
          新しい合言葉（確認）
          <input
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary wide">
          変更する
        </button>
      </form>
      {confirming && (
        <ConfirmDialog title="合言葉を変更しますか？" confirmLabel="変更する" busy={busy} onConfirm={save} onCancel={() => setConfirming(false)}>
          <p>変更すると、あなたを含む全員が新しい合言葉の入力を求められます。</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
