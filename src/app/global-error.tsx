"use client";
import "./globals.css";
import {useEffect} from "react";
import {reportClientUploadError} from "@/lib/client-upload-errors";
import { ErrorView } from "@/components/error-view";
import { useClientLocale } from "@/lib/client-locale";
export default function GlobalError({error,retry,reset}: {error: Error & {digest?:string}; retry?: () => void;reset?:()=>void}) {
  useEffect(()=>{reportClientUploadError(error)},[error]);
  const locale=useClientLocale();
  return <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}><body><ErrorView locale={locale} retry={reset??retry??(()=>window.location.reload())} /></body></html>;
}
