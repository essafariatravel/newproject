"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supportsDocumentPreview } from "../../app/portal/applications/document-preview-blob";
import { isDialogBackdrop, ownsClosedDialog } from "../../app/portal/applications/dialog-lifecycle";
import { staffPreviewBlob, staffPreviewUrl } from "./preview-policy";
import { PdfCanvas } from "./pdf-canvas";
import "./viewer.css";

type Locale = "fr" | "en" | "ar";
export type StaffPreviewFile = { id: string; name: string; mime: string | null; href?: string; label?: string };
const hrefFor = (file: StaffPreviewFile) => file.href ?? "/api/documents/" + encodeURIComponent(file.id);
const copy = {
  fr: { preview: "Aperçu", download: "Télécharger", close: "Fermer", previous: "Document précédent", next: "Document suivant", busy: "Chargement du document…", error: "Aperçu indisponible. Vous pouvez télécharger le fichier original.", unsupported: "Ce format est disponible au téléchargement uniquement.", retry: "Réessayer", fit: "Ajuster", zoom: "Zoom", rotate: "Rotation 90°", page: "Page", backPage: "Page précédente", nextPage: "Page suivante" },
  en: { preview: "Preview", download: "Download", close: "Close", previous: "Previous document", next: "Next document", busy: "Loading document…", error: "Preview unavailable. You can download the original file.", unsupported: "This format is available for download only.", retry: "Retry", fit: "Fit", zoom: "Zoom", rotate: "Rotate 90°", page: "Page", backPage: "Previous page", nextPage: "Next page" },
  ar: { preview: "معاينة", download: "تنزيل", close: "إغلاق", previous: "الوثيقة السابقة", next: "الوثيقة التالية", busy: "جارٍ تحميل الوثيقة…", error: "المعاينة غير متاحة. يمكنك تنزيل الملف الأصلي.", unsupported: "هذا التنسيق متاح للتنزيل فقط.", retry: "إعادة المحاولة", fit: "ملاءمة", zoom: "تكبير", rotate: "تدوير 90°", page: "صفحة", backPage: "الصفحة السابقة", nextPage: "الصفحة التالية" },
} as const;

const PreviewContext = createContext<{ open: (id: string) => void; files: StaffPreviewFile[]; locale: Locale } | null>(null);

export function StaffPreviewButton({ id, children, text = false }: { id: string; children?: ReactNode; text?: boolean }) {
  const context = useContext(PreviewContext);
  if (!context) return null;
  return <button type="button" className={text ? "staff-doc-name" : "btn-secondary btn-sm"} onClick={() => context.open(id)}>{children ?? copy[context.locale].preview}</button>;
}
export function StaffDocumentActions({ id, previewLabel }: { id: string; previewLabel?: string }) {
  const context = useContext(PreviewContext);
  const file = context?.files.find(f => f.id === id);
  if (!context || !file || !staffPreviewUrl(hrefFor(file))) return null;
  return <span className="staff-doc-actions">
    <StaffPreviewButton id={id}>{previewLabel}</StaffPreviewButton>
    <a className="btn-secondary btn-sm" href={hrefFor(file)} download>{copy[context.locale].download}</a>
  </span>;
}

