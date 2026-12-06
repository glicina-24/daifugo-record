import { Link } from 'react-router';

/** SC-08 その他 */
export function MorePage() {
  return (
    <section>
      <h1>その他</h1>
      <ul className="list">
        <li>
          <Link to="/players" className="row-link">
            プレイヤー一覧
          </Link>
        </li>
        <li>
          <Link to="/point-rules" className="row-link">
            ポイント設定
          </Link>
        </li>
        <li>
          <Link to="/admin" className="row-link">
            管理者メニュー
          </Link>
        </li>
      </ul>
    </section>
  );
}
