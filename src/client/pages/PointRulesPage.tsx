import { useState } from 'react';
import { validatePointRules } from '../../shared/validation/pointRules';
import { ERROR_MESSAGES } from '../../shared/validation/errors';
import { ApiRequestError } from '../api/client';
import { useApp } from '../api/context';
import type { PointRulesResponse } from '../api/types';
import { useApiData } from '../api/useApiData';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorText } from '../components/ErrorText';
import { formatDateTime, formatPoints } from '../lib/format';

/** SC-10 ポイント設定（03 4-9）：全員が閲覧、管理者は人数ごとに編集 */
export function PointRulesPage() {
  const { api, admin } = useApp();
  const { data, error, setData } = useApiData<PointRulesResponse>('/api/point-rules');
  const [editing, setEditing] = useState<{ n: number; values: string[] } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const startEdit = (n: number) => {
    setFormError(null);
    setEditing({ n, values: (data?.pointRules[String(n)] ?? []).map(String) });
  };

  const parsed = editing?.values.map((v) => (v.trim() === '' ? null : Number(v))) ?? [];

  const requestSave = () => {
    if (!editing) return;
    const result = validatePointRules(editing.n, parsed);
    if (!result.ok) {
      setFormError(ERROR_MESSAGES[result.errors[0]?.code as keyof typeof ERROR_MESSAGES]);
      return;
    }
    setFormError(null);
    setConfirming(true);
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      // 管理者状態が切れていれば PIN 入力が出て、成功後に自動で送り直す（K-51）。入力中の値は残る
      setData(await api.put<PointRulesResponse>(`/api/point-rules/${editing.n}`, { points: parsed }));
      setEditing(null);
    } catch (e) {
      if (!(e instanceof ApiRequestError)) throw e;
      setFormError(e.message);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <section>
      <h1>ポイント設定</h1>
      <ErrorText error={error} />
      {data && (
        <>
          {data.updatedAt && <p className="muted small">最終変更：{formatDateTime(data.updatedAt)}</p>}
          {Object.entries(data.pointRules).map(([n, points]) => (
            <div key={n} className="card">
              <h2>{n}人</h2>
              {editing?.n === Number(n) ? (
                <>
                  <div className="point-inputs">
                    {editing.values.map((v, i) => (
                      <label key={i}>
                        {i + 1}位
                        <input
                          type="number"
                          inputMode="numeric"
                          value={v}
                          onChange={(e) =>
                            setEditing({ ...editing, values: editing.values.map((x, j) => (j === i ? e.target.value : x)) })
                          }
                        />
                      </label>
                    ))}
                  </div>
                  {formError && <p className="error" role="alert">{formError}</p>}
                  <div className="actions">
                    <button type="button" onClick={() => setEditing(null)}>
                      やめる
                    </button>
                    <button type="button" className="primary" onClick={requestSave}>
                      保存
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>{points.map((p, i) => `${i + 1}位 ${formatPoints(p)}`).join('　')}</p>
                  {admin && editing === null && (
                    <button type="button" aria-label={`${n}人の配点を編集`} onClick={() => startEdit(Number(n))}>
                      編集
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </>
      )}
      {confirming && (
        <ConfirmDialog
          title="配点を変更しますか？"
          confirmLabel="変更する"
          busy={busy}
          onConfirm={save}
          onCancel={() => setConfirming(false)}
        >
          <p>過去すべての対戦のポイントが新しい配点で再計算されます。</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
