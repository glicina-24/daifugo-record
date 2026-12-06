import { NavLink, Outlet, useLocation } from 'react-router';
import { useApp } from '../api/context';
import { readPeriod, withPeriod } from '../lib/periodQuery';

/** 画面の枠：上部の見出しと、下部の常設タブバー（03 方針2） */
export function Layout() {
  const { admin } = useApp();
  const location = useLocation();
  // 履歴・ランキングへは、いまの期間を引き継ぐ（03 方針5）
  const period = readPeriod(new URLSearchParams(location.search));
  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">大富豪記録</span>
        {admin && <span className="badge">管理者モード</span>}
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <nav className="tabbar" aria-label="メニュー">
        <NavLink to="/" end>
          ホーム
        </NavLink>
        <NavLink to={withPeriod('/matches', period)} end>
          履歴
        </NavLink>
        <NavLink to="/matches/new" className="tab-record">
          ＋記録
        </NavLink>
        <NavLink to={withPeriod('/rankings', period)}>ランキング</NavLink>
        <NavLink to="/more">その他</NavLink>
      </nav>
    </div>
  );
}
