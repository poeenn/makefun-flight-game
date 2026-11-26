// Aurora Air Circuit の起動とゲームループ。
// 固定ステップで物理を進め、ミッション（リング → 着陸）を管理し、画面を描く。
// ?shot=<name> のときは撮影用の決定的な 1 フレームだけを描く。
import { STEP } from './config.js';
import { createPlane, stepPlane, touchdownSnapshot, EVENT_TOUCHDOWN } from './flight.js';
import { createMission, checkRingPass, ringScore, judgeTouchdown, finalScore } from './missions.js';
import { renderWorld } from './render3d.js';
import { drawCockpitPanel, drawHud, drawOverlayScreen } from './cockpit.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot, shotMessage } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const audio = createAudio();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 1) || 1;

let plane = createPlane();
let mission = createMission(seed);
let screen = 'title'; // title | play | done | crashed | paused
let view = 'cockpit';
let mode = 'circuit';
let message = '';
let messageUntil = 0;
let landingGrade = 'none';
let endTitle = '';
let endLines = [];
let prevPos = { x: plane.x, y: plane.y, z: plane.z };
let stallBeepAt = 0;

function resize() {
  canvas.width = Math.min(window.innerWidth, 1600);
  canvas.height = Math.min(window.innerHeight, 900);
}
window.addEventListener('resize', resize);
resize();

function say(text, seconds = 3) {
  message = text;
  messageUntil = performance.now() / 1000 + seconds;
  status.textContent = text;
}

function reset(newMode) {
  mode = newMode;
  plane = createPlane();
  mission = createMission(seed);
  landingGrade = 'none';
  screen = 'play';
  view = 'cockpit';
  prevPos = { x: plane.x, y: plane.y, z: plane.z };
  say(mode === 'circuit' ? 'Circuit: take off, fly the 8 rings in order, then land' : 'Free flight — land back on the strip when you are ready', 5);
}

const input = createInput((event) => {
  audio.unlock();
  if (event === 'gear' && screen === 'play') {
    plane.gearDown = !plane.gearDown;
    say(plane.gearDown ? 'Gear down' : 'Gear up', 1.2);
  }
  if (event === 'flaps' && screen === 'play') {
    plane.flaps = !plane.flaps;
    say(plane.flaps ? 'Flaps set' : 'Flaps up', 1.2);
  }
  if (event === 'camera' && screen === 'play') {
    view = view === 'cockpit' ? 'chase' : 'cockpit';
  }
  if (event === 'pause' && screen === 'play') screen = 'paused';
  else if (event === 'pause' && screen === 'paused') screen = 'play';
  if (event === 'restart') reset(mode);
  if (event === 'confirm' && screen === 'title') reset('circuit');
});
input.attachMouse(canvas);
canvas.addEventListener('pointerdown', () => audio.unlock());

function finishRun(grade, title, lines) {
  landingGrade = grade;
  endTitle = title;
  endLines = lines;
  screen = grade === 'crash' ? 'crashed' : 'done';
}

function handleTouchdown() {
  const snap = touchdownSnapshot(plane);
  const verdict = judgeTouchdown(snap);
  audio.touchdown();
  if (verdict.landed) {
    plane.onGround = true;
    plane.pitch = 0;
    const grade = verdict.perfect ? 'perfect' : 'good';
    landingGrade = grade;
    say(verdict.perfect ? 'Beautiful touchdown — roll out and stop on the strip' : 'Down safely — brake to a stop on the strip', 4);
  } else {
    plane.crashed = true;
    audio.crash();
    finishRun('crash', 'CRASHED', [
      `The landing did not hold: ${verdict.reasons.join('; ')}.`,
      'Press R to fly the circuit again.',
    ]);
  }
}

