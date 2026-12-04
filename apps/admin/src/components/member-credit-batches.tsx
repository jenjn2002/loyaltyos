import { useState } from "react";
import { ui } from "@/lib/ui-text";
import { COMPANY_TIMEZONE } from "@/lib/company-time";
import type { MemberPointWallet } from "@/types";

export function MemberCreditBatches({ wallet }: { wallet: MemberPointWallet }): JSX.Element | null {
  const [open,setOpen] = useState(false);
  if (wallet.code !== "P") return null;
  const batches = wallet.creditBatches ?? [];
  const withoutExpiry = Math.max(0,wallet.balance-batches.reduce((sum,batch)=>sum+batch.remainingAmount,0));
  return <details className="mt-2 text-xs" onToggle={e=>setOpen(e.currentTarget.open)}><summary className="cursor-pointer text-primary">{ui("P-credit batches and expiry")} ({batches.length})</summary>
    {open && <>{withoutExpiry > 0 && <p className="py-2">{ui("Credits without a recorded expiry")}: {withoutExpiry.toLocaleString()}</p>}{batches.length ? <div className="mt-2 max-h-72 overflow-auto"><table className="w-full text-left"><thead><tr><th className="p-2">{ui("Granted at")}</th><th className="p-2">{ui("Remaining credits")}</th><th className="p-2">{ui("Expires at (Vietnam time)")}</th></tr></thead><tbody>{batches.map(batch=><tr className="border-t" key={batch.id}><td className="p-2">{batch.grantedAt ? new Date(batch.grantedAt).toLocaleString(undefined,{timeZone:COMPANY_TIMEZONE}):"—"}</td><td className="p-2">{batch.remainingAmount.toLocaleString()} {wallet.unitLabel}</td><td className="p-2">{new Date(batch.expiresAt).toLocaleString(undefined,{timeZone:COMPANY_TIMEZONE})}</td></tr>)}</tbody></table></div> : <p className="py-2 text-muted-foreground">{ui("No remaining expiring batches.")}</p>}</>}
  </details>;
}
