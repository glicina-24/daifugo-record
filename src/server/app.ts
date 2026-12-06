import { Hono } from 'hono';
import { csrfGuard } from './http/csrf';
import { ApiError, errorBody } from './http/errors';
import { cookieWriter, requireAuth } from './http/session';
import { serveClient } from './http/static';
import { matchRoutes } from './routes/matches';
import { playerRoutes } from './routes/players';
import { pointRuleRoutes } from './routes/pointRules';
import { loginRoute, sessionRoutes } from './routes/session';
import { viewRoutes } from './routes/views';
import type { AppDeps, AppEnv } from './types';

/** API のアプリを組み立てる（09 4章）。DB・設定・時刻は外から渡す */
export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();

  app.use('/api/*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });
  app.use('/api/*', cookieWriter);
  app.use('/api/*', csrfGuard);

  app.route('/', loginRoute);
  app.use('/api/*', requireAuth);
  app.route('/', sessionRoutes);
  app.route('/', playerRoutes);
  app.route('/', matchRoutes);
  app.route('/', pointRuleRoutes);
  app.route('/', viewRoutes);
  if (deps.clientDir !== undefined) app.use('*', serveClient(deps.clientDir));

  app.notFound((c) => c.json(errorBody([{ code: 'NOT_FOUND' }]), 404));
  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json(errorBody(err.errors), err.status);
    // 原因はログに出す。要求の中身（合言葉・PIN・Cookie）は出さない
    console.error(`[${c.req.method} ${c.req.path}]`, err);
    return c.json(errorBody([{ code: 'E-X01' }]), 500);
  });
  return app;
}

export type App = ReturnType<typeof createApp>;
