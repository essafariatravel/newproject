"use client";

import { useRef, useState } from "react";
import { registrationReviewCopy, type RegistrationLocale } from "@/lib/i18n";
import { REGISTRATION_MAX_UPLOAD_BYTES, REGISTRATION_MIME_TYPES } from "@/lib/types";

const labels = {
  fr: {
    summary: "Pièces reçues lors de cet envoi", select: "Choisir un fichier", replace: "Changer",
    ready: "Prêt à envoyer", done: "Reçu", previous: "Le fichier précédent reste sélectionné.",
    large: "Choisissez un fichier de 2 Mo maximum.", format: "Choisissez un fichier PDF, JPEG, PNG ou WebP non vide.",
  },
  en: {
    summary: "Files received this session", select: "Choose a file", replace: "Change",
    ready: "Ready to send", done: "Received", previous: "Your previous file is still selected.",
    large: "Choose a file of up to 2 MB.", format: "Choose a non-empty PDF, JPEG, PNG or WebP file.",
  },
  ar: {
    summary: "الملفات المستلمة في هذه الجلسة", select: "اختيار ملف", replace: "تغيير",
    ready: "جاهز للإرسال", done: "تم الاستلام", previous: "لا يزال الملف السابق محددًا.",
    large: "اختاروا ملفًا لا يتجاوز حجمه 2 ميغابايت.", format: "اختاروا ملفًا غير فارغ بصيغة PDF أو JPEG أو PNG أو WebP.",
  },
};

type Props = { token: string; locale: RegistrationLocale; slots: Array<{ id: string; label: string }> };
type Upload = { file?: File; received?: boolean; error?: string };

export function RegistrationUploadForm({ token, locale, slots }: Props) {
  const copy = registrationReviewCopy(locale);
  const text = labels[locale];
  const [uploads, setUploads] = useState<Record<string, Upload>>({});
  const [pending, setPending] = useState<string | null>(null);
  const locked = useRef(false);
  const received = slots.filter(slot => uploads[slot.id]?.received).length;

  function select(id: string, file?: File) {
    if (!file || locked.current) return;
    const error = file.size > REGISTRATION_MAX_UPLOAD_BYTES ? text.large
      : !file.size || (file.type && !REGISTRATION_MIME_TYPES.includes(file.type)) ? text.format : "";
    setUploads(previous => ({
      ...previous,
      [id]: error
        ? { ...previous[id], error: previous[id]?.file ? error + " " + text.previous : error }
        : { file },
    }));
  }

  async function upload(id: string) {
    const file = uploads[id]?.file;
    if (!file || locked.current) return;
    locked.current = true;
    setPending(id);
    setUploads(previous => ({ ...previous, [id]: { file } }));
    try {
      const body = new FormData();
      body.set("slotId", id);
      body.set("file", file);
      const result = await fetch("/api/registration-followup/" + token, {
        method: "POST", body, referrerPolicy: "no-referrer", redirect: "error",
      });
      if (result.ok && (await result.json())?.received === true) {
        setUploads(previous => ({ ...previous, [id]: { received: true } }));
      } else {
        const error = result.status === 413 ? text.large : result.status === 404 ? copy.invalid : copy.error;
        setUploads(previous => ({ ...previous, [id]: { file, error } }));
      }
    } catch {
      setUploads(previous => ({ ...previous, [id]: { file, error: copy.error } }));
    } finally {
      locked.current = false;
      setPending(null);
    }
  }

  return (
    <div className="registration-followup">
      <div className="followup-count" role="status">
        {received === slots.length ? <strong>{copy.received}</strong> : <>{text.summary} <bdi dir="ltr">{received} / {slots.length}</bdi></>}
      </div>
      {slots.map(({ id, label }) => {
        const { file, received: done, error } = uploads[id] ?? {};
        return (
          <section key={id} aria-labelledby={"slot-" + id} aria-busy={pending === id}>
            <div className="followup-line">
              <h2 id={"slot-" + id} dir="auto">{label}</h2>
              <span role="status" className={done ? "followup-received" : undefined}>
                {done ? text.done : pending === id ? copy.uploading : file ? text.ready : null}
              </span>
            </div>
            {file ? <p id={"filename-" + id}><bdi>{file.name}</bdi></p> : null}
            {!done ? (
              <div className="followup-actions">
                <label className="followup-select">
                  <input type="file" name="file" disabled={pending !== null} accept={REGISTRATION_MIME_TYPES.join(",")}
                    aria-label={label + " — " + (file ? text.replace : text.select)}
                    aria-describedby={file ? "filename-" + id : undefined}
                    onChange={event => {
                      select(id, event.currentTarget.files?.[0]);
                      event.currentTarget.value = "";
                    }} />
                  {file ? text.replace : text.select}
                </label>
                {file ? <button type="button" className="access-submit" disabled={pending !== null}
                  aria-label={copy.upload + " — " + label} onClick={() => void upload(id)}>
                  {pending === id ? copy.uploading : copy.upload}
                </button> : null}
              </div>
            ) : null}
            {error ? <p role="alert" className="access-error">{error}</p> : null}
          </section>
        );
      })}
    </div>
  );
}
