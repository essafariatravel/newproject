"use client";
import { useEffect, useRef, useState } from "react";
import { openLocalPdf, type Load, type Pdf, type Page, type Render } from "@/lib/document-pdf-local";
import { boundedPdfScale } from "./preview-policy";

export function PdfCanvas({ blob, name, page, rotation, zoom, onTotal, onError, busyLabel }: {
  blob: Blob; name: string; page: number; rotation: number; zoom: number | null;
  onTotal: (total: number) => void; onError: () => void; busyLabel: string;
}) {
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [rendered, setRendered] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = page + ":" + rotation;
  useEffect(() => {
    const controller = new AbortController();
    let task: Load | undefined;
    let disposed = false;
    const dispose = () => {
      if (disposed || !task) return;
      disposed = true;
      void task.destroy().catch(() => {});
    };
    const timer = setTimeout(() => {
      controller.abort(); dispose(); onError();
    }, 30000);
    void (async () => {
      try {
        task = await openLocalPdf(await blob.arrayBuffer(), controller.signal);
        if (controller.signal.aborted) { dispose(); return; }
        const doc = await task.promise;
        if (controller.signal.aborted) return;
        if (!Number.isSafeInteger(doc.numPages) || doc.numPages < 1) throw new Error("pages");
        setPdf(doc); onTotal(doc.numPages);
      } catch {
        if (!controller.signal.aborted) onError();
      } finally { clearTimeout(timer); }
    })();
    return () => { clearTimeout(timer); controller.abort(); dispose(); };
  }, [blob, onTotal, onError]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let pdfPage: Page | undefined;
    let render: Render | undefined;
    const scratch = document.createElement("canvas");
    const timer = setTimeout(() => {
      cancelled = true;
      try { render?.cancel(); } catch {}
      onError();
    }, 20000);
    void (async () => {
      try {
        pdfPage = await pdf.getPage(page);
        if (cancelled) return;
        const base = pdfPage.getViewport({ scale: 1 });
        // PDF.js page rotation includes the page's own orientation.
        const nativeRotation = (pdfPage as Page & {rotate?:number}).rotate ?? 0;
        const viewport = pdfPage.getViewport({ scale: boundedPdfScale(base.width, base.height), rotation: (nativeRotation + rotation) % 360 });
        scratch.width = Math.max(1, Math.floor(viewport.width));
        scratch.height = Math.max(1, Math.floor(viewport.height));
        const ctx = scratch.getContext("2d");
        if (!ctx) throw new Error("canvas");
        render = pdfPage.render({ canvas: scratch, canvasContext: ctx, viewport, annotationMode: 0, background: "#fff" });
        await render.promise;
        if (cancelled || !canvas.current) return;
        const target = canvas.current;
        target.width = scratch.width; target.height = scratch.height;
        const output = target.getContext("2d");
        if (!output) throw new Error("canvas");
        output.drawImage(scratch, 0, 0);
        setRendered(key);
      } catch {
        if (!cancelled) onError();
      } finally {
        clearTimeout(timer);
        scratch.width = scratch.height = 0;
        try { pdfPage?.cleanup(); } catch {}
      }
    })();
    return () => { cancelled = true; clearTimeout(timer); try { render?.cancel(); } catch {} };
  }, [pdf, page, rotation, key, onError]);

  return <div className="staff-doc-pdf">
    {rendered !== key && <p role="status">{busyLabel}</p>}
    <canvas ref={canvas} role="img" aria-label={name + " · " + page}
      hidden={rendered !== key} className={zoom === null ? "staff-doc-fit" : "staff-doc-scaled"}
      style={zoom === null ? undefined : { width: zoom + "%" }} />
  </div>;
}
