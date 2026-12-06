import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { PinDialog } from '../components/PinDialog';
import { type Api, ApiRequestError, createApi } from './client';
import type { SessionResponse } from './types';

interface AppContextValue {
  api: Api;
  /** 管理者状態か（画面上部の「管理者モード」表示・編集ボタンの出し分け） */
  admin: boolean;
  refreshSession: () => Promise<void>;
  /** PIN 入力を出す（SC-11）。成功したら true */
  requestAdmin: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('AppProvider の外で使われました');
  return v;
}

/**
 * API の呼び出し口と管理者状態を配る。
 * 401 → 合言葉入力へ（戻り先付き）、403 ADMIN_REQUIRED → PIN 入力を重ねる（03 3-2、K-51）
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;
  const [admin, setAdmin] = useState(false);
  const [pinRequest, setPinRequest] = useState<{ resolve: (ok: boolean) => void; promise: Promise<boolean> } | null>(null);
  const pinRef = useRef(pinRequest);
  pinRef.current = pinRequest;

  const requestAdmin = useCallback(() => {
    if (pinRef.current) return pinRef.current.promise;
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>((r) => {
      resolve = r;
    });
    const req = { resolve, promise };
    pinRef.current = req;
    setPinRequest(req);
    return promise;
  }, []);

  const api = useMemo(
    () =>
      createApi({
        onUnauthorized: () => {
          const { pathname, search } = locationRef.current;
          if (pathname === '/login') return;
          setAdmin(false);
          navigate(`/login?next=${encodeURIComponent(pathname + search)}`, { replace: true });
        },
        requestAdmin,
      }),
    [navigate, requestAdmin],
  );

  const refreshSession = useCallback(async () => {
    try {
      setAdmin((await api.get<SessionResponse>('/api/session')).admin);
    } catch (e) {
      if (!(e instanceof ApiRequestError)) throw e;
      setAdmin(false);
    }
  }, [api]);

  useEffect(() => {
    if (location.pathname !== '/login') void refreshSession();
  }, [location.pathname, refreshSession]);

  const finishPin = (ok: boolean) => {
    const req = pinRef.current;
    pinRef.current = null;
    setPinRequest(null);
    if (ok) setAdmin(true);
    req?.resolve(ok);
  };

  return (
    <AppContext.Provider value={{ api, admin, refreshSession, requestAdmin }}>
      {children}
      {pinRequest && <PinDialog api={api} onSuccess={() => finishPin(true)} onCancel={() => finishPin(false)} />}
    </AppContext.Provider>
  );
}
