// Aurora Air Circuit の調整値を一か所に集めたモジュール。
// 画面サイズや描画の都合に左右されないよう、物理と判定はすべてメートル・秒・ラジアンで表す。

/** シミュレーションの固定ステップ（秒）。表示レートによらず 60 回/秒で進める。 */
export const STEP = 1 / 60;

/** 島と世界の大きさ（メートル）。 */
export const WORLD = {
  islandRadius: 1500,
  seaLevel: 0,
  terrainPeak: 300,
};

/** 滑走路: 原点を通り南北（Z 軸）に伸びる帯。方位 0（北 = -Z）へ離着陸する。 */
export const RUNWAY = {
  halfWidth: 15,
  halfLength: 300,
  plateauHeight: 42,
  headingDeg: 0,
};

/** 機体 Kestrel K-1 の飛行モデル（アーケード寄り: 角度と速度に上限を持たせる）。 */
export const PLANE = {
  maxBankDeg: 55,
  maxPitchDeg: 30,
  minPitchDeg: -25,
  pitchRateDeg: 42,
  rollRateDeg: 130,
  maxSpeed: 78,
  minSpeed: 0,
  stallSpeed: 24,
  stallSpeedFlaps: 19,
  rotateSpeed: 26,
  throttleAccel: 15,
  dragFactor: 0.055,
  gravityAlongPath: 0.55,
  startFuel: 100,
  fuelBurnPerSecond: 0.32,
  gearDrag: 0.012,
  flapDrag: 0.02,
};

/** リングサーキット: 8 つのリングを順にくぐる。 */
export const CIRCUIT = {
  ringRadius: 26,
  ringBasePoints: 100,
  ringPrecisionBonus: 100,
  landingBonus: 300,
  fuelBonusPerUnit: 4,
};

/** 着陸の封入条件（Island Landing 型の判定: 帯・方位・水平・速度・降下率）。 */
export const LANDING = {
  maxHeadingErrorDeg: 15,
  maxRollDeg: 10,
  maxTouchdownSpeed: 30,
  maxSinkRate: 3,
  perfectSinkRate: 1.5,
  perfectSpeed: 24,
  perfectCenterline: 6,
};

/** 色: 空と海と島の夕方寄りパレット。地形は高度で色分けする。 */
export const PALETTE = {
  skyTop: '#2e5f8a',
  skyHorizon: '#cfd8de',
  sun: '#fff3c4',
  sea: '#1d4e5f',
  seaFar: '#2a6a80',
  sand: '#c9b083',
  grassLow: '#5d8a4a',
  grassHigh: '#7fae5c',
  rock: '#8a7f72',
  snow: '#e8ecec',
  runway: '#3c4147',
  runwayMark: '#e8e8e2',
  cockpit: '#20262c',
  cockpitPanel: '#2c343c',
  gaugeFace: '#10151a',
  gaugeText: '#e8f0e8',
  hud: '#7dffb0',
  warn: '#ff5347',
  amber: '#ffb347',
  ringNext: '#ffd94d',
  ringDone: '#69d97c',
  ringTodo: '#57c7e3',
};
