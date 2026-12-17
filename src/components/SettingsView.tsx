"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "./SettingsKit";
import { TABS, type TabGroup } from "./settings/registry";

const PAGE_GROUPS: Array<{ id: TabGroup; label: string }> = [
  { id: "settings", label: "Account & preferences" },
  { id: "customize", label: "Workspace" },
  { id: "library", label: "Your library" },
  { id: "legal", label: "Privacy" },
];

/** The /settings page: the same tabs as the settings dialog, for direct links and the connector pages. */
export default function SettingsView() {
  const requested = useSearchParams().get("tab");
  const active = TABS.find((t) => t.id === requested) ?? TABS[0];
  const Panel = active.panel;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="rails mx-auto min-h-full max-w-[1080px] px-4 pb-16 sm:px-8">
        <PageHeader eyebrow="Settings" title="Settings & workspace" description="Manage your account, preferences, connected tools, and saved work." />

        <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
          <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto overscroll-contain px-1 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0">
            {PAGE_GROUPS.map((group) => (
              <div key={group.id} className="flex gap-1 md:flex-col">
                <p className="hidden px-2.5 pt-3 pb-1 text-[12px] font-medium text-foreground/55 md:block">{group.label}</p>
                {TABS.filter((tab) => tab.group === group.id).map((tab) => {
                  const Icon = tab.icon;
                  const on = tab.id === active.id;
                  return (
                    <Link
                      key={tab.id}
                      href={`/settings?tab=${tab.id}`}
                      replace
                      scroll={false}
                      aria-current={on ? "page" : undefined}
                      className={`tap-target flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] whitespace-nowrap transition-colors ${on ? "bg-highlight font-medium text-foreground" : "text-foreground/75 hover:bg-highlight hover:text-foreground"}`}
                    >
                      <Icon className="size-4" strokeWidth={1.75} />
                      {tab.label}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="min-w-0">
            <Panel />
          </div>
        </div>
      </div>
    </div>
  );
}
