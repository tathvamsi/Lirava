"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { dismissPwaInstallBanner, initPwaListeners, triggerPwaInstall, usePwaInstall } from "@/lib/pwa";

const DISMISSED_KEY = "lirava_pwa_install_dismissed";

export default function PwaManager() {
  const { prompt, installed, isIos, forceBanner } = usePwaInstall();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    initPwaListeners();
  }, []);

  if (installed || (dismissed && !forceBanner)) return null;
  if (!prompt && !isIos) return null;

  if (!forceBanner) {
    try {
      if (typeof window !== "undefined" && localStorage.getItem(DISMISSED_KEY) === "1") {
        return null;
      }
    } catch {
      // Ignore storage errors in private mode.
    }
  }

  const dismiss = () => {
    setDismissed(true);
    dismissPwaInstallBanner();
  };

  return (
    <div className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-border bg-card/95 p-3 text-foreground shadow-elevated backdrop-blur-md sm:left-auto sm:bottom-5 sm:right-5">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-foreground">Install Lirava app</div>
        {prompt ? (
          <div className="truncate text-[11.5px] text-foreground/60">Add to your home screen for quick access</div>
        ) : (
          <div className="flex items-center gap-1 text-[11.5px] text-foreground/65">
            <span>Tap</span>
            <Share className="inline size-3.5 shrink-0 text-brand-readable" />
            <span>then &ldquo;Add to Home Screen&rdquo;</span>
          </div>
        )}
      </div>
      {prompt && (
        <button
          type="button"
          onClick={() => void triggerPwaInstall()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          <Download className="size-3.5" />
          Install
        </button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install prompt"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground/50 hover:bg-highlight hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
