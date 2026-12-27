"use client";

import { useSyncExternalStore } from "react";

function subscribe(sync: () => void) {
  window.addEventListener("essafaria-sound-changed", sync);
  return () => window.removeEventListener("essafaria-sound-changed", sync);
}

function enabled() {
  try { return localStorage.getItem("essafaria.notification-sound") === "on"; }
  catch { return false; }
}

// LiveNotifications owns both the audio context and the preference.
export function useNotificationSound() {
  const sound = useSyncExternalStore(subscribe, enabled, () => false);
  function toggle() {
    window.dispatchEvent(new CustomEvent("essafaria-sound-request", { detail: !sound }));
  }
  return [sound, toggle] as const;
}
