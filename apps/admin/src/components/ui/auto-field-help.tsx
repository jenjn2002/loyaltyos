import { ui } from "@/lib/ui-text";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

const FIELD_DEFINITIONS: [RegExp, string][] = [
  [
    /point type|wallet|credit type/i,
    "Choose P-credit or R-credit. P expires per Seed batch; R never expires. The selected wallet determines Give and Redeem eligibility.",
  ],
  [
    /code/i,
    "A stable identifier used by APIs and imports. Configuration keys are generated automatically; existing identifiers remain in history.",
  ],
  [
    /unit label/i,
    "The singular or collective unit shown beside balances, for example points, credits or tokens.",
  ],
  [
    /expiry mode/i,
    "P-credit expiry is assigned to each Seed batch using an allowed duration. R-credit never expires.",
  ],
  [
    /api key.*expiry|expiry.*api key|key expiry|expires in.*key/i,
    "Controls how long this API key is accepted for authentication. After it expires, requests using the key are rejected; this does not affect member point expiry.",
  ],
  [
    /point.*(?:balance|amount|expiry|points?|cost|value)|(?:balance|amount|expiry|points?|cost|value).*point/i,
    "The points or balance for the selected point type. The point type’s rules govern its use and expiry.",
  ],
  [
    /point expiry reminder|wallet expiry warning|expiry reminder/i,
    "Days before unspent point value expires when the member should receive a reminder.",
  ],
  [/expiry|expires/i, "The date or duration after which this configured item or value is no longer valid."],
  [/warning/i, "The timing or threshold used for this warning."],
  [
    /allowance/i,
    "An optional limit on how much owned credit can be Given in a period. Give still deducts the sender’s wallet; the limit does not create credits.",
  ],
  [/carry.?over/i, "When enabled, unused Give limit carries into the next limit period. This does not add or reset wallet credits."],
  [
    /source/i,
    "The wallet used for this operation. Give deducts existing credits from the sender’s selected wallet.",
  ],
  [
    /destination|target/i,
    "The point type received by the recipient. Only explicitly enabled source-to-target paths are allowed.",
  ],
  [
    /ratio|source amount|destination amount/i,
    "Give transfers P-credit to R-credit or R-credit to R-credit at a 1:1 ratio.",
  ],
  [
    /pair limit/i,
    "Maximum value one giver may send to the same recipient during the configured period.",
  ],
  [/recipient/i, "The member who receives the configured destination point type."],
  [
    /message/i,
    "Explanation shown with the transaction; it may be required for recognition Give operations.",
  ],
  [/category/i, "A reporting label used to group rewards, recognition or transactions."],
  [/primary/i, "The default point type used when an integration does not explicitly provide one."],
  [
    /member profile|show.*profile/i,
    "Controls whether this point type appears in member-facing balance views.",
  ],
  [
    /zero balance/i,
    "Controls whether a visible wallet is shown before the member has received any value.",
  ],
  [
    /negative balance/i,
    "P-credit, R-credit and the company bank cannot go below zero. Operations that exceed the available balance are blocked.",
  ],
  [
    /manual adjustment/i,
    "Allows authorized operators to add or remove value manually with a mandatory reason and audit entry.",
  ],
  [/bank/i, "The company’s total unallocated credit bank. Seed deducts from this pool and assigns P-credit or R-credit to the employee."],
  [
    /give/i,
    "Member-to-member transfer or recognition governed by the configured transfer matrix and limits.",
  ],
  [/redeem/i, "Allows this point type to pay for configured rewards."],
  [
    /exchange|payout/i,
    "New credit spending uses Redeem in The Collection. Separate Exchange records are retained for historical lookup.",
  ],
  [/cash/i, "Cash vouchers are redeemed using P-credit only. Their value uses the company credit value effective at confirmation."],
  [
    /balance|amount|points|cost|value/i,
    "The numeric quantity applied to this operation; use the units and limits shown with the field.",
  ],
  [
    /reason|description|note/i,
    "Human-readable context retained for users, reporting and audit review.",
  ],
  [
    /status|active/i,
    "Controls whether this item can currently be used. Historical records remain available when inactive.",
  ],
  [/role|permission/i, "Determines which administrative actions this user can view or perform."],
  [
    /email/i,
    "The member or administrator email address used for identification and communication.",
  ],
  [/phone/i, "The contact telephone number stored on the member profile."],
  [/first name/i, "The member’s given name shown in profile and recognition views."],
  [/last name/i, "The member’s family name shown in profile and recognition views."],
  [
    /department/i,
    "The organizational department used for profile display, filtering and reporting.",
  ],
  [/locale|language/i, "The language used for this user’s interface and localized notifications."],
  [/date|start|end/i, "The effective date or time boundary for this configuration."],
  [/name|title/i, "The human-readable name shown to administrators and members."],
];

