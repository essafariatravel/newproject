"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function RegistrationDecisionForm({ operation, className, children }: {
  operation: "start" | "approve" | "reject" | "note";
  className?: string;
  children: ReactNode;
}) {
  const submitted = useRef(false);

  useEffect(() => {
    const reset = () => { submitted.current = false; };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <form
      method="post"
      action={`/api/admin/registrations/v1/${operation}`}
      className={className}
      onSubmit={event => {
        if (submitted.current) event.preventDefault();
        else submitted.current = true;
      }}
    >
      {children}
    </form>
  );
}
