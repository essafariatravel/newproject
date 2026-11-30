"use client";
import {useEffect} from "react";
import {reportClientUploadError} from "@/lib/client-upload-errors";
import { ErrorView } from "@/components/error-view";
import { useClientLocale } from "@/lib/client-locale";
export default function ErrorBoundary({error,retry,reset}: {error: Error & {digest?:string}; retry?: () => void;reset?:()=>void}) {
  useEffect(()=>{reportClientUploadError(error)},[error]);
  return <ErrorView locale={useClientLocale()} retry={reset??retry??(()=>window.location.reload())} />;
}
