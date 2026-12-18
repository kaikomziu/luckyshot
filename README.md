# LUCKYSHOT

ガチャで武器を引いて戦う、ブラウザの FPS です。バージョン 0.5.0。

- ホーム画面で武器をロール（Common 1/2 〜 Singularity 1/1,000,000）。武器は銃・近接あわせて32種類。10回目ごとに運 ×2
- パーティ（招待コード）を組んで WebRTC で対戦。PvP（FFA）・協力 PvE（8ウェーブ）・BOT戦（強さ3段階）
- しゃがみ（C）・ダッシュ（Q）・エモート（1〜6）、スマホのタッチ操作に対応
- 試合でキルするとラックブースト（運 ×3 のロール）がもらえる

## 構成
- `index.html` / `css/style.css`
- `js/main.js` ホーム画面（ガチャ・所持品・パーティ）
- `js/gacha.js` レア度・武器の種類・保存（localStorage）
- `js/net.js` Supabase Realtime（パーティとシグナリング）＋ WebRTC メッシュ
- `js/game.js` three.js の FPS 本体。PvE の敵はリーダーが動かす

## 動かし方
静的ファイルなので、フォルダを HTTP で配信して開くだけです（例: `npx serve`）。

制作：かるわか ／ AI（Claude Code）で作成
