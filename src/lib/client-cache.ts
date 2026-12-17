"use client";

import { listMatters } from "@/app/actions";
import type { Matter } from "@/lib/types";

let mattersRequest: Promise<Matter[]> | null = null;
const mattersListeners = new Set<() => void>();

/** Share one matters request across the home page, sidebar and matter pickers. */
export function getClientMatters(): Promise<Matter[]> {
  if (!mattersRequest) {
    mattersRequest = listMatters().catch((error) => {
      mattersRequest = null;
      throw error;
    });
  }
  return mattersRequest;
}

/** Subscribe to matter list invalidations (creation, archive, restore, delete). */
export function subscribeClientMatters(listener: () => void): () => void {
  mattersListeners.add(listener);
  return () => {
    mattersListeners.delete(listener);
  };
}

/** Clear after a matter is created, archived, restored or deleted. */
export function invalidateClientMatters() {
  mattersRequest = null;
  mattersListeners.forEach((listener) => listener());
}

