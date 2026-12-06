import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApp } from '../api/context';
import type { SessionResponse } from '../api/types';

/** SC-12 管理者メニュー（03 4-10）。管理者でなければ PIN 入力（SC-11）を重ねる */
export function AdminMenuPage() {
  const { api, requestAdmin, refreshSession } = useApp();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await api.get<SessionResponse>('/api/session');
      if (cancelled) return;
      if (session.admin || (await requestAdmin())) {
        if (!cancelled) setReady(true);
      } else if (!cancelled) {
        navigate('/more', { replace: true });
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [api, requestAdmin, navigate]);

  const leave = async () => {
    await api.delete('/api/admin/session');
    await refreshSession();
    navigate('/more');
  };

  if (!ready) return <p className="muted">確認中…</p>;
  return (
    <section>
      <h1>管理者メニュー</h1>
      <ul className="list">
        <li>
          <Link to="/point-rules" className="row-link">
            ポイント設定の編集
          </Link>
        </li>
        <li>
          <Link to="/admin/passphrase" className="row-link">
            合言葉の変更
          </Link>
        </li>
      </ul>
      <button type="button" className="wide" onClick={leave}>
        管理者モードを終了
      </button>
    </section>
  );
}
