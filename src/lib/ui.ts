"use client";

import { useSyncExternalStore } from "react";

// Tiny UI state shared across the layout:
// 1. Mobile drawer open state (phones / narrow screens)
let drawerOpen = false;
// 2. Desktop sidebar collapsed state (Claude-style shrink & expand)
let desktopCollapsed = false;

export const SIDEBAR_WIDTH_MIN = 220;
export const SIDEBAR_WIDTH_MAX = 420;
export const SIDEBAR_WIDTH_DEFAULT = 280;

export function clampSidebarWidth(value: number): number {
  return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(value)));
}

let sidebarWidth = SIDEBAR_WIDTH_DEFAULT;

if (typeof window !== "undefined") {
  try {
    const saved = localStorage.getItem("soli:sidebar-collapsed");
    if (saved !== null) {
      desktopCollapsed = saved === "true";
    }
    const savedWidth = Number(localStorage.getItem("soli:sidebar-width"));
    if (Number.isFinite(savedWidth)) sidebarWidth = clampSidebarWidth(savedWidth);
  } catch {}
}

const drawerListeners = new Set<() => void>();
const desktopListeners = new Set<() => void>();
const sidebarWidthListeners = new Set<() => void>();

export function setSidebarOpen(value: boolean) {
  if (drawerOpen === value) return;
  drawerOpen = value;
  for (const l of drawerListeners) l();
}

export function useSidebarOpen(): boolean {
  return useSyncExternalStore(
    (l) => (drawerListeners.add(l), () => drawerListeners.delete(l)),
    () => drawerOpen,
    () => false,
  );
}

export function setSidebarCollapsed(value: boolean) {
  if (desktopCollapsed === value) return;
  desktopCollapsed = value;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("soli:sidebar-collapsed", String(value));
    } catch {}
  }
  for (const l of desktopListeners) l();
}

export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(
    (l) => (desktopListeners.add(l), () => desktopListeners.delete(l)),
    () => desktopCollapsed,
    () => false,
  );
}

export function setSidebarWidth(value: number) {
  const next = clampSidebarWidth(value);
  if (sidebarWidth === next) return;
  sidebarWidth = next;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("soli:sidebar-width", String(next));
    } catch {}
  }
  for (const listener of sidebarWidthListeners) listener();
}

export function useSidebarWidth(): number {
  return useSyncExternalStore(
    (listener) => (sidebarWidthListeners.add(listener), () => sidebarWidthListeners.delete(listener)),
    () => sidebarWidth,
    () => SIDEBAR_WIDTH_DEFAULT,
  );
}

export function toggleSidebar() {
  if (typeof window !== "undefined" && window.innerWidth < 768) {
    setSidebarOpen(!drawerOpen);
  } else {
    setSidebarCollapsed(!desktopCollapsed);
  }
}
