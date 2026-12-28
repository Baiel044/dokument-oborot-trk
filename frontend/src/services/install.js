// Android browsers offer the installation with an event soon after the page opens, so it is caught at start-up.
const listeners = new Set();
let installPrompt = null;
let installed = false;

window.addEventListener("beforeinstallprompt", (event) => {
  // The browser's own banner would appear at a random moment; the menu button shows the same question.
  event.preventDefault();
  installPrompt = event;
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installed = true;
  listeners.forEach((listener) => listener());
});

/** Whether the site was opened from its icon, without the browser around it. */
export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isTouchDevice() {
  return window.matchMedia("(pointer: coarse)").matches;
}

export function canOfferInstall() {
  return !installed && isTouchDevice() && !isStandalone();
}

export function subscribeInstall(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** iPads introduce themselves as Macs, but Macs have no touch screen. */
export function isAppleMobile() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

/** Shows the browser's own question. False when it has none, and the user has to use the browser's menu. */
export async function promptInstall() {
  if (!installPrompt) {
    return false;
  }
  const event = installPrompt;
  // One event may ask only once.
  installPrompt = null;
  await event.prompt();
  return true;
}
