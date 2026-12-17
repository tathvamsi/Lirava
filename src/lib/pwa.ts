"use client";

import { useSyncExternalStore } from "react";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type PwaState = {
  prompt: BeforeInstallPromptEvent | null;
  installed: boolean;
  isIos: boolean;
  isDesktopFirefox: boolean;
  forceBanner: boolean;
  sidebarDismissed: boolean;
};

const SERVER_SNAPSHOT: PwaState = {
  prompt: null,
  installed: true,
  isIos: false,
  isDesktopFirefox: false,
  forceBanner: false,
  sidebarDismissed: true,
};

let state: PwaState = {
  prompt: null,
  installed: false,
  isIos: false,
  isDesktopFirefox: false,
  forceBanner: false,
  sidebarDismissed: false,
};

const listeners = new Set<() => void>();
let initialized = false;

function emit() {
  listeners.forEach((listener) => listener());
}

export function initPwaListeners() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  if ("serviceWorker" in navigator) {
    void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }

  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
  const isDesktopFirefox = /Firefox\//i.test(ua) && !/Android/i.test(ua);
  let sidebarDismissed = false;
  try {
    sidebarDismissed = localStorage.getItem("lirava_pwa_sidebar_dismissed") === "1";
  } catch {
    sidebarDismissed = false;
  }

  state = { ...state, installed: standalone, isIos, isDesktopFirefox, sidebarDismissed };
  emit();

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state = { ...state, prompt: event as BeforeInstallPromptEvent };
    emit();
  });

  window.addEventListener("appinstalled", () => {
    state = { ...state, prompt: null, installed: true };
    emit();
  });
}

export function usePwaInstall() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => SERVER_SNAPSHOT,
  );
}

export function showPwaInstallBanner() {
  try {
    localStorage.removeItem("lirava_pwa_install_dismissed");
  } catch {
    // Ignore storage errors.
  }
  state = { ...state, forceBanner: true };
  emit();
}

export function dismissPwaInstallBanner() {
  try {
    localStorage.setItem("lirava_pwa_install_dismissed", "1");
  } catch {
    // Ignore storage errors.
  }
  state = { ...state, forceBanner: false };
  emit();
}

export function dismissPwaSidebarCard() {
  try {
    localStorage.setItem("lirava_pwa_sidebar_dismissed", "1");
  } catch {
    // Ignore storage errors.
  }
  state = { ...state, sidebarDismissed: true };
  emit();
}

export async function triggerPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!state.prompt) return "unavailable";
  try {
    await state.prompt.prompt();
    const choice = await state.prompt.userChoice;
    if (choice.outcome === "accepted") {
      state = { ...state, prompt: null, installed: true };
      emit();
    }
    return choice.outcome;
  } catch {
    return "unavailable";
  }
}