function stepSimulation(dt, now) {
  const control = input.read();
  plane.brake = control.brake;
  prevPos = { x: plane.x, y: plane.y, z: plane.z };
  const event = stepPlane(plane, control, dt);
  audio.engine(plane.throttle, plane.speed);
  if (plane.stalled && now > stallBeepAt) {
    audio.stallWarn();
    stallBeepAt = now + 0.45;
  }
  if (event === EVENT_TOUCHDOWN) {
    handleTouchdown();
    return;
  }
  // リング通過（サーキットモードのみ）
  if (mode === 'circuit' && !mission.finished) {
    const ring = mission.rings[mission.nextRing];
    if (ring) {
      const result = checkRingPass(ring, prevPos, plane);
      if (result.passed) {
        const points = ringScore(result.precision);
        mission.ringPoints += points;
        mission.passed.push(mission.nextRing);
        mission.nextRing += 1;
        audio.ringChime();
        if (mission.nextRing >= mission.rings.length) {
          mission.finished = true;
          say('All rings clear — return to the strip and land', 5);
        } else {
          say(`Ring clear +${points} — next: ring ${mission.nextRing + 1}`, 2.5);
        }
      }
    }
  }
  // 着陸後に滑走路上で止まったら完走
  if (plane.onGround && landingGrade !== 'none' && plane.speed <= 0.05) {
    const score = finalScore(mission, landingGrade, plane.fuel);
    finishRun(landingGrade, landingGrade === 'perfect' ? 'PERFECT LANDING' : 'LANDED', [
      `Rings: ${mission.ringPoints} pts · Fuel left: ${Math.round(plane.fuel)}`,
      `Final score: ${score}`,
      'Press R to fly again.',
    ]);
  }
  // 地上で滑走路を大きく外れて止まった場合も完走扱い（フリー飛行の着地など）
  if (plane.onGround && plane.speed <= 0.05 && plane.throttle === 0 && screen === 'play' && landingGrade === 'none' && mode === 'free') {
    finishRun('good', 'FLIGHT OVER', ['You are stopped on the ground.', 'Press R to fly again.']);
  }
}

function draw(now) {
  const width = canvas.width;
  const height = canvas.height;
  renderWorld(ctx, plane, mission, view, width, height, now);
  if (view === 'cockpit') drawCockpitPanel(ctx, plane, width, height, now);
  const currentMessage = now < messageUntil ? message : '';
  drawHud(ctx, plane, mission, width, height, currentMessage);
  if (screen === 'title') {
    drawOverlayScreen(ctx, width, height, 'AURORA AIR CIRCUIT', [
      'Fly the Kestrel K-1 around Isla Bruma: take off, thread 8 rings in order, land back on the strip.',
      'Arrows: stick · Shift/Ctrl: throttle · Space: brake · G: gear · F: flaps · C: camera · Mouse drag also flies.',
      'Press Enter for the Circuit — or just start rolling with Shift.',
    ]);
  } else if (screen === 'paused') {
    drawOverlayScreen(ctx, width, height, 'PAUSED', ['Press P or Esc to resume.']);
  } else if (screen === 'done' || screen === 'crashed') {
    drawOverlayScreen(ctx, width, height, endTitle, endLines, screen === 'crashed' ? '#ff5347' : '#ffd94d');
  }
}

// 撮影モード: 決定的な姿勢を置いて同じフレームを描き続ける
if (shotName) {
  view = stageShot(shotName, plane, mission);
  screen = 'play';
  message = shotMessage(shotName);
  messageUntil = Number.POSITIVE_INFINITY;
  const renderShot = () => {
    draw(1.25);
    requestAnimationFrame(renderShot);
  };
  renderShot();
} else {
  let last = performance.now();
  let accumulator = 0;
  const frame = (nowMs) => {
    const now = nowMs / 1000;
    let elapsed = (nowMs - last) / 1000;
    last = nowMs;
    if (elapsed > 0.25) elapsed = 0.25;
    if (screen === 'play') {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        stepSimulation(STEP, now);
        accumulator -= STEP;
        if (screen !== 'play') { accumulator = 0; break; }
      }
    }
    draw(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
