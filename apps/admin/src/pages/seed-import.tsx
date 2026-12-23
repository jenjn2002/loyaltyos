import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fetchApi } from "@/lib/api-client";
import { createUuid } from "@/lib/random-uuid";
import { ui } from "@/lib/ui-text";

interface Batch {
  id: string;
  status: string;
  successRows: number;
  failedRows: number;
  report: { row: number; status: string; amount?: number; error?: string }[];
}

interface SeedPayload {
  format: "csv" | "xlsx";
  content: string;
  sourceName: string;
}

interface SavedSeedOperation {
  key: string;
  payload: SeedPayload;
  status: "pending" | "completed";
  result?: Batch;
}

interface SavedSeedState {
  storageKey: string;
  operation: SavedSeedOperation | null;
}

interface AdminProfile {
  id: string;
  programId: string;
}

const header = "email,pointType,amount,expiryDays,reason";
const maxFileSize = 5 * 1024 * 1024;

export function SeedImport() {
  const client = useQueryClient();
  const adminProfile = useQuery({
    queryKey: ["admin-me"],
    queryFn: () => fetchApi<AdminProfile>("/admin/me"),
    refetchOnMount: "always",
  });
  const [content, setContent] = useState(`${header}\n`);
  const [format, setFormat] = useState<"csv" | "xlsx">("csv");
  const [sourceName, setSourceName] = useState("seed.csv");
  const [fileError, setFileError] = useState("");
  const [isReading, setIsReading] = useState(false);
  const readSequence = useRef(0);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [savedSeed, setSavedSeed] = useState<SavedSeedState | null>(null);
  const [storageError, setStorageError] = useState("");
  const [operationError, setOperationError] = useState("");
  const profile = adminProfile.isSuccess && !adminProfile.isFetching && !adminProfile.isError
    ? adminProfile.data
    : undefined;
  const storageKey = profile?.id && profile.programId
    ? `bulk-seed-import:${encodeURIComponent(profile.programId)}:${encodeURIComponent(profile.id)}`
    : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const operation = raw ? JSON.parse(raw) as SavedSeedOperation : null;
      const validOperation = operation && typeof operation.key === "string" &&
        (operation.status === "pending" || operation.status === "completed") &&
        (operation.payload?.format === "csv" || operation.payload?.format === "xlsx") &&
        typeof operation.payload.content === "string" &&
        typeof operation.payload.sourceName === "string"
        ? operation
        : null;
      setSavedSeed({ storageKey, operation: validOperation });
      setStorageError("");
      if (validOperation) {
        setFormat(validOperation.payload.format);
        setContent(validOperation.payload.content);
        setSourceName(validOperation.payload.sourceName);
      }
    } catch {
      setSavedSeed({ storageKey, operation: null });
      setStorageError(ui("Unable to read the saved Bulk Seed operation in this browser."));
    }
  }, [storageKey]);

  const operationReady = Boolean(storageKey && savedSeed?.storageKey === storageKey);
  const savedOperation = operationReady ? savedSeed?.operation ?? null : null;
  const canEdit = operationReady && !savedOperation && !storageError;

  const persistOperation = (key: string, operation: SavedSeedOperation): boolean => {
    if (!key) return false;
    try {
      window.localStorage.setItem(key, JSON.stringify(operation));
      setSavedSeed({ storageKey: key, operation });
      setStorageError("");
      return true;
    } catch {
      setStorageError(ui("Unable to save recovery details in this browser. Try a smaller file or a browser with more available local storage. Nothing was submitted."));
      return false;
    }
  };

  const seed = useMutation({
    mutationFn: (operation: SavedSeedOperation) => {
      return fetchApi<Batch>("/admin/credits/seed/import", {
        method: "POST",
        headers: { "Idempotency-Key": operation.key },
        body: JSON.stringify(operation.payload),
      });
    },
    onSuccess: async (result, operation) => {
      if (storageKey) {
        // The pending request was saved before submission. If writing the receipt
        // fails, the durable pending request can still safely recover it by key.
        try {
          window.localStorage.setItem(storageKey, JSON.stringify({ ...operation, status: "completed", result } satisfies SavedSeedOperation));
          setSavedSeed({ storageKey, operation: { ...operation, status: "completed", result } });
        } catch {
          setSavedSeed({ storageKey, operation: { ...operation, status: "completed", result } });
          setStorageError(ui("The batch completed, but its receipt could not be saved in this browser. Resume it with the same key if you reload."));
        }
      }
      setOperationError("");
      await client.invalidateQueries({ queryKey: ["credits"] });
    },
    onError: (mutationError: Error) => setOperationError(mutationError.message),
  });

  const download = (): void => {
    const url = URL.createObjectURL(
      new Blob([`\uFEFF${header}\nnguyen.an@example.com,P,100,365,Project milestone bonus\ntran.binh@example.com,R,50,,Recognition award\nnguyen.an@example.com,P,-10,,Correct duplicate grant\n`], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "bulk-seed-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const readFile = (file: File, input: HTMLInputElement): void => {
    if (seed.isPending || !canEdit) return;
    const sequence = ++readSequence.current;
    const lowerName = file.name.toLowerCase();
    const isXlsx = lowerName.endsWith(".xlsx");
    const isCsv = lowerName.endsWith(".csv");
    setContent("");
    setFileError("");
    seed.reset();
    if (!isXlsx && !isCsv) {
      setIsReading(false);
      setFileError(ui("Choose a CSV or XLSX file."));
      input.value = "";
      return;
    }
    if (file.size > maxFileSize) {
      setIsReading(false);
      setFileError(ui("File must be 5 MB or smaller."));
      input.value = "";
      return;
    }

    setSourceName(file.name);
    setFormat(isXlsx ? "xlsx" : "csv");
    setIsReading(true);
    const reader = new FileReader();
    reader.onerror = () => {
      if (sequence !== readSequence.current) return;
      setIsReading(false);
      setFileError(ui("Unable to read the file."));
      input.value = "";
    };
    reader.onload = () => {
      if (sequence !== readSequence.current) return;
      setIsReading(false);
      const result = String(reader.result ?? "");
      const encoded = isXlsx ? (result.split(",", 2)[1] ?? "") : result;
      if (!encoded) {
        setFileError(ui("The selected file is empty or could not be read."));
        input.value = "";
        return;
      }
      setContent(encoded);
      setFileError("");
    };
    if (isXlsx) reader.readAsDataURL(file);
    else reader.readAsText(file);
  };

  const submit = (): void => {
    if (!storageKey || !canEdit) return;
    if (!window.confirm(ui("Start this Bulk Seed now? Successful rows immediately update member wallets; failed rows are reported separately."))) return;
    const operation: SavedSeedOperation = {
      key: createUuid(),
      payload: { format, content, sourceName },
      status: "pending",
    };
    if (!persistOperation(storageKey, operation)) return;
    setOperationError("");
    seed.mutate(operation);
  };
  const resume = (): void => {
    if (!savedOperation || savedOperation.status !== "pending" || seed.isPending) return;
    setOperationError("");
    seed.mutate(savedOperation);
  };
  const startNew = (): void => {
    if (!storageKey || !savedOperation || savedOperation.status !== "completed") return;
    if (!window.confirm(ui("The previous batch remains applied. Start a new Bulk Seed with a new request key?"))) return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      setStorageError(ui("Unable to clear the saved batch receipt in this browser."));
      return;
    }
    setSavedSeed({ storageKey, operation: null });
    setContent(`${header}\n`);
    setFormat("csv");
    setSourceName("seed.csv");
    setOperationError("");
    setFileError("");
    setStorageError("");
    seed.reset();
    if (fileInput.current) fileInput.current.value = "";
  };
  const hasAllocation = Boolean(content.trim()) && content.trim() !== header;
  const displayedBatch = savedOperation?.status === "completed" ? savedOperation.result : seed.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{ui("Bulk Seed allocation table")}</CardTitle>
        <CardDescription>
          {ui("Use this table to Seed a different amount to each employee. Positive amounts draw from the central bank; negative amounts remove wallet credits without returning them to the bank. Member import is separate and sets final target balances.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <section className="space-y-2 rounded-md border bg-muted/20 p-4">
          <h3 className="font-medium">{ui("Before you upload")}</h3>
          <p className="text-sm text-muted-foreground">
            {ui("Use one row per member and include email or memberId, pointType (P/R), amount, and reason. expiryDays is required for positive P-credit rows; enter a positive whole number of days. R-credit does not expire.")}
          </p>
          <p className="text-sm text-muted-foreground">
            {ui("Each row is reported separately. Successful rows are saved even when another row fails.")}
          </p>
          <p className="text-sm text-muted-foreground">{ui("The template includes example rows. Replace the sample emails, amounts, expiry durations and reasons before importing.")}</p>
          <Button type="button" variant="outline" onClick={download}>
            {ui("Download Seed template")}
          </Button>
        </section>

        <section className="space-y-3">
          <h3 className="font-medium">{ui("1. Choose the allocation file")}</h3>
          <div>
            <Label htmlFor="seed-file">{ui("CSV or XLSX allocation table")}</Label>
            <Input
              id="seed-file"
              ref={fileInput}
              type="file"
              accept=".csv,.xlsx"
              disabled={!canEdit || seed.isPending}
              aria-describedby="seed-file-help"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) readFile(file, event.currentTarget);
              }}
            />
            <p id="seed-file-help" className="mt-1 text-xs text-muted-foreground">
              {ui("Files must be 5 MB or smaller. CSV content can be reviewed and edited before submission.")}
            </p>
          </div>
        </section>

        {format === "csv" ? (
          <section className="space-y-2">
            <h3 className="font-medium">{ui("2. Review the CSV rows")}</h3>
            <Label htmlFor="seed-content">{ui("Seed CSV content")}</Label>
            <Textarea
              id="seed-content"
              className="min-h-36 font-mono text-xs"
              value={content}
              disabled={!canEdit || isReading || seed.isPending}
              onChange={(event) => {
                setContent(event.target.value);
                setFileError("");
                seed.reset();
              }}
            />
          </section>
        ) : (
          <p className="rounded-md border p-3 text-sm text-muted-foreground">
            {ui("The XLSX file will be parsed during upload and cannot be previewed here.")}
          </p>
        )}

        <section className="space-y-2 border-t pt-4">
          <h3 className="font-medium">{ui("3. Apply the Bulk Seed")}</h3>
          <p className="text-sm text-muted-foreground">
            {ui("Check the amounts, point types, expiry choices, and reasons before continuing. The upload applies successful rows immediately.")}
          </p>
          {savedOperation?.status === "pending" ? (
            <Button disabled={seed.isPending} onClick={resume}>
              {ui(seed.isPending ? "Processing…" : "Resume saved Bulk Seed")}
            </Button>
          ) : savedOperation?.status === "completed" ? (
            <Button variant="outline" disabled={Boolean(storageError)} onClick={startNew}>
              {ui("Start new Bulk Seed")}
            </Button>
          ) : (
            <Button disabledReason={seed.isPending || isReading ? ui("Processing…") : fileError || ui(!hasAllocation ? "Choose a credit import file or enter allocation rows first." : "Resolve the saved Bulk Seed operation or browser storage error before importing.")} disabled={!canEdit || seed.isPending || isReading || !hasAllocation || Boolean(fileError)} onClick={submit}>
              {ui(seed.isPending ? "Processing…" : "Apply Bulk Seed")}
            </Button>
          )}
          {savedOperation?.status === "pending" && (
            <p role="status" className="text-sm text-muted-foreground">
              {ui("This saved upload is locked until it is resolved. Resume uses the exact saved file and the same request key.")}
            </p>
          )}
          {savedOperation?.status === "completed" && (
            <p role="status" className="text-sm text-muted-foreground">
              {ui("This batch is complete. Its receipt is saved to prevent an accidental duplicate; confirm Start new Bulk Seed to unlock a new upload.")}
            </p>
          )}
          {(adminProfile.isLoading || adminProfile.isFetching) && <p role="status" className="text-sm text-muted-foreground">{ui("Loading admin account…")}</p>}
          {isReading && <p role="status" className="text-sm text-muted-foreground">{ui("Reading allocation file…")}</p>}
          {seed.isPending && <p role="status" className="text-sm text-muted-foreground">{ui("Processing allocation rows…")}</p>}
        </section>

        {fileError && <p role="alert" className="text-sm text-destructive">{fileError}</p>}
        {adminProfile.isError && <p role="alert" className="text-sm text-destructive">{ui("Unable to identify the admin account. Bulk Seed is unavailable until the profile loads.")}</p>}
        {storageError && <p role="alert" className="text-sm text-destructive">{storageError}</p>}
        {operationError && <p role="alert" className="text-sm text-destructive">{operationError}</p>}

        {displayedBatch && (
          <section role="status" aria-label={ui("Bulk Seed results")} className="space-y-2 rounded-md border p-3">
            <h3 className="font-medium">{ui("Bulk Seed results")}</h3>
            <p>
              {ui(displayedBatch.status)} · {displayedBatch.successRows} {ui("succeeded")} · {displayedBatch.failedRows} {ui("failed")}
            </p>
            <p className="text-xs text-muted-foreground">{ui("Batch ID")}: {displayedBatch.id}</p>
            {displayedBatch.report.length ? (
              <div className="max-h-72 overflow-auto border-t pt-2">
                {displayedBatch.report.map((row) => (
                  <p key={row.row} className={row.status === "failed" ? "text-sm text-destructive" : "text-sm"}>
                    {ui("Row")} {row.row}: {row.error ?? `${ui(row.status)}${row.amount == null ? "" : ` · ${row.amount}`}`}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{ui("No row-level results were returned.")}</p>
            )}
          </section>
        )}
      </CardContent>
    </Card>
  );
}
