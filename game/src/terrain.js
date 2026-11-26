// Isla Bruma の地形: 解析的な島の形 + 値ノイズの丘陵。滑走路の帯は平坦な台地に均す。
// 高さ関数は純粋関数なので、物理（地面の高さ）と描画（格子メッシュ）が同じ地面を共有する。
import { RUNWAY, WORLD } from './config.js';
import { clamp, valueNoise } from './random.js';

const TERRAIN_SEED = 20261126;

/** 中心の平野マスク: 飛行場のある中心部は低く平らにし、外側だけが盛り上がる。 */
function plainMask(x, z) {
  const d = Math.hypot(x, z);
  const s = clamp((d - 200) / 420, 0, 1);
  return s * s * (3 - 2 * s);
}

/** 島の基本形: 中心の平野から外へ向けて盛り上がり、海岸で海面へ落ちる。 */
function islandBase(x, z) {
  const d = Math.hypot(x, z);
  const t = clamp(1 - d / (WORLD.islandRadius * 1.25), 0, 1);
  const dome = WORLD.terrainPeak * t * t * (3 - 2 * t) * 0.4;
  return dome * (0.05 + 0.95 * plainMask(x, z));
}

/** 丘陵: 2 オクターブの値ノイズ。中心の平野と海岸付近では弱める。 */
function hills(x, z) {
  const d = Math.hypot(x, z);
  const coast = clamp((d - 500) / 700, 0, 1) * 0.5 + 0.5;
  const n = valueNoise(x, z, 420, TERRAIN_SEED) * 46 + valueNoise(x, z, 150, TERRAIN_SEED + 7) * 13;
  return n * coast * (0.15 + 0.85 * plainMask(x, z));
}

/** 滑走路の帯の中かどうか（判定用: 帯の内側）。 */
export function onRunway(x, z) {
  return Math.abs(x) <= RUNWAY.halfWidth && Math.abs(z) <= RUNWAY.halfLength;
}

/** 地面の高さ（メートル）。海の上は海面 0、滑走路付近は台地の高さに均される。 */
export function terrainHeight(x, z) {
  let h = islandBase(x, z) + hills(x, z);
  if (h < 0) h = 0;
  // 滑走路の台地: 帯の内側は plateauHeight、外側へ向けて滑らかに戻す
  const dx = Math.max(0, Math.abs(x) - RUNWAY.halfWidth);
  const dz = Math.max(0, Math.abs(z) - RUNWAY.halfLength);
  const dist = Math.hypot(dx, dz);
  const blend = clamp(1 - dist / 190, 0, 1);
  const smooth = blend * blend * (3 - 2 * blend);
  h = h + (RUNWAY.plateauHeight - h) * smooth;
  // 進入路: 滑走路の延長線上は、緩い降下勾配より高くならないよう切り取る（両端とも）
  const over = Math.abs(z) - RUNWAY.halfLength;
  if (over > 0) {
    const cap = RUNWAY.plateauHeight + over * 0.075;
    const bx = clamp(1 - Math.max(0, Math.abs(x) - 60) / 150, 0, 1);
    if (h > cap) h = h + (cap - h) * bx;
  }
  return h;
}

/** 描画用の地形格子: 範囲 size メートルを cells 分割した頂点の高さ配列を返す。 */
export function buildTerrainGrid(size, cells) {
  const heights = new Float32Array((cells + 1) * (cells + 1));
  const step = (size * 2) / cells;
  for (let iz = 0; iz <= cells; iz += 1) {
    for (let ix = 0; ix <= cells; ix += 1) {
      heights[iz * (cells + 1) + ix] = terrainHeight(-size + ix * step, -size + iz * step);
    }
  }
  return { heights, size, cells, step };
}

/** 高さから地表の色を選ぶ（砂浜 → 草 → 岩 → 雪）。 */
export function terrainColor(height, slope) {
  if (height <= 1.2) return 'sand';
  if (slope > 0.85) return 'rock';
  if (height > 165) return 'snow';
  if (height > 88) return 'grassHigh';
  return 'grassLow';
}
