"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function PageHeader({ title, lead, children }: { title: string; lead?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-extrabold tracking-tight [font-stretch:112%]">{title}</h1>
        {lead && <p className="mt-1 max-w-[65ch] text-sm text-muted">{lead}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:py-8">{children}</div>
);

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-3 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <p className="py-10 text-center text-sm text-muted">{label}</p>;
}

/** Modal used for confirmations and forms. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean | "xl" }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  // Runs only when the modal opens (not on every keystroke), so typing stays in the box you clicked.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/45 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-xl bg-surface p-6 shadow-2xl ${wide === "xl" ? "max-w-6xl" : wide ? "max-w-2xl" : "max-w-md"}`}>
        <h2 className="mb-4 text-lg font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** const [confirmUI, confirm] = useConfirm();  if (await confirm("Delete?", "Delete")) … */
export function useConfirm() {
  const [state, setState] = useState<{ message: string; ok: string; resolve: (v: boolean) => void } | null>(null);
  const confirm = useCallback((message: string, ok = "OK") => new Promise<boolean>((resolve) => setState({ message, ok, resolve })), []);
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const ui = (
    <Modal open={!!state} onClose={() => close(false)} title="Please confirm">
      <p className="mb-6">{state?.message}</p>
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={() => close(false)}>Cancel</button>
        <button className="btn btn-primary" onClick={() => close(true)}>{state?.ok}</button>
      </div>
    </Modal>
  );
  return [ui, confirm] as const;
}
