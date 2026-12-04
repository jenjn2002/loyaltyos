import { ui } from "@/lib/ui-text";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  Download,
  Globe,
  LogOut,
  Mail,
  MessageSquare,
  Moon,
  Smartphone,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { MemberLoginForm } from "../components/member-login-form";
import { fetchApi, patchApi, postApi } from "../lib/api-client";
import { appUrl } from "../lib/app-url";
import { clearSession, getSession, isAuthenticated } from "../lib/auth";
import { setUserLocale } from "../lib/i18n";
import { useProgramBranding } from "../lib/system-branding";
import { applyTheme } from "../lib/theme";
import { useCustomerCopy } from "../lib/customer-copy";
import type { MemberProfile } from "../types";

function imageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Unsupported image type"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Unable to decode image"));
      image.onload = () => {
        const maxDimension = 512;
        const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
        const scale = longestSide > maxDimension ? maxDimension / longestSide : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Unable to process image"));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Unable to encode image"));
              return;
            }
            const output = new FileReader();
            output.onerror = () => reject(new Error("Unable to encode image"));
            output.onload = () => resolve(String(output.result));
            output.readAsDataURL(blob);
          },
          "image/jpeg",
          0.82,
        );
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function Profile() {
  const { t, i18n } = useTranslation();
  const copy = useCustomerCopy();
  const { systemName, logoUrl } = useProgramBranding();
  const authed = isAuthenticated();
  const session = getSession();

  const [editing, setEditing] = useState(false);
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    department: "",
    photoUrl: "",
    metadata: {} as Record<string, unknown>,
  });
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [profileSaveSuccess, setProfileSaveSuccess] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const [theme, setTheme] = useState<"light" | "dark" | "auto">(
    () => (sessionStorage.getItem("theme") as "light" | "dark" | "auto" | null) ?? "auto",
  );

  const memberId = session?.memberId;

  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => fetchApi<MemberProfile>("/members/me"),
    enabled: authed,
  });

  const prefs = useQuery({
    queryKey: ["notification-prefs", memberId],
    queryFn: () =>
      fetchApi<{ channel: string; optedIn: boolean }[]>(`/members/${memberId ?? ""}/preferences`),
    enabled: authed && !!memberId,
  });

  const gdprExportMutation = useMutation({
    mutationFn: () => postApi<{ downloadUrl: string }>("/members/me/gdpr-export", {}),
    onSuccess: (data) => {
      if (data.downloadUrl) window.open(data.downloadUrl, "_blank");
    },
  });

  const prefsMutation = useMutation({
    mutationFn: (input: { channel: string; optedIn: boolean }) =>
      patchApi<{ channel: string; optedIn: boolean }[]>(
        `/members/${memberId ?? ""}/preferences`,
        input,
      ),
    onMutate: () => setPrefsFeedback(null),
    onSuccess: () => {
      setPrefsFeedback({ type: "success", message: copy("Notification preference saved.", "Đã lưu tùy chọn thông báo.") });
      void prefs.refetch();
    },
    onError: () => setPrefsFeedback({ type: "error", message: copy("Could not save this notification preference.", "Chưa lưu được tùy chọn thông báo này.") }),
  });

  const profileMutation = useMutation({
    mutationFn: () =>
      patchApi<MemberProfile>("/members/me", {
        firstName: profileForm.firstName,
        lastName: profileForm.lastName,
        department: profileForm.department,
        photoUrl: profileForm.photoUrl || null,
        metadata: profileForm.metadata,
      }),
    onSuccess: () => {
      setEditing(false);
      setPhotoError(null);
      setProfileSaveError(null);
      setProfileSaveSuccess(true);
      void profile.refetch();
    },
    onError: () => {
      setProfileSaveSuccess(false);
      setProfileSaveError(copy("Could not save profile changes. Try again.", "Chưa lưu được thay đổi hồ sơ. Hãy thử lại."));
    },
  });

  const handleThemeChange = (mode: "light" | "dark" | "auto") => {
    setTheme(mode);
    sessionStorage.setItem("theme", mode);
    const accentColor = sessionStorage.getItem("accent-color") ?? "#7c3aed";
    applyTheme(accentColor, mode);
  };

  const handleLogout = () => {
    void postApi("/auth/logout", {})
      .catch(() => undefined)
      .finally(() => {
        clearSession();
        window.location.href = appUrl();
      });
  };

  return (
    <div className="mx-auto max-w-lg space-y-6 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("profile")}</h1>
        <Link to="/document" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-secondary)]">
          <BookOpen className="h-4 w-4" aria-hidden="true" /> {i18n.resolvedLanguage?.startsWith("en") ? "Guide" : "Hướng dẫn"}
        </Link>
      </div>

      {!authed ? (
        <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-6">
          <div className="flex min-w-0 items-center gap-3">
            {logoUrl && <img src={logoUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain" />}
            <p className="min-w-0 break-words text-xl font-bold text-[var(--color-primary)]">{systemName}</p>
          </div>
          <h2 className="text-lg font-semibold">{t("login")}</h2>
          <MemberLoginForm />
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-6">
            <div className="flex items-center gap-3">
              {profile.data?.photoUrl ? (
                <img
                  src={profile.data.photoUrl}
                  alt=""
                  className="h-14 w-14 rounded-full border border-[var(--color-border)] object-cover"
                />
              ) : (
                <div className="h-14 w-14 rounded-full bg-[var(--color-border)]" aria-hidden="true" />
              )}
              <h2 className="text-lg font-semibold" aria-live={profile.isLoading ? "polite" : undefined}>
                {profile.isLoading ? copy("Loading your profile…", "Đang tải hồ sơ của bạn…") : profile.data
                  ? `${profile.data.firstName ?? ""} ${profile.data.lastName ?? ""}`.trim() || profile.data.email
                  : copy("Profile details are unavailable.", "Thông tin hồ sơ hiện chưa khả dụng.")}
              </h2>
            </div>
            {profile.isError && <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p>{copy("Could not load your profile.", "Chưa tải được hồ sơ của bạn.")}</p>
              <button type="button" disabled={profile.isFetching} onClick={() => void profile.refetch()} className="mt-1 min-h-10 underline">{copy("Try again", "Thử lại")}</button>
            </div>}
            {profile.data && (
              <dl className="mt-3 space-y-1 text-sm text-[var(--color-text-secondary)]">
                {profile.data.email && (
                  <div className="flex justify-between">
                    <dt>{t("email")}</dt>
                    <dd>{profile.data.email}</dd>
                  </div>
                )}
                {profile.data.phone && (
                  <div className="flex justify-between">
                    <dt>{t("phone")}</dt>
                    <dd>{profile.data.phone}</dd>
                  </div>
                )}
                {profile.data.department && (
                  <div className="flex justify-between">
                    <dt>{ui("Department")}</dt>
                    <dd>{profile.data.department}</dd>
                  </div>
                )}
                {(profile.data.memberFields ?? []).map((field) => {
                  const value = profile.data?.metadata?.[field.key];
                  if (value === undefined || value === null || value === "") return null;
                  return (
                    <div key={field.key} className="flex justify-between gap-3">
                      <dt>{field.label}</dt>
                      <dd className="text-right">{typeof value === "boolean" ? (value ? ui("Yes") : ui("No")) : String(value)}</dd>
                    </div>
                  );
                })}
                <div className="flex justify-between">
                  <dt>{t("id")}</dt>
                  <dd className="font-mono text-xs">{session?.memberId}</dd>
                </div>
              </dl>
            )}
            {editing ? (
              <div className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4">
                <label className="block text-sm font-medium">{ui("First name")}<input
                  autoComplete="given-name"
                  value={profileForm.firstName}
                  onChange={(event) => {
                    setProfileForm((form) => ({ ...form, firstName: event.target.value }));
                  }}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                /></label>
                <label className="block text-sm font-medium">{ui("Last name")}<input
                  autoComplete="family-name"
                  value={profileForm.lastName}
                  onChange={(event) => {
                    setProfileForm((form) => ({ ...form, lastName: event.target.value }));
                  }}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                /></label>
                <label className="block text-sm font-medium">{ui("Department")}<input
                  value={profileForm.department}
                  onChange={(event) => {
                    setProfileForm((form) => ({ ...form, department: event.target.value }));
                  }}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                /></label>
                {(profile.data?.memberFields ?? []).map((field) => (
                  <label key={field.key} className="block text-sm font-medium">
                    {field.label}{field.required ? " *" : ""}
                    {field.type === "BOOLEAN" ? (
                      <input
                        type="checkbox"
                        checked={Boolean(profileForm.metadata[field.key])}
                        onChange={(event) => setProfileForm((form) => ({ ...form, metadata: { ...form.metadata, [field.key]: event.target.checked } }))}
                        className="ml-2"
                      />
                    ) : field.type === "SELECT" ? (
                      <select
                        value={String(profileForm.metadata[field.key] ?? "")}
                        onChange={(event) => setProfileForm((form) => ({ ...form, metadata: { ...form.metadata, [field.key]: event.target.value } }))}
                        className="mt-1 block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                      >
                        <option value="">{ui("Select")}</option>
                        {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    ) : (
                      <input
                        type={field.type === "DATE" ? "date" : field.type === "NUMBER" ? "number" : "text"}
                        value={String(profileForm.metadata[field.key] ?? "")}
                        onChange={(event) => setProfileForm((form) => ({
                          ...form,
                          metadata: {
                            ...form.metadata,
                            [field.key]: field.type === "NUMBER" && event.target.value !== "" ? Number(event.target.value) : event.target.value,
                          },
                        }))}
                        className="mt-1 block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                      />
                    )}
                  </label>
                ))}
                <label className="block text-sm font-medium">
                  {t("profilePhoto")}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      setPhotoError(null);
                      void imageFileToDataUrl(file)
                        .then((photoUrl) => {
                          setProfileForm((form) => ({ ...form, photoUrl }));
                        })
                        .catch(() => {
                          setPhotoError(t("photoUploadError"));
                        });
                    }}
                    className="mt-1 block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
                  />
                  <span className="mt-1 block text-xs text-[var(--color-text-secondary)]">
                    {t("profilePhotoHelp")}
                  </span>
                </label>
                {profileForm.photoUrl && (
                  <img
                    src={profileForm.photoUrl}
                    alt={t("profilePhoto")}
                    className="h-20 w-20 rounded-full border border-[var(--color-border)] object-cover"
                  />
                )}
                {photoError && <p className="text-sm text-red-600">{photoError}</p>}
                {profileSaveError && <p role="alert" className="text-sm text-red-700">{profileSaveError}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      profileMutation.mutate();
                    }}
                    disabled={profileMutation.isPending}
                    className="min-h-11 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >{profileMutation.isPending ? copy("Saving…", "Đang lưu…") : ui("Save")}</button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                    }}
                    className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
                  >{ui("Cancel")}</button>
                </div>
              </div>
            ) : profile.data ? (
              <button
                type="button"
                onClick={() => {
                  setProfileForm({
                    firstName: profile.data?.firstName ?? "",
                    lastName: profile.data?.lastName ?? "",
                    department: profile.data?.department ?? "",
                    photoUrl: profile.data?.photoUrl ?? "",
                    metadata: profile.data?.metadata ?? {},
                  });
                  setProfileSaveSuccess(false);
                  setProfileSaveError(null);
                  setEditing(true);
                }}
                className="mt-4 text-sm font-medium text-[var(--color-primary)]"
              >{ui("Edit profile")}</button>
            ) : null}
            {profileSaveSuccess && !editing && <p role="status" className="mt-2 text-sm text-green-700">{copy("Profile saved.", "Đã lưu hồ sơ.")}</p>}
            <button
              onClick={handleLogout}
              className="mt-4 flex items-center gap-2 text-sm font-medium text-red-500 transition-colors hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
              {t("logout")}
            </button>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4">
            <button
              onClick={() => {
                gdprExportMutation.mutate();
              }}
              disabled={gdprExportMutation.isPending}
              className="flex w-full items-center gap-3 text-sm font-medium"
            >
              <Download className="h-5 w-5 text-[var(--color-text-secondary)]" />
              <span>{t("gdprExport")}</span>
              {gdprExportMutation.isPending && (
                <span className="ml-auto text-xs text-[var(--color-text-secondary)]">...</span>
              )}
            </button>
            {gdprExportMutation.isError && <p role="alert" className="mt-2 text-sm text-red-700">{copy("Unable to prepare your data export. Try again.", "Chưa tạo được bản xuất dữ liệu. Hãy thử lại.")}</p>}
          </div>
        </>
      )}

      <section aria-labelledby="preferences-heading" className="space-y-4">
        <h2 id="preferences-heading" className="text-lg font-semibold">
          {t("preferences")}
        </h2>


        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4">
          <div className="flex items-center gap-3">
            <Globe className="h-5 w-5 text-[var(--color-text-secondary)]" aria-hidden="true" />
            <span className="flex-1 text-sm font-medium">{t("language")}</span>
            <select
              value={i18n.language}
              onChange={(e) => {
                void setUserLocale(e.target.value);
              }}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm"
              aria-label={t("language")}
            >
              <option value="en-US">{t("languages.english")}</option>
              <option value="vi-VN">{t("languages.vietnamese")}</option>
            </select>
          </div>
        </div>

        {authed && prefs.isLoading && <p role="status" className="text-sm text-[var(--color-text-secondary)]">{copy("Loading notification preferences…", "Đang tải tùy chọn thông báo…")}</p>}
        {authed && prefs.isError && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{copy("Could not load notification preferences.", "Chưa tải được tùy chọn thông báo.")}</p>
          <button type="button" disabled={prefs.isFetching} onClick={() => void prefs.refetch()} className="mt-1 min-h-10 underline">{copy("Try again", "Thử lại")}</button>
        </div>}
        {prefsFeedback && <p role={prefsFeedback.type === "error" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm ${prefsFeedback.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{prefsFeedback.message}</p>}

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4">
          <div className="flex items-center gap-3">
            <span className="flex-1 text-sm font-medium">{t("theme")}</span>
            <div
              className="flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5"
              role="radiogroup"
              aria-label={t("theme")}
            >
              {(["light", "dark", "auto"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    handleThemeChange(m);
                  }}
                  role="radio"
                  aria-checked={theme === m}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    theme === m
                      ? "bg-[var(--color-primary)] text-white"
                      : "text-[var(--color-text-secondary)]"
                  }`}
                >
                  {m === "light" && <Sun className="h-3.5 w-3.5" />}
                  {m === "dark" && <Moon className="h-3.5 w-3.5" />}
                  {m === "auto" && <Sun className="h-3.5 w-3.5" />}
                  {t(m)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {authed && prefs.data && (
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4">
            <h3 className="mb-3 text-sm font-semibold">{t("notificationPreferences")}</h3>
            {(["EMAIL", "SMS", "PUSH", "IN_APP"] as const).map((channel) => {
              const pref = prefs.data.find((p) => p.channel === channel);
              const optedIn = pref?.optedIn ?? true;
              const icons: Record<string, JSX.Element> = {
                EMAIL: <Mail className="h-4 w-4 text-[var(--color-text-secondary)]" />,
                SMS: <MessageSquare className="h-4 w-4 text-[var(--color-text-secondary)]" />,
                PUSH: <Smartphone className="h-4 w-4 text-[var(--color-text-secondary)]" />,
                IN_APP: <Bell className="h-4 w-4 text-[var(--color-text-secondary)]" />,
              };
              const labels: Record<string, string> = {
                EMAIL: t("emailChannel"),
                SMS: t("smsChannel"),
                PUSH: t("pushChannel"),
                IN_APP: t("inAppChannel"),
              };
              return (
                <div key={channel} className="flex items-center gap-3 py-1.5">
                  {icons[channel]}
                  <span className="flex-1 text-sm">{labels[channel]}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={optedIn}
                    aria-label={labels[channel]}
                    onClick={() => {
                      prefsMutation.mutate({ channel, optedIn: !optedIn });
                    }}
                    disabled={prefsMutation.isPending}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] disabled:opacity-50 ${
                      optedIn ? "bg-[var(--color-primary)]" : "bg-gray-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow ring-0 transition-transform ${
                        optedIn ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
