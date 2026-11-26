// スクリーンショット用のステージング: ?shot=takeoff|rings|chase|landing で、
// 実際のゲーム状態を決定的な姿勢に置き、実描画コードのまま 1 フレームを描く。
// 撮影された絵は合成ではなく、この姿勢でゲームを遊んだときの画面そのもの。
import { RUNWAY } from './config.js';
import { degToRad } from './random.js';

export const SHOT_NAMES = ['takeoff', 'rings', 'chase', 'landing'];

/** 指定シーンの姿勢を plane と mission に書き込む。戻り値は視点 ('cockpit' | 'chase')。 */
export function stageShot(name, plane, mission) {
  if (name === 'rings') {
    const ring = mission.rings[2];
    mission.nextRing = 2;
    mission.ringPoints = 385;
    plane.x = ring.x - Math.sin(ring.heading) * 210 + 26;
    plane.z = ring.z + Math.cos(ring.heading) * 210 + 10;
    plane.y = ring.y + 7;
    plane.heading = ring.heading;
    plane.pitch = degToRad(-2);
    plane.roll = degToRad(-9);
    plane.speed = 47;
    plane.throttle = 0.72;
    plane.gearDown = false;
    plane.onGround = false;
    plane.fuel = 76;
    return 'cockpit';
  }
  if (name === 'chase') {
    mission.nextRing = 5;
    mission.ringPoints = 812;
    plane.x = 690;
    plane.z = 880;
    plane.y = 265;
    plane.heading = degToRad(-32);
    plane.pitch = degToRad(3);
    plane.roll = degToRad(14);
    plane.speed = 52;
    plane.throttle = 0.64;
    plane.gearDown = false;
    plane.onGround = false;
    plane.fuel = 63;
    return 'chase';
  }
  if (name === 'landing') {
    mission.nextRing = 8;
    mission.ringPoints = 1410;
    plane.x = 4;
    plane.z = RUNWAY.halfLength + 300;
    plane.y = RUNWAY.plateauHeight + 36;
    plane.heading = 0;
    plane.pitch = degToRad(-7);
    plane.roll = degToRad(1.5);
    plane.speed = 27;
    plane.verticalSpeed = -2.6;
    plane.throttle = 0.3;
    plane.gearDown = true;
    plane.flaps = true;
    plane.onGround = false;
    plane.fuel = 41;
    return 'cockpit';
  }
  // takeoff（既定）
  mission.nextRing = 0;
  plane.x = 0;
  plane.z = 130;
  plane.y = RUNWAY.plateauHeight;
  plane.heading = 0;
  plane.pitch = degToRad(5);
  plane.roll = 0;
  plane.speed = 31;
  plane.throttle = 1;
  plane.gearDown = true;
  plane.onGround = true;
  plane.fuel = 100;
  return 'cockpit';
}

/** シーンごとの案内メッセージ（HUD に出す）。 */
export function shotMessage(name) {
  if (name === 'rings') return 'Ring 3 ahead — hold your line';
  if (name === 'chase') return 'Circuit half done — 3 rings to go';
  if (name === 'landing') return 'Final approach — gear down, flaps set';
  return 'Takeoff roll — rotate at 50 kt';
}
