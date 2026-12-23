import { PageTabs, PageTab } from "@/components/ui/page-tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ExpiryControls } from "@/components/expiry-controls";
import { fetchApi } from "@/lib/api-client";
import { useAdminCapability } from "@/lib/admin-permissions";
import { companyDayBounds, formatCompanyDate } from "@/lib/company-time";
import { ui } from "@/lib/ui-text";

interface Policy {
  timezone: string; yearlyGiveCapP: number | null; yearlyGiveCapR: number | null;
  minimumCashCredits: number | null; defaultPExpiryDays: number;
  redemptionCycleMonths: number; redemptionAnchorDate: string | null;
  receiptDayOfCycle: number | null; announcement: string | null;
}
interface WalletPolicy {
  id: string; code: "P" | "R"; name: string; giveEnabled: boolean; redeemable: boolean;
  allowanceAmount: number | null; allowanceCycleDays: number; pairLimit: number | null;
  pairLimitPeriodDays: number; allowMultiRecipient: boolean; maxRecipients: number;
  expiryOptionsDays: number[]; expiryWarningDays: number[];
  outgoingTransferRules?: { isActive: boolean; sourceAmount: number; destinationAmount: number; destinationType?: { code: string } }[];
}
interface Value { id: string; valueMinor: number; currency: string; effectiveAt: string; reason: string }
interface Book { policy: Policy; wallets: WalletPolicy[]; creditValue: Value | null; versions: Value[] }
interface WalletDraft {
  code: "P" | "R"; giveEnabled: boolean; redeemable: boolean; yearlyCap: string;
  periodCap: string; periodDays: string; pairCap: string; pairDays: string; maxRecipients: string;
}
interface Draft { policy: Policy; wallets: WalletDraft[]; expiryOptions: string; expiryWarnings: string; minimum: string }
const control = "h-10 w-full rounded-md border bg-background px-3 text-sm";
const whole = (value: string, min = 0, max = 2147483647) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
const optionalCount = (value: string, min = 0) => value === "" || whole(value, min);
const optionalNumber = (value: string) => value === "" ? null : Number(value);
function daysList(value: string, min: number, maxEntries: number): number[] | null {
  if (!value.trim()) return min === 0 ? [] : null;
  const parts = value.split(",").map(part => part.trim());
  if (parts.length > maxEntries || parts.some(part => !whole(part, min, 36600))) return null;
  return [...new Set(parts.map(Number))].sort((a,b) => a-b);
}
function draftFor(book: Book): Draft {
  const p = book.wallets.find(wallet => wallet.code === "P");
  return {
    policy: { ...book.policy, timezone: "Asia/Ho_Chi_Minh" },
    wallets: book.wallets.filter(wallet => ["P", "R"].includes(wallet.code)).map(wallet => ({
      code: wallet.code,
      giveEnabled: wallet.giveEnabled && (wallet.outgoingTransferRules === undefined || wallet.outgoingTransferRules.some(rule => rule.isActive && rule.destinationType?.code === "R" && rule.sourceAmount === 1 && rule.destinationAmount === 1)),
      redeemable: wallet.redeemable,
      yearlyCap: (wallet.code === "P" ? book.policy.yearlyGiveCapP : book.policy.yearlyGiveCapR)?.toString() ?? "",
      periodCap: wallet.allowanceAmount?.toString() ?? "", periodDays: String(wallet.allowanceCycleDays),
      pairCap: wallet.pairLimit?.toString() ?? "", pairDays: String(wallet.pairLimitPeriodDays),
      maxRecipients: String(wallet.allowMultiRecipient ? wallet.maxRecipients : 1),
    })),
    expiryOptions: p?.expiryOptionsDays.join(", ") ?? "",
    expiryWarnings: p?.expiryWarningDays.filter(day => day !== 15).join(", ") ?? "",
    minimum: book.policy.minimumCashCredits?.toString() ?? "",
  };
}
function NumberField({ id, label, value, onChange, help }: { id: string; label: string; value: string; onChange: (value: string) => void; help?: string }) {
  return <div className="space-y-1"><Label htmlFor={id}>{ui(label)}</Label><Input id={id} inputMode="numeric" value={value} onChange={event => onChange(event.target.value)} />{help && <p className="text-xs text-muted-foreground">{ui(help)}</p>}</div>;
}
export function ProgramBookPage() {
  const [bookTab, setBookTab] = useState("p-credit");
  const client = useQueryClient();
  const canManage = useAdminCapability("point_type.manage"), canRunExpiry = useAdminCapability("wallet.adjust");
  const query = useQuery({ queryKey: ["program-book"], queryFn: () => fetchApi<Book>("/admin/program-book") });
  const [draft, setDraft] = useState<Draft | null>(null), [notice, setNotice] = useState("");
  const [value, setValue] = useState(""), [currency, setCurrency] = useState("VND"), [effectiveAt, setEffectiveAt] = useState(""), [reason, setReason] = useState("");
  useEffect(() => {
    if (query.data && !draft) { setDraft(draftFor(query.data)); setCurrency(query.data.creditValue?.currency ?? "VND"); }
  }, [query.data, draft]);
  const refresh = async () => {
    await Promise.all([client.invalidateQueries({ queryKey: ["program-book"] }), client.invalidateQueries({ queryKey: ["point-types"] }), client.invalidateQueries({ queryKey: ["credit-policy"] })]);
  };
  const save = useMutation({
    mutationFn: () => {
      if (!draft) throw new Error("Program Book is not loaded.");
      const p = draft.wallets.find(wallet => wallet.code === "P")!, r = draft.wallets.find(wallet => wallet.code === "R")!;
      return fetchApi("/admin/program-book", { method: "PUT", body: JSON.stringify({
        policy: { ...draft.policy, timezone: "Asia/Ho_Chi_Minh", yearlyGiveCapP: optionalNumber(p.yearlyCap), yearlyGiveCapR: optionalNumber(r.yearlyCap), minimumCashCredits: optionalNumber(draft.minimum) },
        wallets: draft.wallets.map(wallet => ({
          code: wallet.code, giveEnabled: wallet.giveEnabled, redeemable: wallet.redeemable,
          allowanceAmount: optionalNumber(wallet.periodCap), allowanceCycleDays: Number(wallet.periodDays),
          pairLimit: optionalNumber(wallet.pairCap), pairLimitPeriodDays: Number(wallet.pairDays), maxRecipients: Number(wallet.maxRecipients),
          ...(wallet.code === "P" ? { expiryOptionsDays: daysList(draft.expiryOptions, 1, 20), expiryWarningDays: [...new Set([15, ...(daysList(draft.expiryWarnings, 0, 9) ?? [])])] } : {}),
        })),
      }) });
    },
    onSuccess: async () => { setNotice(ui("Program Book saved.")); await refresh(); },
    onError: (error: Error) => setNotice(error.message),
  });
  const addValue = useMutation({
    mutationFn: () => fetchApi("/admin/credit-values", { method: "POST", body: JSON.stringify({ valueMinor: Math.round(Number(value)*100), currency, effectiveAt: companyDayBounds(effectiveAt, effectiveAt).from, reason }) }),
    onSuccess: async () => { setNotice(ui("Credit value saved. Review reward prices manually; completed redemptions keep their original value.")); setValue(""); setReason(""); await refresh(); },
    onError: (error: Error) => setNotice(error.message.includes("CREDIT_VALUE_EFFECTIVE_DATE_EXISTS") || error.message.toLowerCase().includes("credit value effective date exists") ? ui("A credit value version already exists on this effective date. Choose another date.") : error.message),
  });
  if (!draft) return query.isError ? <div role="alert" className="space-y-3 rounded-md border border-destructive/30 p-4"><p className="font-medium">{ui("Could not load Program Book.")}</p><p>{query.error instanceof Error ? query.error.message : ui("Check your connection and try again.")}</p><Button onClick={() => void query.refetch()}>{ui("Try again")}</Button></div> : <p role="status">{ui("Loading Program Book…")}</p>;
  const options = daysList(draft.expiryOptions, 1, 20);
  const missingWallet = !["P", "R"].every(code => draft.wallets.some(wallet => wallet.code === code));
  const invalidMinimum = !optionalCount(draft.minimum, 1);
  const invalidWallet = (wallet: WalletDraft) => !optionalCount(wallet.yearlyCap) || !optionalCount(wallet.periodCap) || !whole(wallet.periodDays,1,3660) || !optionalCount(wallet.pairCap) || !whole(wallet.pairDays,1,3660) || !whole(wallet.maxRecipients,1,500);
  const invalidCounts = draft.wallets.some(invalidWallet);
  const invalidExpiry = !options || !options.includes(draft.policy.defaultPExpiryDays) || daysList(draft.expiryWarnings,0,9) === null;
  const invalidReceipt = Boolean(draft.policy.redemptionCycleMonths && (!draft.policy.redemptionAnchorDate || !draft.policy.receiptDayOfCycle || !Number.isInteger(draft.policy.receiptDayOfCycle) || draft.policy.receiptDayOfCycle < 1 || draft.policy.receiptDayOfCycle > Math.min(366,31*draft.policy.redemptionCycleMonths)));
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const setPolicy = (patch: Partial<Policy>) => set({ policy: { ...draft.policy, ...patch } });
  const setWallet = (code: string, patch: Partial<WalletDraft>) => set({ wallets: draft.wallets.map(wallet => wallet.code === code ? { ...wallet, ...patch } : wallet) });
  return <div className="max-w-6xl space-y-6 pb-10">
    <div><h1 className="text-3xl font-bold">{ui("Program Book")}</h1><p className="mt-2 text-muted-foreground">{ui("Configure P/R credit, Give limits, reward receipt dates and company credit value in one place.")}</p></div>

    <p className="rounded-md bg-muted/40 p-3 text-sm">{ui("Vietnam time (UTC+7)")} · {ui("Company calendars and yearly limits use Vietnam time automatically.")}</p>
    {!canManage && <p role="status" className="rounded-md border p-3 text-sm">{ui("You have view-only access. Company policy edits require policy management access.")}</p>}
    {notice && bookTab !== "credit-value-policy" && <p role={save.isError || addValue.isError ? "alert" : "status"} className="rounded-md border p-3">{notice}</p>}
    {missingWallet && <p role="alert" className="text-destructive">{ui("Both built-in P-credit and R-credit are required. Please contact the Owner.")}</p>}
    <PageTabs label="Program Book sections" value={bookTab} onValueChange={setBookTab} tabs={[{value:"p-credit",label:"P-credit",needsAttention:invalidExpiry || draft.wallets.some(wallet => wallet.code === "P" && invalidWallet(wallet))},{value:"r-credit",label:"R-credit",needsAttention:draft.wallets.some(wallet => wallet.code === "R" && invalidWallet(wallet))},{value:"reward-policy",label:"Reward receipt and cash policy",needsAttention:invalidMinimum || invalidReceipt},{value:"credit-value-policy",label:"Company credit value"}]}>
    {(["P", "R"] as const).map(code => {
      const wallet = draft.wallets.find(item => item.code === code), stored = query.data?.wallets.find(item => item.code === code);
      if (!wallet) return null;
      const prefix = code.toLowerCase();
      return <PageTab key={code} value={`${prefix}-credit`}><Card id={`${prefix}-credit`} key={code} className={`scroll-mt-4 border-l-4 ${code === "P" ? "border-l-amber-400" : "border-l-blue-500"}`}>
        <CardHeader><CardTitle>{code}-credit{stored?.name && stored.name !== `${code}-credit` ? ` · ${stored.name}` : ""}</CardTitle><CardDescription>{ui(code === "P" ? "Project credits are seeded by Admin with an expiry for each batch. Give sends R-credit at 1:1; all reward types, including cash, are eligible." : "Recognition credits do not expire. Give sends R-credit at 1:1; redemption is limited to non-cash rewards.")}</CardDescription></CardHeader>
        <CardContent className="space-y-5"><fieldset aria-label={`${code}-credit policy`} disabled={!canManage || save.isPending} className="space-y-5">
          {code === "P" && <section className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1"><Label htmlFor="book-expiry-options">{ui("Allowed P-credit batch durations (days)")}</Label><Input id="book-expiry-options" value={draft.expiryOptions} onChange={event => set({ expiryOptions: event.target.value })} /><p className="text-xs text-muted-foreground">{ui("Separate whole-day durations with commas, for example 180, 365. Select the expiry when seeding each batch.")}</p></div>
            <div className="space-y-1"><Label htmlFor="book-expiry">{ui("Default P-credit batch expiry")}</Label><select id="book-expiry" className={control} value={draft.policy.defaultPExpiryDays} onChange={event => setPolicy({ defaultPExpiryDays: Number(event.target.value) })}>{!options?.includes(draft.policy.defaultPExpiryDays) && <option value={draft.policy.defaultPExpiryDays}>{draft.policy.defaultPExpiryDays} · {ui("Choose an allowed duration")}</option>}{options?.map(days => <option key={days} value={days}>{days} {ui("days")}</option>)}</select></div>
            <div className="space-y-1"><Label htmlFor="book-expiry-warnings">{ui("Additional expiry reminders (days)")}</Label><Input id="book-expiry-warnings" value={draft.expiryWarnings} onChange={event => set({ expiryWarnings: event.target.value })} /><p className="text-xs text-muted-foreground">{ui("The 15-day reminder is always enabled. Optional extra reminders use comma-separated whole days.")}</p></div>
          </section>}
          <div className="grid gap-3 sm:grid-cols-2"><label className="flex items-center justify-between gap-3 rounded-md border p-3"><span>{ui("Enable Give")}</span><Switch aria-label={`${code}-credit ${ui("Enable Give")}`} checked={wallet.giveEnabled} onCheckedChange={giveEnabled => setWallet(code,{ giveEnabled })} /></label><label className="flex items-center justify-between gap-3 rounded-md border p-3"><span>{ui("Enable redemption")}</span><Switch aria-label={`${code}-credit ${ui("Enable redemption")}`} checked={wallet.redeemable} onCheckedChange={redeemable => setWallet(code,{ redeemable })} /></label></div>
          <section className="grid gap-4 md:grid-cols-3">
            <NumberField id={`book-cap-${prefix}`} label={`${code}-credit yearly Give limit`} value={wallet.yearlyCap} onChange={yearlyCap => setWallet(code,{ yearlyCap })} help="Blank means no yearly limit; zero blocks Give. Each wallet has its own calendar-year limit." />
            <NumberField id={`${prefix}-period-cap`} label="Give limit per period (optional)" value={wallet.periodCap} onChange={periodCap => setWallet(code,{ periodCap })} help="Give always deducts the sender's balance. This is an additional limit, not a separate balance. Blank means no period limit; zero blocks Give." />
            <NumberField id={`${prefix}-period-days`} label="Give period length (days)" value={wallet.periodDays} onChange={periodDays => setWallet(code,{ periodDays })} />
            <NumberField id={`${prefix}-pair-cap`} label="Limit to the same recipient (optional)" value={wallet.pairCap} onChange={pairCap => setWallet(code,{ pairCap })} help="Maximum credits one member can Give to the same colleague within the rolling window. Blank means no pair limit; zero blocks Give to any recipient." />
            <NumberField id={`${prefix}-pair-days`} label="Pair limit window (days)" value={wallet.pairDays} onChange={pairDays => setWallet(code,{ pairDays })} />
            <NumberField id={`${prefix}-max-recipients`} label="Maximum recipients per Give" value={wallet.maxRecipients} onChange={maxRecipients => setWallet(code,{ maxRecipients })} help="Enter 1 for a single recipient, or up to 500 for Bulk Give. A recognition message is always required." />
          </section>
        </fieldset>
        {code === "P" && canRunExpiry && stored && <details className="rounded-md border p-3"><summary className="cursor-pointer font-medium">{ui("P-credit expiry operations")}</summary><p className="my-3 text-sm text-muted-foreground">{ui("Expiry runs change member balances. Use these controls only for expiry operations and corrections.")}</p><ExpiryControls pointTypeId={stored.id} /></details>}
        </CardContent>
      </Card></PageTab>;
    })}
    <PageTab value="reward-policy"><Card id="reward-policy"><CardHeader><CardTitle>{ui("Reward receipt and cash policy")}</CardTitle><CardDescription>{ui("Redemption remains open during each cycle. Rewards become available on the fixed receipt day. Cash rewards accept P-credit only.")}</CardDescription></CardHeader>
      <CardContent><fieldset disabled={!canManage || save.isPending} className="grid gap-4 md:grid-cols-2">
        <div><Label htmlFor="book-cycle">{ui("Reward receipt cycle")}</Label><select id="book-cycle" className={control} value={draft.policy.redemptionCycleMonths} onChange={event => setPolicy({ redemptionCycleMonths: Number(event.target.value) })}>{[[0,"Not configured"],[1,"Monthly"],[3,"Quarterly"],[6,"Twice a year"],[12,"Yearly"]].map(([value,label]) => <option key={value} value={value}>{ui(String(label))}</option>)}</select></div>
        <div><Label htmlFor="book-anchor">{ui("First reward receipt cycle starts on")}</Label><Input id="book-anchor" type="date" value={draft.policy.redemptionAnchorDate ?? ""} onChange={event => setPolicy({ redemptionAnchorDate: event.target.value || null })} /></div>
        <NumberField id="book-receipt" label="Receipt day within each reward cycle" value={draft.policy.receiptDayOfCycle?.toString() ?? ""} onChange={value => setPolicy({ receiptDayOfCycle: value ? Number(value) : null })} help="Day 1 is the cycle start. Requests after receipt day settle in the next cycle. Short periods use their last day." />
        <NumberField id="book-minimum" label="Minimum credits for cash redemption" value={draft.minimum} onChange={minimum => set({ minimum })} help="Blank disables this minimum. Otherwise enter a positive whole number (at least 1). Cash rewards accept P-credit only." />
        <div className="md:col-span-2"><Label htmlFor="book-announcement">{ui("Member announcement")}</Label><Textarea id="book-announcement" value={draft.policy.announcement ?? ""} onChange={event => setPolicy({ announcement: event.target.value || null })} /></div>
      </fieldset></CardContent>
    </Card></PageTab>
    <PageTab value="credit-value-policy"><Card id="credit-value-policy"><CardHeader><CardTitle>{ui("Company credit value")}</CardTitle><CardDescription>{ui("One company-wide value applies to cash redemption. Add a dated version; completed redemptions keep their saved value. Review reward prices manually after each change.")}</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{ui("Versions can be added in any date order. Each effective date must be unique; completed redemptions keep their saved value.")}</p>
        <p>{query.data?.creditValue ? `1 credit = ${(query.data.creditValue.valueMinor/100).toLocaleString()} ${query.data.creditValue.currency}` : ui("Credit value has not been configured. Cash redemption is unavailable until Super Admin sets it.")}</p>
        {query.data?.creditValue && new Date(query.data.creditValue.effectiveAt).getTime() < Date.now()-365*86400000 && <p className="rounded-md border border-amber-300 p-3">{ui("The company credit value is due for its annual review.")}</p>}
        {canManage && <div className="grid gap-3 md:grid-cols-2"><div><Label htmlFor="credit-value">{ui("Value of one credit")}</Label><Input id="credit-value" inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} /><p className="text-xs text-muted-foreground">{ui("Money value may include up to two decimal places. Credit counts must be whole numbers.")}</p></div><div><Label htmlFor="credit-currency">{ui("Currency")}</Label><Input id="credit-currency" maxLength={3} value={currency} onChange={event => setCurrency(event.target.value.toUpperCase())} /></div><div><Label htmlFor="credit-effective">{ui("Effective at (Vietnam time)")}</Label><Input id="credit-effective" type="date" value={effectiveAt} onChange={event => setEffectiveAt(event.target.value)} /></div><div><Label htmlFor="credit-reason">{ui("Reason")}</Label><Input id="credit-reason" value={reason} onChange={event => setReason(event.target.value)} /></div><Button disabledReason={ui(addValue.isPending ? "Saving…" : "Enter a positive credit value, a three-letter currency, an effective date and a reason of at least 5 characters.")} disabled={addValue.isPending || !/^\d+(\.\d{1,2})?$/.test(value) || Number(value)<=0 || !/^[A-Z]{3}$/.test(currency) || !effectiveAt || reason.trim().length<5} onClick={() => addValue.mutate()}>{ui("Add credit value version")}</Button></div>}
        {notice && bookTab !== "credit-value-policy" && <p role={addValue.isError ? "alert" : "status"} className="rounded-md border p-3">{notice}</p>}
        <div className="max-h-80 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>{ui("Effective at (Vietnam time)")}</th><th>{ui("Value of one credit")}</th><th>{ui("Reason")}</th></tr></thead><tbody>{query.data?.versions.map(version => <tr key={version.id} className="border-t"><td className="p-2">{formatCompanyDate(version.effectiveAt)}</td><td>{(version.valueMinor/100).toLocaleString()} {version.currency}</td><td>{version.reason}</td></tr>)}</tbody></table></div>
      </CardContent>
    </Card></PageTab>
    </PageTabs>
    {invalidCounts && <p role="alert" className="text-destructive">{ui("Decimals and commas are not allowed. Enter a whole number.")}</p>}
    {invalidMinimum && <p role="alert" className="text-destructive">{ui("Leave the cash minimum blank, or enter a whole number of at least 1.")}</p>}
    {invalidExpiry && <p role="alert" className="text-destructive">{ui("Enter valid whole-day expiry lists and choose a default from the allowed P-credit durations.")}</p>}
    {invalidReceipt && <p role="alert" className="text-destructive">{ui("Set the cycle start and a whole-number receipt day within the selected cycle.")}</p>}
    {canManage && bookTab !== "credit-value-policy" && <Button disabledReason={ui(save.isPending ? "Saving…" : missingWallet ? "Both P-credit and R-credit must be available." : invalidCounts ? "Review the credit limits and period lengths. Enter whole numbers within the displayed limits." : invalidMinimum ? "Review the cash minimum above." : invalidExpiry ? "Choose an allowed P-credit duration as the default and check the expiry reminder days." : "Set a valid cycle start and receipt day.")} disabled={save.isPending || missingWallet || invalidCounts || invalidMinimum || invalidExpiry || invalidReceipt} onClick={() => save.mutate()}>{ui(save.isPending ? "Saving…" : "Save Program Book")}</Button>}

  </div>;
}
