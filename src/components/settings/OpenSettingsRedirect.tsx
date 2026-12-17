"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { setConnectorResult } from "@/lib/settings-modal";

/**
 * For old settings addresses (and the page an app provider sends people back to after connecting):
 * opens the matching section on the full settings page. A "?result=connected|failed"
 * in the address is passed on so the Connections tab can say how the connection went.
 */
export default function OpenSettingsRedirect({ tab }: { tab: string }) {
  const router = useRouter();
  const result = useSearchParams().get("result");

  useEffect(() => {
    if (result === "connected" || result === "failed") setConnectorResult(result);
    router.replace(`/settings?tab=${encodeURIComponent(tab)}`);
  }, [router, result, tab]);

  return null;
}