export function StaffDocumentViewer({ files, locale, children }: { files: StaffPreviewFile[]; locale: Locale; children: ReactNode }) {
  const t = copy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const index = files.findIndex(f => f.id === id);
  const file = files[index];
  const path = file ? hrefFor(file) : "";
  const mime = file?.mime ?? null;
  const key = file ? path + ":" + retry : "";
  const supported = Boolean(file && staffPreviewUrl(path) && (mime === null ? path.startsWith("/api/topups/") : supportsDocumentPreview(mime)));
  const data = loaded?.key === key ? loaded : null;
  const hasError = key !== "" && failed === key;
  const markError = useCallback(() => setFailed(key), [key]);
  const resetView = () => { setPage(1); setTotal(0); setRotation(0); setZoom(null); setFailed(""); };
  function select(next: string) { resetView(); setLoaded(null); setId(next); setRetry(v => v + 1); }
  function open(next: string) {
    if (!files.some(f => f.id === next && staffPreviewUrl(hrefFor(f)))) return;
    const node = dialog.current;
    if (!node) return;
    if (!node.open) {
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      node.showModal();
    }
    select(next);
  }
  function move(step: number) {
    const next = files[index + step];
    if (next) select(next.id);
  }

  useEffect(() => {
    if (!key || !supported) return;
    const controller = new AbortController();
    let url = "";
    const timer = setTimeout(() => { controller.abort(); setFailed(key); }, 30000);
    void (async () => {
      try {
        const response = await fetch(path, { cache: "no-store", credentials: "same-origin", redirect: "error", signal: controller.signal, headers: { "X-Document-Intent": "preview" } });
        const blob = await staffPreviewBlob(response, mime);
        if (controller.signal.aborted) return;
        // Only images need a URL. PDFs are rendered from the verified bytes.
        if (blob.type !== "application/pdf") url = URL.createObjectURL(blob);
        setLoaded({ key, blob, url });
      } catch {
        if (!controller.signal.aborted) setFailed(key);
      } finally { clearTimeout(timer); }
    })();
    return () => { clearTimeout(timer); controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [key, path, mime, supported]);
  useEffect(() => { if (id && !file) dialog.current?.close(); }, [id, file]);

  return <PreviewContext.Provider value={{ open, files, locale }}>
    {children}
    <dialog ref={dialog} className="staff-doc-dialog" dir={locale === "ar" ? "rtl" : "ltr"} aria-label={t.preview}
      onClick={e => { if (isDialogBackdrop(e.target, e.currentTarget, e.clientX, e.clientY)) e.currentTarget.close(); }}
      onClose={e => {
        e.stopPropagation(); if (!ownsClosedDialog(e.target, e.currentTarget)) return;
        setId(null); setLoaded(null); resetView();
        if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
        trigger.current = null;
      }}
      onKeyDown={e => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
        const step = e.key === "ArrowRight" ? (locale === "ar" ? -1 : 1) : e.key === "ArrowLeft" ? (locale === "ar" ? 1 : -1) : 0;
        if (step) { e.preventDefault(); move(step); }
      }}>
      <header className="staff-doc-header">
        <div><span className="staff-doc-caption">{t.preview}</span><h2><bdi>{file?.label ?? file?.name ?? t.preview}</bdi></h2>{file?.label && <p><bdi>{file.name}</bdi></p>}</div>
        <button type="button" className="staff-doc-close" aria-label={t.close} onClick={() => dialog.current?.close()}>×</button>
      </header>
      {file && <>
        <div className="staff-doc-toolbar">
          {files.length > 1 && <div className="staff-doc-controls">
            <button type="button" className="btn-secondary btn-sm" disabled={index <= 0} onClick={() => move(-1)} aria-label={t.previous}>{locale === "ar" ? "→" : "←"}</button>
            <span aria-live="polite"><bdi>{index + 1}/{files.length}</bdi></span>
            <button type="button" className="btn-secondary btn-sm" disabled={index >= files.length - 1} onClick={() => move(1)} aria-label={t.next}>{locale === "ar" ? "←" : "→"}</button>
          </div>}
          {data && !hasError && <div className="staff-doc-controls">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setZoom(null)} aria-pressed={zoom === null}>{t.fit}</button>
            <label className="staff-doc-zoom">{t.zoom}<input type="range" min={50} max={200} step={25} value={zoom ?? 100} onChange={e => setZoom(Number(e.target.value))} />{zoom !== null && <bdi>{zoom}%</bdi>}</label>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setRotation(r => (r + 90) % 360)}>{t.rotate}</button>
          </div>}
          <a className="btn-primary btn-sm staff-doc-download" href={path} download>{t.download}</a>
        </div>
        <section className="staff-doc-stage" aria-busy={supported && !data && !hasError}>
          {!supported ? <p>{t.unsupported}</p> : hasError ? <div role="alert"><p>{t.error}</p><button type="button" className="btn-secondary btn-sm" onClick={() => select(file.id)}>{t.retry}</button></div> : !data ? <p role="status">{t.busy}</p> : data.blob.type === "application/pdf" ?
            <PdfCanvas key={key} blob={data.blob} name={file.name} page={page} rotation={rotation} zoom={zoom} onTotal={setTotal} onError={markError} busyLabel={t.busy} /> :
            <img src={data.url} alt={file.name} className={zoom === null ? "staff-doc-fit" : "staff-doc-scaled"} style={{ ...(zoom === null ? {} : {width: zoom + "%"}), transform: rotation ? "rotate(" + rotation + "deg)" : undefined }} onError={markError} />}
        </section>
        {data?.blob.type === "application/pdf" && !hasError && total > 0 && <footer className="staff-doc-page">
          <button type="button" className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>{t.backPage}</button>
          <span aria-live="polite">{t.page} <bdi>{page}/{total}</bdi></span>
          <button type="button" className="btn-secondary btn-sm" disabled={page >= total} onClick={() => setPage(p => p + 1)}>{t.nextPage}</button>
        </footer>}
      </>}
    </dialog>
  </PreviewContext.Provider>;
}
