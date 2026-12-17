"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED_KEY = "lirava_pwa_install_dismissed";

export default function PwaManager() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const isDismissed = () => {
      try {
        return localStorage.getItem(DISMISSED_KEY) === "1";
      } catch {
        return false;
      }
    };

    const onBeforeInstall = (event: Event) => {
      if (isDismissed()) return;
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installPrompt || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Ignore storage errors in private mode.
    }
  };

  const install = async () => {
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
    } catch {
      // Ignore cancelled prompt errors.
    }
  };

  return (
    <div className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-4 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border border-border bg-card/95 p-3 text-foreground shadow-elevated backdrop-blur-md sm:left-auto sm:bottom-5 sm:right-5">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-foreground">Install Lirava</div>
        <div className="truncate text-[11.5px] text-foreground/60">Add to your home screen for quick access</div>
      </div>
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
      >
        <Download className="size-3.5" />
        Install
      </button>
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
