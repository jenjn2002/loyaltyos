import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ui } from "@/lib/ui-text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

interface PageTabDefinition { value: string; label: string; show?: boolean; needsAttention?: boolean }
const ActivePageTab = createContext("");

/** Keep panels mounted so local form state and file selections survive tab changes. */
export function PageTabs({ tabs, children, label, value, onValueChange, defaultValue }: {
  tabs: PageTabDefinition[]; children: ReactNode; label: string;
  value?: string; onValueChange?: (value: string) => void; defaultValue?: string;
}): JSX.Element {
  const visible = tabs.filter(tab => tab.show !== false);
  const [internal, setInternal] = useState(defaultValue ?? visible[0]?.value ?? "");
  const requested = value ?? internal;
  const active = visible.some(tab => tab.value === requested) ? requested : visible[0]?.value ?? "";
  const select = useCallback((next: string) => { setInternal(next); onValueChange?.(next); }, [onValueChange]);
  const keys = visible.map(tab => tab.value).join("|");
  useEffect(() => {
    const followHash = () => {
      let id: string;
      try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
      if (!id) return;
      const panel = document.getElementById(id)?.closest<HTMLElement>("[data-page-tab]")?.dataset.pageTab;
      const target = keys.split("|").find(key => key === id || key === panel);
      if (target) select(target);
    };
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
    // Tab identity changes require rechecking links; field edits must not reset selection.
  }, [keys, select]);
  return <ActivePageTab.Provider value={active}>
    <Tabs value={active} onValueChange={select} className="space-y-4">
      {visible.length > 0 && <TabsList aria-label={ui(label)} className="grid h-auto w-full grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:justify-start">
        {visible.map(tab => <TabsTrigger key={tab.value} value={tab.value} className="min-h-10 min-w-0 flex-1 gap-2 whitespace-normal px-3 text-center text-xs sm:flex-none sm:text-sm">
          {ui(tab.label)}{tab.needsAttention && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" title={ui("Needs attention")} aria-label={ui("Needs attention")} />}
        </TabsTrigger>)}
      </TabsList>}
      {children}
    </Tabs>
  </ActivePageTab.Provider>;
}

export function PageTab({ value, children }: { value: string; children: ReactNode }): JSX.Element {
  const active = useContext(ActivePageTab);
  return <TabsContent value={value} forceMount hidden={active !== value} data-page-tab={value} className="space-y-4 data-[state=inactive]:hidden">{children}</TabsContent>;
}
