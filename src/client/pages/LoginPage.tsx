import { type FormEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ApiRequestError } from '../api/client';
import { useApp } from '../api/context';

/** 戻り先はアプリ内の URL だけ受け付ける */
function safeNext(next: string | null): string {
  return next?.startsWith('/') && !next.startsWith('//') ? next : '/';
}

/** SC-01 合言葉入力 */
export function LoginPage() {
  const { api } = useApp();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/session', { passphrase });
      navigate(safeNext(search.get('next')), { replace: true });
    } catch (err) {
      if (!(err instanceof ApiRequestError)) throw err;
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <h1>大富豪記録</h1>
      <form onSubmit={submit} className="card">
        <label>
          合言葉
          <input
            type="password"
            autoComplete="current-password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            autoFocus
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="primary wide" disabled={busy || passphrase === ''}>
          入る
        </button>
      </form>
    </main>
  );
}
