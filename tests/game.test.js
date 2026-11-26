// Aurora Air Circuit のロジックテスト。DOM に触らないモジュールだけを対象にする。
// 実行: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { terrainHeight, onRunway, buildTerrainGrid } from '../game/src/terrain.js';
import { createPlane, stepPlane, forwardVector, EVENT_TOUCHDOWN } from '../game/src/flight.js';
import { buildCircuit, checkRingPass, judgeTouchdown, finalScore, createMission, ringScore, papiLights } from '../game/src/missions.js';
import { RUNWAY } from '../game/src/config.js';

const IDLE = { pitch: 0, roll: 0, throttleDelta: 0 };

test('滑走路の上は台地の高さに均されている', () => {
  assert.ok(Math.abs(terrainHeight(0, 0) - RUNWAY.plateauHeight) < 0.01);
  assert.ok(Math.abs(terrainHeight(5, -200) - RUNWAY.plateauHeight) < 0.01);
});

test('島の外は海面 0', () => {
  assert.equal(terrainHeight(4000, 4000), 0);
});

test('地形格子は決定的で有限な高さを返す', () => {
  const a = buildTerrainGrid(2000, 16);
  const b = buildTerrainGrid(2000, 16);
  assert.deepEqual([...a.heights], [...b.heights]);
  for (const h of a.heights) assert.ok(Number.isFinite(h) && h >= 0);
});

test('onRunway は帯の内外を正しく判定する', () => {
  assert.equal(onRunway(0, 0), true);
  assert.equal(onRunway(40, 0), false);
  assert.equal(onRunway(0, 500), false);
});

test('静止した機体はスロットルなしでは動かない', () => {
  const plane = createPlane();
  for (let i = 0; i < 120; i += 1) stepPlane(plane, IDLE, 1 / 60);
  assert.equal(plane.speed, 0);
  assert.equal(plane.onGround, true);
});

test('フルスロットルで加速し、離陸速度を超え、機首上げで離陸する', () => {
  const plane = createPlane();
  let tookOff = false;
  for (let i = 0; i < 60 * 40; i += 1) {
    const input = { pitch: plane.speed > 27 ? 0.8 : 0, roll: 0, throttleDelta: 1 };
    stepPlane(plane, input, 1 / 60);
    if (!plane.onGround) { tookOff = true; break; }
  }
  assert.equal(tookOff, true);
  assert.ok(plane.speed > 20);
});

test('燃料はスロットルで減り、尽きると推力を失う', () => {
  const plane = createPlane();
  plane.fuel = 0.05;
  for (let i = 0; i < 60 * 5; i += 1) stepPlane(plane, { pitch: 0, roll: 0, throttleDelta: 1 }, 1 / 60);
  assert.equal(plane.fuel, 0);
  assert.equal(plane.throttle, 0);
});

test('前方向ベクトル: 方位 0 は北、90 は東', () => {
  const n = forwardVector(0);
  assert.ok(Math.abs(n.fx) < 1e-9 && Math.abs(n.fz + 1) < 1e-9);
  const e = forwardVector(Math.PI / 2);
  assert.ok(Math.abs(e.fx - 1) < 1e-9 && Math.abs(e.fz) < 1e-9);
});

test('サーキットは 8 つのリングを決定的に作る', () => {
  const a = buildCircuit(7);
  const b = buildCircuit(7);
  assert.equal(a.length, 8);
  assert.deepEqual(a, b);
});

test('リングの中心を面に垂直に抜けると通過になる', () => {
  const ring = { x: 0, y: 100, z: 0, heading: 0, radius: 26 };
  const prev = { x: 0, y: 100, z: 10 };
  const next = { x: 0, y: 100, z: -10 };
  const result = checkRingPass(ring, prev, next);
  assert.equal(result.passed, true);
  assert.ok(result.precision > 0.99);
});

test('リングの外を抜けても、面を跨がなくても通過にならない', () => {
  const ring = { x: 0, y: 100, z: 0, heading: 0, radius: 26 };
  assert.equal(checkRingPass(ring, { x: 90, y: 100, z: 10 }, { x: 90, y: 100, z: -10 }).passed, false);
  assert.equal(checkRingPass(ring, { x: 0, y: 100, z: 30 }, { x: 0, y: 100, z: 10 }).passed, false);
});

test('着陸判定: 条件をすべて満たせば landed で perfect 判定も付く', () => {
  const snap = { x: 2, z: 0, headingDeg: 3, rollDeg: 2, speed: 22, sinkRate: 1.1, gearDown: true };
  const result = judgeTouchdown(snap);
  assert.equal(result.landed, true);
  assert.equal(result.perfect, true);
});

test('着陸判定: 外した項目は理由として返る', () => {
  const snap = { x: 90, z: 0, headingDeg: 40, rollDeg: 22, speed: 45, sinkRate: 7, gearDown: false };
  const result = judgeTouchdown(snap);
  assert.equal(result.landed, false);
  assert.ok(result.reasons.length >= 5);
});

test('逆向き（南向き）の着陸も方位誤差は小さい方で測る', () => {
  const snap = { x: 0, z: 0, headingDeg: 178, rollDeg: 0, speed: 22, sinkRate: 1, gearDown: true };
  assert.equal(judgeTouchdown(snap).landed, true);
});

test('スコアはリング点と着陸と残燃料の合計', () => {
  const mission = createMission(1);
  mission.ringPoints = 500;
  assert.equal(finalScore(mission, 'perfect', 50), 500 + 300 + 200);
  assert.equal(finalScore(mission, 'none', 0), 500);
});

test('リングの得点は精度で増える', () => {
  assert.ok(ringScore(1) > ringScore(0));
});

test('PAPI は高い進入で白が多く、低い進入で赤が多い', () => {
  const high = papiLights({ y: RUNWAY.plateauHeight + 300, z: RUNWAY.halfLength + 800 });
  const low = papiLights({ y: RUNWAY.plateauHeight + 12, z: RUNWAY.halfLength + 900 });
  assert.ok(high.filter((c) => c === 'white').length > low.filter((c) => c === 'white').length);
});

test('降下し続けるとタッチダウンイベントが返る', () => {
  const plane = createPlane();
  plane.onGround = false;
  plane.x = 0;
  plane.z = 0;
  plane.y = RUNWAY.plateauHeight + 30;
  plane.speed = 25;
  plane.pitch = -0.2;
  let event = 0;
  for (let i = 0; i < 60 * 10 && event === 0; i += 1) {
    event = stepPlane(plane, IDLE, 1 / 60);
  }
  assert.equal(event, EVENT_TOUCHDOWN);
});
