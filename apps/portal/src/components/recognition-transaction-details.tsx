import { ui } from "@/lib/ui-text";
import type { RecognitionFeedItem } from "../types";

export function recognitionAmount(item: RecognitionFeedItem): number {
  if (item.action !== "GIVE_ALLOWANCE_OUT") return item.amount;
  const amount = Number(item.metadata?.allowanceSpent ?? 0);
  return Number.isFinite(amount) ? -amount : item.amount;
}

export function recognitionCounterpartyLabel(
  counterparty: RecognitionFeedItem["counterparty"],
): string {
  if (!counterparty) return ui("Unknown member");
  const name = [counterparty.firstName, counterparty.lastName].filter(Boolean).join(" ");
  if (name && counterparty.email) return `${name} · ${counterparty.email}`;
  return name || counterparty.email || ui("Unknown member");
}

export function recognitionDirection(action: string): string {
  return action === "GIVE_IN" ? ui("Received from") : ui("Given to");
}

export function RecognitionTransactionDetails({
  item,
}: {
  item: RecognitionFeedItem;
}): JSX.Element {
  const amount = recognitionAmount(item);
  const action = item.action === "GIVE_IN" ? ui("Received") : ui("Given");

  return (
    <details className="mt-2 border-t border-[var(--color-border)] pt-2">
      <summary className="cursor-pointer text-xs font-semibold text-[var(--color-primary)]">
        {ui("View transaction")}
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-[var(--color-text-secondary)]">{ui("Transaction ID")}</dt>
        <dd className="break-all font-mono">{item.id}</dd>
        <dt className="text-[var(--color-text-secondary)]">{ui("Action")}</dt>
        <dd>{action}</dd>
        <dt className="text-[var(--color-text-secondary)]">{ui("Counterparty")}</dt>
        <dd>{recognitionDirection(item.action)} {recognitionCounterpartyLabel(item.counterparty)}</dd>
        <dt className="text-[var(--color-text-secondary)]">{ui("Point type")}</dt>
        <dd>{item.pointType.name} ({item.pointType.code})</dd>
        <dt className="text-[var(--color-text-secondary)]">{ui("Amount")}</dt>
        <dd>{amount > 0 ? "+" : ""}{amount.toLocaleString()} {item.pointType.unitLabel}</dd>
        <dt className="text-[var(--color-text-secondary)]">{ui("Balance after")}</dt>
        <dd>{item.balanceAfter.toLocaleString()} {item.pointType.unitLabel}</dd>
        <dt className="text-[var(--color-text-secondary)]">{ui("Date and time")}</dt>
        <dd>{new Date(item.createdAt).toLocaleString()}</dd>
        {item.reason && <><dt className="text-[var(--color-text-secondary)]">{ui("Reason")}</dt><dd>{item.reason}</dd></>}
      </dl>
    </details>
  );
}
