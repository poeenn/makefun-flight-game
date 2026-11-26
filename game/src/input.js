// キーボードとマウスの入力を、飛行モデルの入力 { pitch, roll, throttleDelta } と
// 離散イベント（ギア切替など）に変換する。
export function createInput(onEvent) {
  const keys = new Set();
  let mouseStick = null;

  const down = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!keys.has(event.code)) {
      keys.add(event.code);
      if (event.code === 'KeyG') onEvent('gear');
      if (event.code === 'KeyF') onEvent('flaps');
      if (event.code === 'KeyC') onEvent('camera');
      if (event.code === 'KeyP' || event.code === 'Escape') onEvent('pause');
      if (event.code === 'KeyR') onEvent('restart');
      if (event.code === 'Enter') onEvent('confirm');
    }
  };
  const up = (event) => keys.delete(event.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  return {
    attachMouse(canvas) {
      canvas.addEventListener('pointerdown', (event) => {
        mouseStick = { x: event.clientX, y: event.clientY };
      });
      window.addEventListener('pointermove', (event) => {
        if (mouseStick) mouseStick = { x: event.clientX, y: event.clientY, active: true };
      });
      window.addEventListener('pointerup', () => { mouseStick = null; });
    },
    read() {
      let pitch = 0;
      let roll = 0;
      let throttleDelta = 0;
      if (keys.has('ArrowUp')) pitch -= 1;
      if (keys.has('ArrowDown')) pitch += 1;
      if (keys.has('ArrowLeft')) roll -= 1;
      if (keys.has('ArrowRight')) roll += 1;
      if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyW')) throttleDelta += 1;
      if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyS')) throttleDelta -= 1;
      if (mouseStick && mouseStick.active) {
        roll = Math.max(-1, Math.min(1, (mouseStick.x - window.innerWidth / 2) / (window.innerWidth * 0.28)));
        pitch = Math.max(-1, Math.min(1, (window.innerHeight / 2 - mouseStick.y) / (window.innerHeight * 0.28)));
      }
      return {
        pitch,
        roll,
        throttleDelta,
        brake: keys.has('Space'),
      };
    },
  };
}
