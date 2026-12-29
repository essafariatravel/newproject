"use client";

import { startTransition, useState, type ReactNode, type SubmitEvent } from "react";
import { cancelStaffUploadAction, stageStaffChunkAction } from "@/app/actions/staff-uploads";
import { contentT } from "@/lib/i18n-content";
import { MAX_UPLOAD_BYTES } from "@/lib/types";
import type { UiLocale } from "@/lib/ui-i18n";

interface StaffUploadFormProps {
  id?: string;
  className: string;
  children: ReactNode;
  locale: UiLocale;
  purpose: "decision" | "brand" | "agency-logo" | "document";
  targetId: string;
  action: (data: FormData) => Promise<void>;
}

export function StaffUploadForm({ id, className, children, locale, purpose, targetId, action }: StaffUploadFormProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const ct = contentT(locale);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    if (progress !== null) {
      event.preventDefault();
      return;
    }
    const form = event.currentTarget;
    const field = purpose === "brand" || purpose === "agency-logo" ? "logo" : "file";
    const data = new FormData(form);
    const file = data.get(field);
    if (!(file instanceof File) || file.size <= MAX_UPLOAD_BYTES) return;

    // Keep the original selection and notes intact if a part fails to arrive.
    event.preventDefault();
    setFailed(false);
    setProgress(0);
    const uploadId = crypto.randomUUID();
    const scope = { uploadId, purpose, targetId };
    const metadata = { fileName: file.name, fileType: file.type, fileSize: String(file.size) };
    try {
      for (let index = 0; index * MAX_UPLOAD_BYTES < file.size; index++) {
        const start = index * MAX_UPLOAD_BYTES;
        const end = Math.min(start + MAX_UPLOAD_BYTES, file.size);
        const part = new FormData();
        for (const [key, value] of Object.entries({ ...scope, ...metadata })) part.set(key, value);
        part.set("index", String(index));
        part.set("chunk", file.slice(start, end));
        const result = await stageStaffChunkAction(part);
        if (!result.ok || !form.isConnected) throw new Error("Upload interrupted");
        setProgress(end / file.size);
      }
    } catch {
      const cancel = new FormData();
      for (const [key, value] of Object.entries(scope)) cancel.set(key, value);
      await cancelStaffUploadAction(cancel).catch(() => {});
      setFailed(true);
      setProgress(null);
      return;
    }

    data.delete(field);
    data.set("uploadId", uploadId);
    for (const [key, value] of Object.entries(metadata)) data.set(key, value);
    // Keep redirects from the original action outside the chunk error handler.
    startTransition(async () => {
      try {
        await action(data);
      } finally {
        setProgress(null);
      }
    });
  }

  return (
    <form id={id} className={className} action={action} onSubmit={submit} onChange={() => setFailed(false)}>
      <fieldset className="contents" disabled={progress !== null}>{children}</fieldset>
      {progress !== null && (
        <p role="status" className="w-full text-sm text-slate-600">
          {progress === 1 ? ct("Working…") : <>{ct("Uploading…")} <bdi>{progress.toLocaleString(locale, { style: "percent" })}</bdi></>}
        </p>
      )}
      {failed && <p role="alert" className="w-full text-sm text-red-700">{ct("Upload interrupted. Check your connection and try again.")}</p>}
    </form>
  );
}
