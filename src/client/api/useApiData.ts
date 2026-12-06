import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError } from './client';
import { useApp } from './context';

/** GET の API を読み込む。path が変わると読み直す */
export function useApiData<T>(path: string | null) {
  const { api } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiRequestError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    setError(null);
    api.get<T>(path).then(
      (d) => {
        if (!cancelled) setData(d);
      },
      (e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiRequestError) setError(e);
        else throw e;
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api, path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, reload, setData };
}
