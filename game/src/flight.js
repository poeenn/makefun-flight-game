// Kestrel K-1 の飛行モデルと機体状態。アーケード寄りの簡略モデル:
// スロットルが推力を、ピッチが進路の上下を、ロールが旋回を決める。失速は警告と沈下で表す。
// DOM に触らない純粋モジュールなので Node のテストからそのまま検証できる。
import { PLANE, RUNWAY } from './config.js';
import { clamp, degToRad, lerp, radToDeg, wrapAngle } from './random.js';
import { terrainHeight } from './terrain.js';

export const EVENT_NONE = 0;
export const EVENT_TOUCHDOWN = 1;
export const EVENT_CRASH = 2;

/** 離陸前の初期状態: 滑走路の南端、北（方位 0）を向いて静止。 */
export function createPlane() {
  return {
    x: 0,
    y: RUNWAY.plateauHeight,
    z: RUNWAY.halfLength - 30,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    verticalSpeed: 0,
    throttle: 0,
    gearDown: true,
    flaps: false,
    brake: false,
    fuel: PLANE.startFuel,
    onGround: true,
    stalled: false,
    crashed: false,
    crashReason: '',
    propeller: 0,
  };
}

/** 方位から前方向ベクトル（x, z）を返す。方位 0 = 北 (-Z)、90 = 東 (+X)。 */
export function forwardVector(heading) {
  return { fx: Math.sin(heading), fz: -Math.cos(heading) };
}

export function stallSpeed(plane) {
  return plane.flaps ? PLANE.stallSpeedFlaps : PLANE.stallSpeed;
}

/**
 * 1 ステップ進める。input は { pitch: -1..1, roll: -1..1, throttleDelta: -1..1 }。
 * 接地・タッチダウン・墜落が起きたらイベントを返す。
 */
export function stepPlane(plane, input, dt) {
  if (plane.crashed) return EVENT_NONE;

  // スロットルと姿勢の応答
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.7, 0, 1);
  const targetRoll = degToRad(PLANE.maxBankDeg) * clamp(input.roll, -1, 1);
  plane.roll = lerp(plane.roll, targetRoll, clamp(dt * 4.2, 0, 1));
  if (!plane.onGround) {
    const targetPitchRate = degToRad(PLANE.pitchRateDeg) * clamp(input.pitch, -1, 1);
    plane.pitch = clamp(
      plane.pitch + targetPitchRate * dt,
      degToRad(PLANE.minPitchDeg),
      degToRad(PLANE.maxPitchDeg),
    );
  } else if (plane.speed > PLANE.rotateSpeed && input.pitch > 0.25) {
    plane.pitch = clamp(plane.pitch + degToRad(PLANE.pitchRateDeg) * input.pitch * dt, 0, degToRad(PLANE.maxPitchDeg));
  } else if (plane.speed <= PLANE.rotateSpeed) {
    plane.pitch = lerp(plane.pitch, 0, clamp(dt * 6, 0, 1));
  }

  // 旋回: バンク角と速度から決まる協調旋回
  if (!plane.onGround && plane.speed > 8) {
    const turnRate = (9.81 * Math.tan(plane.roll)) / Math.max(plane.speed, 16);
    plane.heading = wrapAngle(plane.heading + turnRate * dt);
  } else if (plane.onGround && plane.speed > 3) {
    plane.heading = wrapAngle(plane.heading + clamp(input.roll, -1, 1) * dt * 0.35 * (plane.speed / 30));
    plane.roll = lerp(plane.roll, 0, clamp(dt * 8, 0, 1));
  }

  // 速度: 推力 - 抗力 - 進路方向の重力
  const drag = PLANE.dragFactor * plane.speed * 0.055 * plane.speed
    + (plane.gearDown ? PLANE.gearDrag * plane.speed : 0)
    + (plane.flaps ? PLANE.flapDrag * plane.speed : 0);
  const accel = plane.throttle * PLANE.throttleAccel - drag - Math.sin(plane.pitch) * 9.81 * PLANE.gravityAlongPath;
  plane.speed = clamp(plane.speed + accel * dt, PLANE.minSpeed, PLANE.maxSpeed);
  if (plane.onGround && plane.brake) {
    plane.speed = Math.max(0, plane.speed - 14 * dt);
  }
  if (plane.onGround && plane.throttle === 0) {
    plane.speed = Math.max(0, plane.speed - 2.2 * dt);
  }

  // 燃料はスロットルに比例して減る。尽きたら推力ゼロ。
  plane.fuel = Math.max(0, plane.fuel - plane.throttle * PLANE.fuelBurnPerSecond * dt);
  if (plane.fuel <= 0) plane.throttle = 0;

  // 上下の動き
  const stall = stallSpeed(plane);
  plane.stalled = !plane.onGround && plane.speed < stall;
  let vy = Math.sin(plane.pitch) * plane.speed * 0.82;
  if (plane.stalled) vy -= (stall - plane.speed) * 0.5;
  if (!plane.onGround) {
    // バンクすると揚力の鉛直成分が減って沈む
    vy -= (1 - Math.cos(plane.roll)) * plane.speed * 0.22;
  }
  plane.verticalSpeed = vy;

  const { fx, fz } = forwardVector(plane.heading);
  plane.x += fx * plane.speed * Math.cos(plane.pitch) * dt;
  plane.z += fz * plane.speed * Math.cos(plane.pitch) * dt;
  plane.propeller = (plane.propeller + plane.throttle * dt * 40 + plane.speed * dt * 0.35) % (Math.PI * 2);

  const ground = terrainHeight(plane.x, plane.z);

  if (plane.onGround) {
    plane.y = ground;
    plane.verticalSpeed = 0;
    // 離陸: 速度とピッチが足りれば地面を離れる
    if (plane.pitch > degToRad(4) && plane.speed > PLANE.rotateSpeed) {
      plane.onGround = false;
      plane.y = ground + 0.4;
    }
    return EVENT_NONE;
  }

  plane.y += vy * dt;
  if (plane.y <= ground) {
    plane.y = ground;
    return EVENT_TOUCHDOWN;
  }
  return EVENT_NONE;
}

/** 機体の状態を着陸/墜落の判定に使うため、接地した瞬間の記録を作る。 */
export function touchdownSnapshot(plane) {
  return {
    x: plane.x,
    z: plane.z,
    headingDeg: ((radToDeg(plane.heading) % 360) + 360) % 360,
    rollDeg: Math.abs(radToDeg(plane.roll)),
    speed: plane.speed,
    sinkRate: Math.abs(plane.verticalSpeed),
    gearDown: plane.gearDown,
  };
}
