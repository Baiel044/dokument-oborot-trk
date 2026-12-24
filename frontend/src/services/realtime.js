import { buildWebSocketUrl, getAuthToken } from "./api";

// Proxies close silent connections, so the client says something regularly.
const PING_MS = 25_000;
const RETRY_MIN_MS = 1_000;
const RETRY_MAX_MS = 30_000;

const listeners = new Set();
let socket = null;
let status = "offline";
let retryDelay = RETRY_MIN_MS;
let retryTimer = 0;
let pingTimer = 0;
let awaitingPong = false;

function emit(event) {
  [...listeners].forEach((listener) => listener(event));
}

function setStatus(next) {
  status = next;
  emit({ type: "status", status });
}

function connect() {
  const token = getAuthToken();
  if (!token || socket) {
    return;
  }

  const current = new WebSocket(buildWebSocketUrl(`/api/messages/ws?token=${encodeURIComponent(token)}`));
  socket = current;
  setStatus("connecting");

  current.addEventListener("open", () => {
    if (socket !== current) return;
    awaitingPong = false;
    pingTimer = window.setInterval(() => {
      if (awaitingPong) {
        // The network dropped without telling the browser.
        dropSocket();
        scheduleRetry();
        return;
      }
      awaitingPong = true;
      current.send(JSON.stringify({ type: "chat:ping" }));
    }, PING_MS);
    setStatus("connected");
  });

  current.addEventListener("message", (event) => {
    if (socket !== current) return;
    awaitingPong = false;
    // Only a connection the server accepted and answered on resets the delay.
    retryDelay = RETRY_MIN_MS;
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    emit({ type: "message", payload });
  });

  current.addEventListener("close", () => {
    if (socket !== current) return;
    dropSocket();
    scheduleRetry();
  });
}

function dropSocket() {
  window.clearInterval(pingTimer);
  const previous = socket;
  socket = null;
  previous?.close();
  setStatus("offline");
}

function scheduleRetry() {
  window.clearTimeout(retryTimer);
  if (!listeners.size) {
    return;
  }
  retryTimer = window.setTimeout(connect, retryDelay);
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
}

/**
 * Listens to the one WebSocket connection the pages share. It opens with the first listener, reconnects
 * by itself and closes with the last one. Events: { type: "status", status } and { type: "message", payload }.
 */
export function subscribeRealtime(listener) {
  listeners.add(listener);
  listener({ type: "status", status });
  window.clearTimeout(retryTimer);
  // Deferred, so an unmount right after a mount does not open a connection.
  retryTimer = window.setTimeout(connect, 0);

  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.clearTimeout(retryTimer);
      retryDelay = RETRY_MIN_MS;
      if (socket) {
        dropSocket();
      }
    }
  };
}

/** Sends a message; returns false when there is no open connection. */
export function sendRealtime(payload) {
  if (socket?.readyState !== WebSocket.OPEN) {
    return false;
  }
  socket.send(JSON.stringify(payload));
  return true;
}
