import { useState } from "react";
import { copyText } from "../lib/clipboard";
import { useCustomerCopy } from "../lib/customer-copy";

export function VoucherCode({ code }: { code: string }) {
  const copy = useCustomerCopy();
  const [message, setMessage] = useState("");
  return <div className="my-2 rounded-lg border border-[var(--color-border)] p-3"><p className="text-xs">{copy("Your voucher code", "Mã voucher của bạn")}</p><div className="flex flex-wrap items-center gap-2"><code className="break-all font-mono font-semibold">{code}</code><button type="button" className="min-h-10 rounded border px-3 text-xs" onClick={()=>{void copyText(code).then(()=>setMessage(copy("Copied", "Đã sao chép"))).catch(()=>setMessage(copy("Copy is unavailable. Select the code to copy it.", "Không sao chép được. Hãy chọn mã để sao chép thủ công.")));}}>{copy("Copy code", "Sao chép mã")}</button></div>{message && <p role="status" className="text-xs">{message}</p>}</div>;
}
