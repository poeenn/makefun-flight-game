// 自作のソフトウェア 3D 描画: Canvas 2D に多角形を投影し、奥から手前へフラットシェーディングで塗る。
// 地形・海・滑走路・リング・機体（チェイス時）をすべて同じ投影で描くので、視点を変えても世界は一貫する。
import { PALETTE, RUNWAY } from './config.js';
import { clamp, degToRad } from './random.js';
import { buildTerrainGrid, terrainColor } from './terrain.js';
import { forwardVector } from './flight.js';
import { papiLights } from './missions.js';

const GRID = buildTerrainGrid(2100, 56);
const SUN_DIR = normalize3(-0.45, 0.62, -0.64);

function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((n & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

/** カメラ: 位置と方位・ピッチ・ロールから右/上/前ベクトルを作る。 */
export function makeCamera(plane, view, width, height) {
  const { fx, fz } = forwardVector(plane.heading);
  let cx;
  let cy;
  let cz;
  let pitch = plane.pitch;
  if (view === 'chase') {
    cx = plane.x - fx * 26;
    cz = plane.z - fz * 26;
    cy = plane.y + 9;
    pitch = plane.pitch * 0.55 - degToRad(4);
  } else {
    cx = plane.x + fx * 2.2;
    cz = plane.z + fz * 2.2;
    cy = plane.y + 1.6;
  }
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const fwd = { x: fx * cp, y: sp, z: fz * cp };
  // 右ベクトルは方位から（ロールで回す）
  const rightBase = { x: Math.cos(plane.heading), y: 0, z: Math.sin(plane.heading) };
  const upBase = {
    x: -fx * sp,
    y: cp,
    z: -fz * sp,
  };
  const cr = Math.cos(plane.roll);
  const sr = Math.sin(plane.roll);
  const right = {
    x: rightBase.x * cr - upBase.x * sr,
    y: rightBase.y * cr - upBase.y * sr,
    z: rightBase.z * cr - upBase.z * sr,
  };
  const up = {
    x: rightBase.x * sr + upBase.x * cr,
    y: rightBase.y * sr + upBase.y * cr,
    z: rightBase.z * sr + upBase.z * cr,
  };
  return {
    x: cx,
    y: cy,
    z: cz,
    fwd,
    right,
    up,
    focal: (height * 0.5) / Math.tan(degToRad(34)),
    width,
    height,
  };
}

/** ワールド座標をカメラ座標へ。戻り値は { x: 右, y: 上, z: 前 } 。 */
function toCamera(cam, px, py, pz) {
  const dx = px - cam.x;
  const dy = py - cam.y;
  const dz = pz - cam.z;
  return {
    x: dx * cam.right.x + dy * cam.right.y + dz * cam.right.z,
    y: dx * cam.up.x + dy * cam.up.y + dz * cam.up.z,
    z: dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z,
  };
}

/** カメラ座標を画面へ。前方にない点は null。 */
function project(cam, p) {
  if (p.z < 1.2) return null;
  const s = cam.focal / p.z;
  return { x: cam.width / 2 + p.x * s, y: cam.height / 2 - p.y * s, scale: s, depth: p.z };
}

const faces = [];

/** カメラ空間の多角形をニアプレーン (z >= 1.2) で切り取る (Sutherland–Hodgman)。 */
function clipNearPlane(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const aIn = a.z >= 1.2;
    const bIn = b.z >= 1.2;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (1.2 - a.z) / (b.z - a.z);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: 1.2 });
    }
  }
  return out;
}

/** 四角形の面をキューに入れる（頂点はワールド座標、奥行きで並べ替えてから塗る）。 */
function queueQuad(cam, pts, color, light) {
  const camPts = clipNearPlane(pts.map((p) => toCamera(cam, p.x, p.y, p.z)));
  if (camPts.length < 3) return;
  const depth = camPts.reduce((sum, p) => sum + p.z, 0) / camPts.length;
  faces.push({ camPts, color: shade(color, light), depth });
}

