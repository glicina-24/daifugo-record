import { afterEach, expect, test, vi } from 'vitest';
import { createDb } from './client';

afterEach(() => {
  vi.restoreAllMocks();
});

test('待機中の接続のエラーでプロセスを落とさない（ログに出すだけ）', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { pool } = createDb('postgres://user:pass@127.0.0.1:1/none');
  expect(() => pool.emit('error', new Error('Connection terminated unexpectedly'))).not.toThrow();
  expect(log).toHaveBeenCalled();
  await pool.end();
});
