// Aurora Air Circuit の提出プログラム (Node 22、標準ライブラリのみ)。
// リポジトリの game/ (ブラウザでそのまま遊べる静的ファイル) と screenshots/ を /output へコピーし、
// vendor/makefun-game.ts の buildDossier で /output/dossier.json を書く。これが審査の入力になる。
// ローカル確認: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// 遊ぶとき: node serve.ts を起動して http://localhost:8080 を開く。

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// ゲートの上限に合わせた dossier 生成（上限を超える入力はゲートが弾く値そのもの）。
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