function flushFaces(ctx, cam) {
  faces.sort((a, b) => b.depth - a.depth);
  for (const face of faces) {
    const pts = face.camPts.map((p) => project(cam, p));
    if (pts.some((p) => p === null)) continue;
    ctx.fillStyle = face.color;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  }
  faces.length = 0;
}

function faceLight(ax, ay, az, bx, by, bz, cx, cy, cz) {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;
  const n = normalize3(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  const d = Math.abs(n.x * SUN_DIR.x + n.y * SUN_DIR.y + n.z * SUN_DIR.z);
  return 0.45 + 0.55 * d;
}

function drawSky(ctx, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, cam.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, '#7fa8c4');
  grad.addColorStop(0.78, PALETTE.skyHorizon);
  grad.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cam.width, cam.height);
  // 太陽
  const sun = project(cam, toCamera(cam, cam.x + SUN_DIR.x * 4000, cam.y + SUN_DIR.y * 4000, cam.z + SUN_DIR.z * 4000));
  if (sun) {
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSea(ctx, cam) {
  const y = 0;
  const pts = [
    { x: cam.x - 6000, y, z: cam.z - 6000 },
    { x: cam.x + 6000, y, z: cam.z - 6000 },
    { x: cam.x + 6000, y, z: cam.z + 6000 },
    { x: cam.x - 6000, y, z: cam.z + 6000 },
  ];
  const dist = Math.hypot(cam.x, cam.z);
  queueQuad(cam, pts, dist > 1400 ? PALETTE.sea : PALETTE.seaFar, 0.92);
}

function drawTerrain(ctx, cam) {
  const { heights, size, cells, step } = GRID;
  const row = cells + 1;
  for (let iz = 0; iz < cells; iz += 1) {
    for (let ix = 0; ix < cells; ix += 1) {
      const x0 = -size + ix * step;
      const z0 = -size + iz * step;
      const cx = x0 + step / 2;
      const cz = z0 + step / 2;
      const camDist = Math.hypot(cx - cam.x, cz - cam.z);
      if (camDist > 3400) continue;
      const h00 = heights[iz * row + ix];
      const h10 = heights[iz * row + ix + 1];
      const h01 = heights[(iz + 1) * row + ix];
      const h11 = heights[(iz + 1) * row + ix + 1];
      const avg = (h00 + h10 + h01 + h11) / 4;
      if (avg <= 0.05 && camDist > 60) continue; // 海面下のセルは海に任せる
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      const key = terrainColor(avg, slope);
      const color = key === 'sand' ? PALETTE.sand
        : key === 'rock' ? PALETTE.rock
          : key === 'snow' ? PALETTE.snow
            : key === 'grassHigh' ? PALETTE.grassHigh : PALETTE.grassLow;
      const light = faceLight(x0, h00, z0, x0 + step, h10, z0, x0, h01, z0 + step);
      queueQuad(cam, [
        { x: x0, y: h00, z: z0 },
        { x: x0 + step, y: h10, z: z0 },
        { x: x0 + step, y: h11, z: z0 + step },
        { x: x0, y: h01, z: z0 + step },
      ], color, light);
    }
  }
}

function drawRunway(ctx, cam, plane) {
  const y = RUNWAY.plateauHeight + 0.25;
  const w = RUNWAY.halfWidth;
  const l = RUNWAY.halfLength;
  queueQuad(cam, [
    { x: -w, y, z: -l }, { x: w, y, z: -l }, { x: w, y, z: l }, { x: -w, y, z: l },
  ], PALETTE.runway, 1);
  // センターラインの破線
  for (let z = -l + 24; z < l - 10; z += 44) {
    queueQuad(cam, [
      { x: -0.7, y: y + 0.05, z }, { x: 0.7, y: y + 0.05, z }, { x: 0.7, y: y + 0.05, z: z + 20 }, { x: -0.7, y: y + 0.05, z: z + 20 },
    ], PALETTE.runwayMark, 1);
  }
  // 両端のスレッショルド帯
  for (const end of [-l, l]) {
    const dir = end < 0 ? 1 : -1;
    for (let i = -3; i <= 3; i += 1) {
      if (i === 0) continue;
      queueQuad(cam, [
        { x: i * 3.4 - 1.1, y: y + 0.05, z: end }, { x: i * 3.4 + 1.1, y: y + 0.05, z: end },
        { x: i * 3.4 + 1.1, y: y + 0.05, z: end + dir * 16 }, { x: i * 3.4 - 1.1, y: y + 0.05, z: end + dir * 16 },
      ], PALETTE.runwayMark, 1);
    }
  }
  flushFaces(ctx, cam);
  // PAPI: 進入端（南端）の左に 4 灯
  const lights = papiLights(plane);
  lights.forEach((colorName, i) => {
    const p = project(cam, toCamera(cam, -RUNWAY.halfWidth - 8, RUNWAY.plateauHeight + 1.2, RUNWAY.halfLength - i * 5));
    if (!p) return;
    ctx.fillStyle = colorName === 'white' ? '#ffffff' : '#ff4040';
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(p.scale * 0.55, 1.4, 5), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawRing(ctx, cam, ring, color, pulse) {
  const nx = Math.sin(ring.heading);
  const nz = -Math.cos(ring.heading);
  // リング面内の直交ベクトル
  const ux = nz;
  const uz = -nx;
  const segments = 28;
  ctx.strokeStyle = color;
  let prev = null;
  let started = false;
  ctx.beginPath();
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const px = ring.x + ux * Math.cos(a) * ring.radius;
    const pz = ring.z + uz * Math.cos(a) * ring.radius;
    const py = ring.y + Math.sin(a) * ring.radius;
    const p = project(cam, toCamera(cam, px, py, pz));
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
    prev = p;
  }
  void prev;
  const center = project(cam, toCamera(cam, ring.x, ring.y, ring.z));
  const lineWidth = center ? clamp(center.scale * 1.15, 1.5, 9) * (pulse ? 1.25 : 1) : 3;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/** 機体モデル（チェイス視点用）: 胴体・主翼・尾翼・プロペラを箱型ポリゴンで組む。 */
function drawAircraft(ctx, cam, plane) {
  const { fx, fz } = forwardVector(plane.heading);
  const right = { x: Math.cos(plane.heading), z: Math.sin(plane.heading) };
  const cosP = Math.cos(plane.pitch);
  const fwd3 = { x: fx * cosP, y: Math.sin(plane.pitch), z: fz * cosP };
  const up3 = { x: -fx * Math.sin(plane.pitch), y: Math.cos(plane.pitch), z: -fz * Math.sin(plane.pitch) };
  const cr = Math.cos(plane.roll);
  const sr = Math.sin(plane.roll);
  const right3 = {
    x: right.x * cr - up3.x * sr,
    y: -up3.y * sr,
    z: right.z * cr - up3.z * sr,
  };
  const upR = {
    x: right.x * sr + up3.x * cr,
    y: up3.y * cr,
    z: right.z * sr + up3.z * cr,
  };
  const local = (lx, ly, lz) => ({
    x: plane.x + right3.x * lx + upR.x * ly + fwd3.x * lz,
    y: plane.y + right3.y * lx + upR.y * ly + fwd3.y * lz,
    z: plane.z + right3.z * lx + upR.z * ly + fwd3.z * lz,
  });
  const box = (cx, cy, cz, sx, sy, sz, color) => {
    const facesDef = [
      [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]],
      [[-1, -1, 1], [-1, 1, 1], [1, 1, 1], [1, -1, 1]],
      [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]],
      [[-1, -1, -1], [-1, -1, 1], [1, -1, 1], [1, -1, -1]],
      [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]],
      [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]],
    ];
    for (const f of facesDef) {
      queueQuad(cam, f.map(([a, b, c]) => local(cx + (a * sx) / 2, cy + (b * sy) / 2, cz + (c * sz) / 2)), color, 0.95);
    }
  };
  box(0, 0, 0, 1.5, 1.5, 8.5, '#e8e4da'); // 胴体
  box(0, 0.25, 0.6, 10.6, 0.28, 1.7, '#d8543e'); // 主翼
  box(0, 0.35, -3.9, 3.6, 0.22, 1.1, '#d8543e'); // 水平尾翼
  box(0, 0.95, -3.9, 0.22, 1.7, 1.1, '#d8543e'); // 垂直尾翼
  box(0, 0.75, 1.4, 1.15, 0.8, 2.0, '#7fb6c9'); // キャノピー
  flushFaces(ctx, cam);
  // プロペラ（回転する円盤として薄く描く）
  const propCenter = project(cam, toCamera(cam, ...(() => { const p = local(0, 0, 4.5); return [p.x, p.y, p.z]; })()));
  if (propCenter) {
    ctx.fillStyle = 'rgba(30,30,30,0.35)';
    ctx.beginPath();
    ctx.ellipse(propCenter.x, propCenter.y, propCenter.scale * 1.5, propCenter.scale * 1.5, plane.propeller, 0, Math.PI * 2);
    ctx.fill();
  }
  // 脚
  if (plane.gearDown) {
    ctx.strokeStyle = '#22262a';
    ctx.lineWidth = 2;
    for (const side of [-0.8, 0.8]) {
      const top = local(side, -0.7, 0.8);
      const bottom = local(side, -1.7, 0.8);
      const a = project(cam, toCamera(cam, top.x, top.y, top.z));
      const b = project(cam, toCamera(cam, bottom.x, bottom.y, bottom.z));
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
}

const CLOUDS = [];
for (let i = 0; i < 26; i += 1) {
  const a = (i / 26) * Math.PI * 2 + (i % 5) * 0.35;
  const r = 1500 + (i % 7) * 420;
  CLOUDS.push({ x: Math.cos(a) * r, y: 480 + (i % 4) * 90, z: Math.sin(a) * r, size: 130 + (i % 5) * 55 });
}

function drawClouds(ctx, cam) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const cloud of CLOUDS) {
    const p = project(cam, toCamera(cam, cloud.x, cloud.y, cloud.z));
    if (!p) continue;
    const s = p.scale * cloud.size * 0.14;
    if (s < 3 || s > 420) continue;
    for (const [ox, oy, os] of [[0, 0, 1], [-0.8, 0.15, 0.7], [0.8, 0.12, 0.75], [0.2, -0.25, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, s * os, s * os * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** 世界を 1 フレーム描く。view は 'cockpit' か 'chase'。 */
export function renderWorld(ctx, plane, mission, view, width, height, timeSec) {
  const cam = makeCamera(plane, view, width, height);
  drawSky(ctx, cam);
  drawSea(ctx, cam);
  flushFaces(ctx, cam); // 海は一番奥の層として先に確定させる（巨大な面の奥行き平均で地形が隠れるのを防ぐ）
  drawTerrain(ctx, cam);
  flushFaces(ctx, cam);
  drawRunway(ctx, cam, plane);
  mission.rings.forEach((ring, index) => {
    let color = PALETTE.ringTodo;
    let pulse = false;
    if (index < mission.nextRing) color = PALETTE.ringDone;
    else if (index === mission.nextRing) { color = PALETTE.ringNext; pulse = Math.sin(timeSec * 5) > -0.3; }
    drawRing(ctx, cam, ring, color, pulse);
  });
  drawClouds(ctx, cam);
  if (view === 'chase') drawAircraft(ctx, cam, plane);
  return cam;
}
