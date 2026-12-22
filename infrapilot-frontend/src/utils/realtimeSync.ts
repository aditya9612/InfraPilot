import { useEffect, useRef } from "react";

export type SyncTopic = "site-requests" | "approvals";

const CHANNEL_NAME = "infrapilot_realtime_sync";
const STORAGE_PREFIX = "infrapilot_sync_";

/**
 * Notify all open routes/tabs/windows in this browser session that a shared resource
 * (`site-requests` or `approvals`) changed so both SE and PM modules refresh immediately.
 */
export function broadcastSync(topic: SyncTopic): void {
  const payload = { topic, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${topic}`, String(payload.ts));
  } catch {
    // Ignore storage quota/security errors
  }
  try {
    window.dispatchEvent(new CustomEvent(CHANNEL_NAME, { detail: payload }));
  } catch {
    // Ignore dispatch errors
  }
}

/**
 * Subscribe to cross-tab/cross-module updates, window focus/visibility changes,
 * and silent periodic polling so SE and PM approval views stay synchronized.
 */
export function useRealtimeSync(
  topic: SyncTopic,
  onSync: () => void | Promise<void>,
  options: { intervalMs?: number; enabled?: boolean } = {}
): void {
  const { intervalMs = 8000, enabled = true } = options;
  const callbackRef = useRef(onSync);
  callbackRef.current = onSync;

  useEffect(() => {
    if (!enabled) return;

    const trigger = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      callbackRef.current();
    };

    let ch: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        ch = new BroadcastChannel(CHANNEL_NAME);
        ch.onmessage = (e) => {
          if (e?.data?.topic === topic) trigger();
        };
      }
    } catch {
      ch = null;
    }

    const onCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.topic === topic) trigger();
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === `${STORAGE_PREFIX}${topic}`) trigger();
    };

    const onFocusOrVisible = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        callbackRef.current();
      }
    };

    window.addEventListener(CHANNEL_NAME, onCustomEvent);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    const timer = intervalMs > 0 ? window.setInterval(trigger, intervalMs) : null;

    return () => {
      if (ch) ch.close();
      window.removeEventListener(CHANNEL_NAME, onCustomEvent);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      if (timer !== null) window.clearInterval(timer);
    };
  }, [topic, intervalMs, enabled]);
}
