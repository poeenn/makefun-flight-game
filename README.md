# makefun-flight-game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/poeenn/makefun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/poeenn/makefun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Aurora Air Circuit — ブラウザで遊べるフライトゲーム。架空の島 Isla Bruma の飛行場から単発プロペラ機 Kestrel K-1 で離陸し、番号順に 8 つのリングをくぐって、滑走路へ着陸するまでの 1 ソーティを競う。描画は Canvas 2D 上の自作ソフトウェア 3D（地形・海・滑走路・PAPI・リング・機体）、計器は丸型ゲージ 6 種と警告灯、音は WebAudio の合成音で、外部ライブラリもネットワーク読み込みも使わない。

## 遊び方

前提条件: Node.js 22.18 以降とデスクトップブラウザ（Chrome など）。

操作:

```sh
node serve.ts
```

期待結果: `Aurora Air Circuit is on http://localhost:8080` と表示されるので、その URL をブラウザで開くとタイトル画面が出る。Enter でサーキット開始。

キー操作:

- 矢印キー: 操縦桿（ピッチとロール）。マウスのドラッグでも操縦できる
- Shift / Ctrl（または W / S）: スロットルの上げ下げ
- Space: ブレーキ（地上）
- G: ランディングギアの出し入れ
- F: フラップ
- C: コックピット視点とチェイス視点の切替
- P / Esc: 一時停止、R: 最初から

着陸は「滑走路の帯の中・方位・翼の水平・速度・降下率」の封入条件で判定され、外した項目は理由として表示される。燃料はスロットルに比例して減るので、寄り道は判断になる。

## テスト

前提条件: Node.js 22.18 以降。

```sh
node --test tests/game.test.js
```

期待結果: 物理・地形・リング通過・着陸判定のテストがすべて pass する。

## 提出プログラムについて

`main.ts` は提出用のプログラムで、`game/` と `screenshots/` を `/output` へコピーし、`vendor/makefun-game.ts` の `buildDossier` で `/output/dossier.json` を書く。ローカルでは `MAKEFUN_OUTPUT_DIR=out node main.ts` で代替できる。

スクリーンショットは `game/index.html?shot=takeoff|rings|chase|landing&seed=1` の決定的なステージングを実描画したもの（`shots.json` に一覧）。

---

Entered on [make.fun](https://make.fun/?ref=kahdv759&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards
