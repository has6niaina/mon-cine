// Tiny shared flag: while the video player is open it handles the controller
// itself, so the app-wide menu navigation (useGamepadNav.js) stays out of the way.
let active = false;

export function setPlayerGamepadActive(value) {
  active = !!value;
}

export function isPlayerGamepadActive() {
  return active;
}
