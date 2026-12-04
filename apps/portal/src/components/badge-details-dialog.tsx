import { Award, Lock, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { useCustomerCopy } from "../lib/customer-copy";

export interface BadgeDetailsItem {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  unlocked: boolean;
  awardedAt?: string | null;
  currentValue?: number;
  targetValue?: number;
}

export function BadgeDetailsDialog({
  badges, selectedId, onSelect, onClose, title,
}: {
  badges: BadgeDetailsItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  title?: string;
}) {
  const copy = useCustomerCopy();
  const { i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  const selected = badges.find(badge => badge.id === selectedId) ?? badges[0];

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  if (!selected) return null;
  const groups = [
    { label: copy("Unlocked", "Đã nhận"), items: badges.filter(badge => badge.unlocked) },
    { label: copy("Available to unlock", "Chưa mở khóa"), items: badges.filter(badge => !badge.unlocked) },
  ];

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={headingId}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-0 text-[var(--color-text)] shadow-xl backdrop:bg-black/50"
    >
      <div className="relative grid md:min-h-[28rem] md:grid-cols-[15rem_minmax(0,1fr)]">
        <button type="button" onClick={onClose} aria-label={copy("Close badge details", "Đóng chi tiết huy hiệu")} className="absolute right-3 top-3 z-10 rounded-lg p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <aside className="border-b border-[var(--color-border)] p-5 md:border-b-0 md:border-r">
          <h2 id={headingId} className="pr-8 text-lg font-semibold">{title ?? copy("Badges", "Huy hiệu")}</h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{copy("Select a badge to see its description.", "Chọn một huy hiệu để xem mô tả.")}</p>
          <div className="mt-5 max-h-44 space-y-5 overflow-y-auto md:max-h-[65dvh]">
            {groups.filter(group => group.items.length > 0).map(group => (
              <section key={group.label} aria-label={group.label}>
                <h3 className="mb-2 text-xs font-medium text-[var(--color-text-secondary)]">{group.label}</h3>
                <div className="flex flex-wrap gap-2">
                  {group.items.map(badge => (
                    <button
                      key={badge.id} type="button" aria-label={badge.name} title={badge.name}
                      aria-pressed={badge.id === selected.id} onClick={() => onSelect(badge.id)}
                      className={`flex h-12 w-12 items-center justify-center rounded-xl border bg-[var(--color-surface-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${badge.id === selected.id ? "border-[var(--color-primary)]" : "border-[var(--color-border)] hover:border-[var(--color-text-secondary)]"}`}
                    >
                      {badge.imageUrl ? <img src={badge.imageUrl} alt="" className={`h-8 w-8 rounded-full object-cover ${badge.unlocked ? "" : "grayscale opacity-60"}`} /> : <Award aria-hidden="true" className={`h-7 w-7 ${badge.unlocked ? "text-[var(--color-primary)]" : "text-[var(--color-text-secondary)]"}`} />}
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </aside>
        <article className="min-w-0 px-6 pb-8 pt-12 md:px-8 md:pt-14">
          <div className="flex flex-col items-center text-center">
            {selected.imageUrl ? <img src={selected.imageUrl} alt="" className={`h-28 w-28 rounded-full object-cover ${selected.unlocked ? "" : "grayscale"}`} /> : <Award className="h-28 w-28 text-[var(--color-primary)]" aria-hidden="true" />}
            <h3 className="mt-5 break-words text-2xl font-bold">{selected.name}</h3>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-[var(--color-text-secondary)]">
              {!selected.unlocked && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              {selected.unlocked ? copy("Unlocked", "Đã nhận") : copy("Not unlocked yet", "Chưa mở khóa")}
              {selected.unlocked && selected.awardedAt && <> · <time dateTime={selected.awardedAt}>{new Date(selected.awardedAt).toLocaleDateString(i18n.language, { timeZone: "Asia/Ho_Chi_Minh" })}</time></>}
            </p>
          </div>
          <section aria-labelledby={descriptionId} className="mt-7 rounded-xl bg-[var(--color-surface-secondary)] p-5">
            <h4 id={descriptionId} className="text-xs font-medium text-[var(--color-text-secondary)]">{copy("Description", "Mô tả")}</h4>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{selected.description?.trim() || copy("No description has been added for this badge.", "Huy hiệu này chưa có mô tả.")}</p>
          </section>
          {!selected.unlocked && (selected.targetValue ?? 0) > 0 && <div className="mt-5 space-y-2">
            <p className="text-sm text-[var(--color-text-secondary)]">{copy("Progress", "Tiến độ")}: {selected.currentValue ?? 0} / {selected.targetValue}</p>
            <progress aria-label={copy("Badge progress", "Tiến độ huy hiệu")} value={selected.currentValue ?? 0} max={selected.targetValue} className="h-2 w-full accent-[var(--color-primary)]" />
          </div>}
        </article>
      </div>
    </dialog>, document.body,
  );
}