function definitionFor(label: string): string {
  const clean = label.replace(/\s+/g, " ").replace(/\?$/, "").trim();
  const matched = FIELD_DEFINITIONS.find(([pattern]) => pattern.test(clean));
  return matched ? ui(matched[1]) : `Defines how “${clean || ui("this field")}” is used by this configuration.`;
}

function associatedLabel(control: HTMLElement): HTMLLabelElement | null {
  const closest = control.closest("label");
  if (closest instanceof HTMLLabelElement) return closest;
  if (!control.id) return null;
  return (
    Array.from(document.querySelectorAll("label")).find(
      (candidate) => candidate.htmlFor === control.id,
    ) ?? null
  );
}

function visibleLabelText(label: HTMLLabelElement): string {
  const textOnlyLabel = label.cloneNode(true) as HTMLLabelElement;
  textOnlyLabel
    .querySelectorAll(
      'input, select, textarea, button, [role="combobox"], [role="switch"], [role="checkbox"], [role="radio"], [data-field-help-ignore]',
    )
    .forEach((control) => control.remove());
  return (textOnlyLabel.textContent ?? "").replace(/\s+/g, " ").trim();
}

function attachHelp(control: HTMLElement): void {
  if (control.dataset.fieldHelpAttached === "true") return;
  control.dataset.fieldHelpAttached = "true";
  const label = associatedLabel(control);
  const explicit = control.dataset.help ?? label?.dataset.help;
  const labelText =
    explicit ??
    (label ? visibleLabelText(label) : undefined) ??
    control.getAttribute("aria-label") ??
    control.getAttribute("placeholder") ??
    control.getAttribute("name") ??
    "this field";
  const description = explicit ?? definitionFor(labelText);
  // Only decorate React-owned nodes. Re-parenting labels makes reconciliation
  // nondeterministic when a form adds, removes, or updates fields.
  if (label) {
    label.classList.add("auto-field-help-label");
    label.dataset.helpDescription = description;
    label.title = description;
  } else {
    control.title = description;
  }
}

function scanFields(): void {
  document
    .querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]), select, textarea, [role="combobox"], [role="switch"], [role="checkbox"], [role="radio"]',
    )
    .forEach(attachHelp);
}

/** Guarantees a keyboard-accessible ? definition beside every form control, including dynamic fields. */
export function AutoFieldHelp(): null {
  const { i18n } = useTranslation();
  useEffect(() => {
    let queued = false;
    const scheduleScan = (): void => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        scanFields();
      });
    };
    scanFields();
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      document.querySelectorAll<HTMLElement>("[data-field-help-attached]").forEach((node) => {
        delete node.dataset.fieldHelpAttached;
      });
      document.querySelectorAll<HTMLLabelElement>(".auto-field-help-label").forEach((label) => {
        label.classList.remove("auto-field-help-label");
        delete label.dataset.helpDescription;
        label.removeAttribute("title");
      });
    };
  }, [i18n.language]);
  return null;
}
