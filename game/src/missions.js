// ミッションの進行: リング列の生成と通過判定、着陸の封入判定、スコア計算。
// 判定はすべて純粋関数で、描画や入力から切り離してテストできるようにしてある。
import { CIRCUIT, LANDING, RUNWAY } from './config.js';
import { clamp, createRandom, degToRad, radToDeg, wrapAngle } from './random.js';
import { onRunway } from './terrain.js';

/**
 * リング列を決定的に作る。滑走路の北に離陸して左回りのサーキットを描き、
 * 最後のリングの先で滑走路へ戻れる配置にする。各リングは { x, y, z, heading } で、
 * heading はリング面の法線（= 通過すべき向き）。
 */
export function buildCircuit(seed) {
  const random = createRandom(seed);
  const rings = [];
  const layout = [
    { x: -60, y: 150, z: -760, headingDeg: 0 },
    { x: -520, y: 210, z: -1180, headingDeg: -38 },
    { x: -1080, y: 260, z: -880, headingDeg: -95 },
    { x: -1180, y: 220, z: -180, headingDeg: -140 },
    { x: -760, y: 300, z: 420, headingDeg: 175 },
    { x: -60, y: 240, z: 620, headingDeg: 150 },
    { x: 620, y: 190, z: 260, headingDeg: 95 },
    { x: 420, y: 150, z: -420, headingDeg: 40 },
  ];
  for (const spot of layout) {
    rings.push({
      x: spot.x + (random() - 0.5) * 30,
      y: spot.y + (random() - 0.5) * 16,
      z: spot.z + (random() - 0.5) * 30,
      heading: degToRad(spot.headingDeg),
      radius: CIRCUIT.ringRadius,
    });
  }
  return rings;
}

/** ミッションの進行状態。 */
export function createMission(seed) {
  return {
    rings: buildCircuit(seed),
    nextRing: 0,
    ringPoints: 0,
    passed: [],
    finished: false,
    startedAt: 0,
  };
}

/**
 * リング通過の判定: 前ステップと今ステップでリング面を跨ぎ、面内での距離が半径以内なら通過。
 * 戻り値は { passed, precision(0..1) } 。precision は中心に近いほど高い。
 */
export function checkRingPass(ring, prev, next) {
  const nx = Math.sin(ring.heading);
  const nz = -Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const dNext = (next.x - ring.x) * nx + (next.z - ring.z) * nz;
  if (dPrev === dNext || Math.sign(dPrev) === Math.sign(dNext)) {
    return { passed: false, precision: 0 };
  }
  const t = dPrev / (dPrev - dNext);
  const crossX = prev.x + (next.x - prev.x) * t;
  const crossY = prev.y + (next.y - prev.y) * t;
  const crossZ = prev.z + (next.z - prev.z) * t;
  const dist = Math.hypot(crossX - ring.x, crossY - ring.y, crossZ - ring.z);
  if (dist > ring.radius) return { passed: false, precision: 0 };
  return { passed: true, precision: 1 - dist / ring.radius };
}

/** リングを 1 つ通過したときの得点。 */
export function ringScore(precision) {
  return CIRCUIT.ringBasePoints + Math.round(CIRCUIT.ringPrecisionBonus * clamp(precision, 0, 1));
}

/**
 * 着陸の封入判定。タッチダウンの記録を受け取り、満たした項目と外した理由を返す。
 * すべて満たせば landed、外せば理由付きで crashed（激しい場合）か rough（惜しい場合）。
 */
export function judgeTouchdown(snap) {
  const reasons = [];
  if (!snap.gearDown) reasons.push('gear was up');
  if (!onRunway(snap.x, snap.z)) reasons.push('outside the runway strip');
  const headingErr = Math.abs(wrapAngle(degToRad(snap.headingDeg)));
  const headingErrReverse = Math.abs(Math.abs(headingErr) - Math.PI);
  const bestHeadingErr = Math.min(radToDeg(headingErr), radToDeg(headingErrReverse));
  if (bestHeadingErr > LANDING.maxHeadingErrorDeg) reasons.push(`heading off by ${Math.round(bestHeadingErr)} degrees`);
  if (snap.rollDeg > LANDING.maxRollDeg) reasons.push('a wing was too low');
  if (snap.speed > LANDING.maxTouchdownSpeed) reasons.push(`too fast at ${Math.round(snap.speed * 1.944)} kt`);
  if (snap.sinkRate > LANDING.maxSinkRate) reasons.push(`came down too hard at ${snap.sinkRate.toFixed(1)} m/s`);
  const landed = reasons.length === 0;
  const perfect = landed
    && snap.sinkRate <= LANDING.perfectSinkRate
    && snap.speed <= LANDING.perfectSpeed
    && Math.abs(snap.x) <= LANDING.perfectCenterline;
  return { landed, perfect, reasons, headingErrorDeg: bestHeadingErr };
}

/** 最終スコア: リング点 + 着陸ボーナス + 残燃料ボーナス。 */
export function finalScore(mission, landingGrade, fuelLeft) {
  let score = mission.ringPoints;
  if (landingGrade === 'perfect') score += CIRCUIT.landingBonus;
  else if (landingGrade === 'good') score += Math.round(CIRCUIT.landingBonus * 0.5);
  score += Math.round(Math.max(0, fuelLeft) * CIRCUIT.fuelBonusPerUnit);
  return score;
}

/** 滑走路の進入端（南端）からのグライドパス角に対する PAPI の色（4 灯）。 */
export function papiLights(plane) {
  const thresholdZ = RUNWAY.halfLength;
  const distToThreshold = Math.max(1, plane.z - thresholdZ);
  const heightAbove = plane.y - RUNWAY.plateauHeight;
  const glideDeg = radToDeg(Math.atan2(heightAbove, distToThreshold));
  // 3 度が適正。高いほど白が増え、低いほど赤が増える
  const whites = clamp(Math.round((glideDeg - 1.2) / 1.1), 0, 4);
  return [0, 1, 2, 3].map((i) => (i < whites ? 'white' : 'red'));
}
