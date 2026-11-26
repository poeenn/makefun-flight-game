// コックピットの計器パネルと HUD を Canvas 2D で描く。
// 丸型ゲージ（速度・高度・姿勢・方位・昇降）と、スロットル/燃料バー、警告灯、
// HUD のデジタル表示（高度・速度・方位）と次のリングへの誘導を担当する。
import { PALETTE } from './config.js';
import { clamp, radToDeg } from './random.js';

const MS_TO_KT = 1.944;
const M_TO_FT = 3.281;

function roundGauge(ctx, x, y, r, label) {
  ctx.fillStyle = PALETTE.gaugeFace;
  ctx.strokeStyle = '#4a545e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.gaugeText;
  ctx.font = `600 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.72);
}

function needle(ctx, x, y, r, angle, color = '#ffb347') {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * r * 0.78, y + Math.sin(angle) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#cfd6dc';
  ctx.beginPath();
  ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawSpeedGauge(ctx, x, y, r, plane) {
  roundGauge(ctx, x, y, r, 'AIRSPEED');
  const kt = plane.speed * MS_TO_KT;
  for (let v = 0; v <= 160; v += 20) {
    const a = Math.PI * 0.75 + (v / 160) * Math.PI * 1.5;
    ctx.fillStyle = PALETTE.gaugeText;
    ctx.font = `${Math.round(r * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(v), x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58 + 4);
  }
  needle(ctx, x, y, r, Math.PI * 0.75 + (clamp(kt, 0, 160) / 160) * Math.PI * 1.5);
  ctx.fillStyle = PALETTE.gaugeText;
  ctx.font = `700 ${Math.round(r * 0.3)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(kt)), x, y - r * 0.28);
}

function drawAltGauge(ctx, x, y, r, plane) {
  roundGauge(ctx, x, y, r, 'ALTITUDE');
  const ft = plane.y * M_TO_FT;
  for (let v = 0; v < 10; v += 1) {
    const a = -Math.PI / 2 + (v / 10) * Math.PI * 2;
    ctx.fillStyle = PALETTE.gaugeText;
    ctx.font = `${Math.round(r * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(v), x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58 + 4);
  }
  needle(ctx, x, y, r, -Math.PI / 2 + ((ft % 1000) / 1000) * Math.PI * 2, '#7dffb0');
  needle(ctx, x, y, r * 0.7, -Math.PI / 2 + ((ft % 10000) / 10000) * Math.PI * 2, '#e8f0e8');
  ctx.fillStyle = PALETTE.gaugeText;
  ctx.font = `700 ${Math.round(r * 0.28)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(ft)), x, y - r * 0.3);
}

function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = clamp(radToDeg(plane.pitch), -30, 30) * (r / 26);
  ctx.fillStyle = '#3a7ca5';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r * 2);
  ctx.fillStyle = '#7a5c38';
  ctx.fillRect(-r, pitchPx, r * 2, r * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  for (const off of [-20, -10, 10, 20]) {
    const yy = pitchPx - off * (r / 26);
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, yy);
    ctx.lineTo(r * 0.32, yy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#4a545e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // 固定の機体マーク
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y);
  ctx.lineTo(x - r * 0.15, y);
  ctx.lineTo(x, y + r * 0.12);
  ctx.lineTo(x + r * 0.15, y);
  ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gaugeText;
  ctx.font = `600 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r + 14);
}

