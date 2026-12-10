"use client";

import { listMatters } from "@/app/actions";
import type { Matter } from "@/lib/types";

let mattersRequest: Promise<Matter[]> | null = null;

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

/** Clear after a matter is created, archived, restored or deleted. */
export function invalidateClientMatters() {
  mattersRequest = null;
}

