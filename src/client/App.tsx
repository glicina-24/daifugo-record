import { Outlet, RouterProvider, type RouteObject } from 'react-router';
import { AppProvider } from './api/context';
import { Layout } from './components/Layout';
import { AdminMenuPage } from './pages/AdminMenuPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MatchDetailPage } from './pages/MatchDetailPage';
import { MatchEditorPage } from './pages/MatchEditorPage';
import { MatchListPage } from './pages/MatchListPage';
import { MorePage } from './pages/MorePage';
import { PassphrasePage } from './pages/PassphrasePage';
import { PlayerStatsPage } from './pages/PlayerStatsPage';
import { PlayersPage } from './pages/PlayersPage';
import { PointRulesPage } from './pages/PointRulesPage';
import { RankingsPage } from './pages/RankingsPage';

function Root() {
  return (
    <AppProvider>
      <Outlet />
    </AppProvider>
  );
}

function NotFoundPage() {
  return <p>ページが見つかりません。</p>;
}

/** 画面の一覧と URL（03 2章「画面の URL」） */
export const routes: RouteObject[] = [
  {
    element: <Root />,
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: <Layout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: '/matches', element: <MatchListPage /> },
          { path: '/matches/new', element: <MatchEditorPage key="new" /> },
          { path: '/matches/:id', element: <MatchDetailPage /> },
          { path: '/matches/:id/edit', element: <MatchEditorPage key="edit" /> },
          { path: '/rankings', element: <RankingsPage /> },
          { path: '/players', element: <PlayersPage /> },
          { path: '/players/:id', element: <PlayerStatsPage /> },
          { path: '/point-rules', element: <PointRulesPage /> },
          { path: '/more', element: <MorePage /> },
          { path: '/admin', element: <AdminMenuPage /> },
          { path: '/admin/passphrase', element: <PassphrasePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

export function App({ router }: { router: Parameters<typeof RouterProvider>[0]['router'] }) {
  return <RouterProvider router={router} />;
}
