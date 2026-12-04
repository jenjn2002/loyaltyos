import { ui } from "@/lib/ui-text";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

const DEFINITIONS: [RegExp, string][] = [
  [
    /wallet|point type|credit type/i,
    "The balance type used for this action. Its expiry, transfer and redemption rules are configured by the program administrator.",
  ],
  [/recipient/i, "The member who will receive the selected destination point type."],
  [/message/i, "Context shown to the recipient and retained with the recognition transaction."],
  [/category/i, "A label that groups this recognition for reporting."],
  [/amount|points|value/i, "The number of points or credits used for this action."],
  [
    /exchange|payout/i,
    "New credit spending uses Redeem in The Collection. Separate Exchange records are retained for historical lookup.",
  ],
  [/language|locale/i, "The language used by the portal and supported notifications."],
  [/email/i, "The email address used to identify and contact you."],
  [/first name/i, "Your given name shown in your profile and recognition activity."],
  [/last name/i, "Your family name shown in your profile and recognition activity."],
  [/department/i, "Your organizational department shown on your profile."],
  [/photo/i, "An optional image URL used for your profile picture."],
  [/notification/i, "Controls whether this notification channel or topic is enabled for you."],
  [/reward/i, "The reward option and eligible point type used for redemption."],
];

function labelFor(control: HTMLElement): HTMLLabelElement | null {
  const closest = control.closest("label");
  if (closest instanceof HTMLLabelElement) return closest;
  if (!control.id) return null;
  return (
    Array.from(document.querySelectorAll("label")).find(
      (candidate) => candidate.htmlFor === control.id,
    ) ?? null
  );
}

function attach(control: HTMLElement): void {
  if (control.dataset.fieldHelpAttached === "true") return;
  control.dataset.fieldHelpAttached = "true";
  const label = labelFor(control);
  const raw =
    control.dataset.help ??
    label?.dataset.help ??
    label?.textContent ??
    control.getAttribute("aria-label") ??
    control.getAttribute("placeholder") ??
    control.getAttribute("name") ??
    "this field";
  const clean = raw.replace(/\s+/g, " ").replace(/\?$/, "").trim();
  const description =
    control.dataset.help ??
    label?.dataset.help ??
    DEFINITIONS.find(([pattern]) => pattern.test(clean))?.[1] ??
    `Defines how “${clean || ui("this field")}” is used for this action.`;
  // Only decorate React-owned nodes. Re-parenting labels caused intermittent
  // reconciliation crashes on dynamic forms such as the Credits page.
  if (label) {
    label.classList.add("auto-field-help-label");
    label.dataset.helpDescription = ui(description);
    label.title = ui(description);
  } else {
    control.title = ui(description);
  }
}

function scan(): void {
  document
    .querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]), select, textarea, [role="combobox"], [role="switch"], [role="checkbox"], [role="radio"]',
    )
    .forEach(attach);
}

export function AutoFieldHelp(): null {
  const { i18n } = useTranslation();
  useEffect(() => {
    let queued = false;
    const schedule = (): void => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => {
        queued = false;
        scan();
      });
    };
    scan();
    const observer = new MutationObserver(schedule);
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