function drawVsiGauge(ctx, x, y, r, plane) {
  roundGauge(ctx, x, y, r, 'VERT SPD');
  const fpm = clamp(plane.verticalSpeed * M_TO_FT * 60, -2000, 2000);
  needle(ctx, x, y, r, Math.PI - (fpm / 2000) * Math.PI, '#57c7e3');
  ctx.fillStyle = PALETTE.gaugeText;
  ctx.font = `700 ${Math.round(r * 0.26)}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(fpm / 100) * 100), x, y - r * 0.28);
}

function drawBar(ctx, x, y, w, h, ratio, color, label, valueText) {
  ctx.fillStyle = '#141a1f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(ratio, 0, 1), h);
  ctx.strokeStyle = '#4a545e';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = PALETTE.gaugeText;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 5);
}

function lamp(ctx, x, y, text, on, color) {
  ctx.fillStyle = on ? color : '#232a30';
  ctx.fillRect(x, y, 74, 22);
  ctx.strokeStyle = '#4a545e';
  ctx.strokeRect(x, y, 74, 22);
  ctx.fillStyle = on ? '#10151a' : '#5a646e';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, x + 37, y + 15);
}

/** コックピット視点の下部パネル全体。 */
export function drawCockpitPanel(ctx, plane, width, height, timeSec) {
  const panelH = Math.round(height * 0.27);
  const top = height - panelH;
  // フレームとダッシュボード
  ctx.fillStyle = PALETTE.cockpit;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, top + 66);
  ctx.quadraticCurveTo(width * 0.5, top - 26, width, top + 66);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.cockpitPanel;
  ctx.fillRect(0, top + 58, width, panelH - 58);
  // 窓枠の柱
  ctx.fillStyle = PALETTE.cockpit;
  ctx.fillRect(0, 0, 26, top + 70);
  ctx.fillRect(width - 26, 0, 26, top + 70);

  const r = Math.min(56, panelH * 0.3);
  const cy = top + 62 + r;
  drawSpeedGauge(ctx, width * 0.16, cy, r, plane);
  drawAttitude(ctx, width * 0.335, cy, r, plane);
  drawAltGauge(ctx, width * 0.51, cy, r, plane);
  drawVsiGauge(ctx, width * 0.665, cy, r, plane);

  drawBar(ctx, width * 0.79, cy - r + 12, width * 0.17, 14, plane.throttle, '#ffd94d', 'THROTTLE', `${Math.round(plane.throttle * 100)}%`);
  drawBar(ctx, width * 0.79, cy + 12, width * 0.17, 14, plane.fuel / 100, plane.fuel < 25 ? PALETTE.warn : '#69d97c', 'FUEL', `${Math.round(plane.fuel)}`);

  const blink = Math.sin(timeSec * 7) > 0;
  lamp(ctx, width * 0.79, cy + 38, 'STALL', plane.stalled && blink, PALETTE.warn);
  lamp(ctx, width * 0.79 + 84, cy + 38, 'GEAR', !plane.gearDown, PALETTE.amber);
  lamp(ctx, width * 0.79 + 168, cy + 38, 'FLAPS', plane.flaps, '#7dffb0');
}

/** 画面上部の方位ストリップ。 */
function drawCompass(ctx, plane, width) {
  const cx = width / 2;
  const headingDeg = ((radToDeg(plane.heading) % 360) + 360) % 360;
  ctx.fillStyle = 'rgba(10,16,20,0.55)';
  ctx.fillRect(cx - 170, 12, 340, 30);
  ctx.strokeStyle = 'rgba(125,255,176,0.6)';
  ctx.strokeRect(cx - 170, 12, 340, 30);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let off = -60; off <= 60; off += 10) {
    const deg = ((Math.round(headingDeg / 10) * 10 + off) % 360 + 360) % 360;
    const x = cx + (off - (headingDeg % 10)) * 2.6;
    const label = deg % 30 === 0 ? String(deg / 10).padStart(2, '0') : '|';
    ctx.fillText(label, x, 32);
  }
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(cx - 6, 42);
  ctx.lineTo(cx + 6, 42);
  ctx.lineTo(cx, 50);
  ctx.closePath();
  ctx.fill();
}

/** HUD: デジタル表示と次のリングへの誘導、ミッションメッセージ。 */
export function drawHud(ctx, plane, mission, width, height, message) {
  drawCompass(ctx, plane, width);
  const headingDeg = ((radToDeg(plane.heading) % 360) + 360) % 360;
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '700 21px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`ALT ${Math.round(plane.y * M_TO_FT)} FT`, 42, 78);
  ctx.fillText(`SPD ${Math.round(plane.speed * MS_TO_KT)} KT`, 42, 106);
  ctx.textAlign = 'right';
  ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°`, width - 42, 78);
  ctx.fillText(`FUEL ${Math.round(plane.fuel)}`, width - 42, 106);

  // 画面中央の照準
  ctx.strokeStyle = 'rgba(125,255,176,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(width / 2 - 26, height / 2);
  ctx.lineTo(width / 2 - 8, height / 2);
  ctx.moveTo(width / 2 + 8, height / 2);
  ctx.lineTo(width / 2 + 26, height / 2);
  ctx.stroke();

  // 次のリングの方角マーカー（画面端に寄せる）
  const ring = mission.rings[mission.nextRing];
  if (ring && !mission.finished) {
    const dx = ring.x - plane.x;
    const dz = ring.z - plane.z;
    const dist = Math.hypot(dx, dz, ring.y - plane.y);
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const mx = clamp(width / 2 + rel * (width * 0.42), 60, width - 60);
    ctx.fillStyle = PALETTE.ringNext;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`▼ RING ${mission.nextRing + 1}/8 · ${Math.round(dist)} m`, mx, 176);
  }

  if (message) {
    ctx.fillStyle = 'rgba(10,16,20,0.6)';
    const w = ctx.measureText(message).width + 36;
    ctx.fillRect(width / 2 - w / 2, height * 0.16, w, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(message, width / 2, height * 0.16 + 26);
  }
}

/** タイトル/結果などの全画面オーバーレイ。 */
export function drawOverlayScreen(ctx, width, height, title, lines, accent = '#ffd94d') {
  ctx.fillStyle = 'rgba(8,12,16,0.62)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = accent;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, width / 2, height * 0.3);
  ctx.fillStyle = '#eef3f6';
  ctx.font = '500 19px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, height * 0.3 + 52 + i * 30);
  });
}
