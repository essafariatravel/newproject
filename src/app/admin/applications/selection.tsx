"use client";

import { useState, type ReactNode } from "react";
import { SubmitButton } from "@/components/forms";
import type { UiLocale } from "@/lib/ui-locale-values";
import { operationsCopy } from "../operations-copy";
import styles from "../operations.module.css";

type Command = { action: (data: FormData) => Promise<void>; label: string; fields: ReactNode; submit: string };

/** Only the visible page participates. Native form association keeps IDs on the checked rows. */
export function Selection({ children, commands, locale, pending }: {
  children: ReactNode;
  commands: Command[];
  locale: UiLocale;
  pending: string;
}) {
  const t = operationsCopy(locale);
  const [count, setCount] = useState(0);
  const [operation, setOperation] = useState("");
  const command = operation ? commands[Number(operation)] : undefined;
  if (!commands.length) return children;

  return (
    <div onChange={(event) => {
      if (!(event.target instanceof HTMLInputElement) || event.target.name !== "ids") return;
      const selected = event.currentTarget.querySelectorAll('input[name="ids"]:checked').length;
      setCount(selected);
      if (!selected) setOperation("");
    }}>
      <p className={styles.note}>{t("selectionHint")}</p>
      {children}
      <div className={styles.selection} data-testid="bulk-bar" hidden={!count}>
        <p role="status">{t("selected")} <strong>{count}</strong></p>
        <label className="sr-only" htmlFor="bulk-operation">{t("controls")}</label>
        <select className="input" id="bulk-operation" value={operation} onChange={event => setOperation(event.target.value)}>
          <option value="">{t("choose")}</option>
          {commands.map((entry, index) => <option key={entry.label} value={index}>{entry.label}</option>)}
        </select>
        {command && (
          <form id="bulk-form" key={operation} action={command.action}>
            {command.fields}
            <SubmitButton className="btn-primary btn-sm" pendingLabel={pending}>{command.submit}</SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
