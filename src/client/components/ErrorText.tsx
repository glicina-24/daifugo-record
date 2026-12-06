import type { ApiRequestError } from '../api/client';

/** エラーメッセージ（項目に付かないもの）。認証まわりは画面が移るので出さない */
export function ErrorText({ error }: { error: ApiRequestError | null }) {
  if (!error || error.has('AUTH_REQUIRED')) return null;
  return (
    <p className="error" role="alert">
      {error.errors[0]?.message}
    </p>
  );
}
