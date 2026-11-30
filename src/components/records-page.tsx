"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Upload, Download, Search } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { errorText, money } from "@/lib/format";
import { downloadFile, parseCsv, slug, toCsv } from "@/lib/csv";
import { Empty, Loading, Modal, Page, PageHeader, useConfirm } from "@/components/ui";

export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "textarea" | "number" | "money" | "select" | "choice";
  /** for "choice": the list to pick from. Default: every different value already in this column. */
  choices?: (rows: Record<string, unknown>[], editing: Record<string, unknown>) => string[];
  /** for "choice": label of the empty option (default "None") */
  emptyLabel?: string;
  required?: boolean;
  inTable?: boolean;
  options?: { value: string; label: string }[];
  help?: string;
  /** other column names accepted when importing a CSV */
  aliases?: string[];
};

export type Row = Record<string, unknown> & { id: string };

export default function RecordsPage({
  table, title, lead, noun, fields, orderBy = "name", uniqueKey, makeKey, extraFilter, centerColumns = false,
  select = "*", fallbackSelect, extraColumns = [], rowActions,
}: {
  table: string;
  title: string;
  lead: string;
  noun: string;
  fields: Field[];
  orderBy?: string;
  /** a column that must be unique; imports update existing rows with the same value */
  uniqueKey?: string;
  makeKey?: (row: Record<string, unknown>) => string;
  extraFilter?: React.ReactNode;
  /** center every column except the first (name) one */
  centerColumns?: boolean;
  /** columns to load, e.g. with related rows ("*, material_prices(*)") */
  select?: string;
  /** used if `select` fails (e.g. a newer table is not created yet) */
  fallbackSelect?: string;
  /** read-only columns drawn after the field columns */
  extraColumns?: { label: string; render: (r: Row) => React.ReactNode }[];
  /** extra buttons at the start of each row's action buttons */
  rowActions?: (r: Row, reload: () => void) => React.ReactNode;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmUI, confirm] = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    let { data, error } = await supabase().from(table).select(select).order(orderBy);
    if (error && fallbackSelect) ({ data, error } = await supabase().from(table).select(fallbackSelect).order(orderBy));
    if (error) { toast.error(errorText(error)); setRows([]); return; }
    setRows(data as unknown as Row[]);
  }, [table, orderBy, select, fallbackSelect]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const t = query.trim().toLowerCase();
    if (!rows || !t) return rows ?? [];
    return rows.filter((r) => fields.some((f) => String(display(f, r[f.key]) ?? "").toLowerCase().includes(t)));
  }, [rows, query, fields]);

  function display(f: Field, v: unknown) {
    if (v === null || v === undefined || v === "") return "";
    if (f.type === "money") return money(Number(v));
    if (f.type === "select") return f.options?.find((o) => o.value === v)?.label ?? "";
    return String(v);
  }

  function clean(input: Record<string, unknown>) {
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      let v = input[f.key];
      if (typeof v === "string") v = v.trim();
      if (f.type === "number" || f.type === "money") v = v === "" || v == null ? (f.required ? 0 : null) : Number(String(v).replace(/[₱,\s]/g, ""));
      else if (v === "") v = null;
      out[f.key] = v;
    }
    if (uniqueKey && !out[uniqueKey] && makeKey) out[uniqueKey] = makeKey(out);
    return out;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const body = clean(editing);
    const bad = fields.find((f) => f.required && (body[f.key] === null || body[f.key] === "" || Number.isNaN(body[f.key])));
    if (bad) return toast.error(`${bad.label} is required.`);
    setSaving(true);
    const id = editing.id as string | undefined;
    const res = id
      ? await supabase().from(table).update(body).eq("id", id)
      : await supabase().from(table).insert(body);
    setSaving(false);
    if (res.error) return toast.error(errorText(res.error));
    toast.success(id ? "Saved" : `${noun} added`);
    setEditing(null);
    load();
  }

  async function remove(r: Row) {
    const name = String(r.name ?? noun);
    if (!(await confirm(`Delete "${name}"? This cannot be undone.`, "Delete"))) return;
    const { error } = await supabase().from(table).delete().eq("id", r.id);
    if (error) return toast.error(errorText(error));
    toast.success("Deleted");
    load();
  }

  async function importCsv(file: File) {
    const records = parseCsv(await file.text());
    if (!records.length) return toast.error("That file has no rows.");
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const headers = Object.keys(records[0]);
    const map: Record<string, string> = {};
    for (const f of fields) {
      const names = [f.key, f.label, ...(f.aliases ?? [])].map(norm);
      const hit = headers.find((h) => names.includes(norm(h)));
      if (hit) map[f.key] = hit;
    }
    if (!map.name) return toast.error(`The file needs a "Name" column. Found: ${headers.join(", ")}`);
    const bodies = records
      .filter((r) => r[map.name])
      .map((r) => clean(Object.fromEntries(Object.entries(map).map(([k, h]) => [k, r[h]]))))
      .map((b) => { for (const f of fields) if (f.type === "select") delete b[f.key]; return b; });
    if (!(await confirm(`Import ${bodies.length} ${bodies.length === 1 ? noun.toLowerCase() : title.toLowerCase()} from "${file.name}"? Columns matched: ${Object.values(map).join(", ")}.${uniqueKey ? ` Rows with the same ${uniqueKey} as an existing one will update it.` : ""}`, "Import"))) return;
    const q = supabase().from(table);
    const { error } = uniqueKey ? await q.upsert(bodies, { onConflict: uniqueKey }) : await q.insert(bodies);
    if (error) return toast.error(errorText(error));
    toast.success(`Imported ${bodies.length}`);
    load();
  }

  function exportCsv() {
    const cols = fields;
    downloadFile(`${title}.csv`, toCsv(cols.map((f) => f.label), (rows ?? []).map((r) => cols.map((f) => (f.type === "select" ? display(f, r[f.key]) : (r[f.key] as string))))), "text/csv");
  }

  const tableFields = fields.filter((f) => f.inTable);
  const align = (f: Field, i: number) =>
    centerColumns && i > 0 ? "text-center" : f.type === "money" || f.type === "number" ? "text-right" : "";

  return (
    <Page>
      {confirmUI}
      <PageHeader title={title} lead={lead}>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importCsv(f); }} />
        <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={16} /> Import CSV</button>
        <button className="btn" onClick={exportCsv} disabled={!rows?.length}><Download size={16} /> Export CSV</button>
        <button className="btn btn-primary" onClick={() => setEditing({})}><Plus size={16} /> Add {noun.toLowerCase()}</button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative w-full max-w-sm">
          <Search size={16} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input className="input pl-8" placeholder={`Search ${title.toLowerCase()}`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${title}`} />
        </label>
        {extraFilter}
        {rows && <span className="text-sm text-muted">{shown.length} of {rows.length}</span>}
      </div>

      {!rows ? <Loading /> : !rows.length ? (
        <Empty title={`No ${title.toLowerCase()} yet`}>
          <p>Add one with the button above, or bring in a list with <b>Import CSV</b>.</p>
        </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr>{tableFields.map((f, i) => <th key={f.key} className={`th ${align(f, i)}`}>{f.label}</th>)}{extraColumns.map((c) => <th key={c.label} className={`th ${centerColumns ? "text-center" : ""}`}>{c.label}</th>)}<th className="th" /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="hover:bg-soft/60">
                  {tableFields.map((f, i) => (
                    <td key={f.key} className={`td tabular-nums ${align(f, i)} ${i === 0 ? "font-semibold" : ""}`}>{display(f, r[f.key])}</td>
                  ))}
                  {extraColumns.map((c) => <td key={c.label} className={`td tabular-nums ${centerColumns ? "text-center" : ""}`}>{c.render(r)}</td>)}
                  <td className="td whitespace-nowrap text-right">
                    {rowActions?.(r, load)}
                    <button className="btn btn-quiet px-2" onClick={() => setEditing({ ...r })} aria-label={`Edit ${String(r.name)}`}><Pencil size={15} /></button>
                    <button className="btn btn-danger px-2" onClick={() => remove(r)} aria-label={`Delete ${String(r.name)}`}><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `Edit ${noun.toLowerCase()}` : `Add ${noun.toLowerCase()}`} wide>
        {editing && (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => {
              const id = `f-${f.key}`;
              const val = editing[f.key] ?? "";
              const set = (v: unknown) => setEditing({ ...editing, [f.key]: v });
              return (
                <div key={f.key} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
                  <label htmlFor={id} className="label">{f.label}{f.required && " *"}</label>
                  {f.type === "textarea" ? (
                    <textarea id={id} rows={3} className="input" value={String(val)} onChange={(e) => set(e.target.value)} />
                  ) : f.type === "choice" ? (
                    <ChoiceInput id={id} value={String(val)} onChange={set} emptyLabel={f.emptyLabel ?? "None"}
                      options={f.choices ? f.choices(rows ?? [], editing) : distinct(rows ?? [], f.key)} />
                  ) : f.type === "select" ? (
                    <select id={id} className="input" value={String(val)} onChange={(e) => set(e.target.value || null)}>
                      <option value="">None</option>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : (
                    <input id={id} className="input" value={String(val)} onChange={(e) => set(e.target.value)}
                      type={f.type === "money" || f.type === "number" ? "number" : f.type ?? "text"}
                      step="any" min={f.type === "money" ? 0 : undefined} inputMode={f.type === "money" || f.type === "number" ? "decimal" : undefined} />
                  )}
                  {f.help && <p className="mt-1 text-xs text-muted">{f.help}</p>}
                </div>
              );
            })}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
            </div>
          </form>
        )}
      </Modal>
    </Page>
  );
}

export const makeCode = (r: Record<string, unknown>) => slug(String(r.name ?? ""));

const distinct = (rows: Record<string, unknown>[], key: string) =>
  [...new Set(rows.map((r) => String(r[key] ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));

const NEW = "__new__";

/** Dropdown of existing values, with "+ Add new…" that switches to a text box. */
function ChoiceInput({ id, value, options, onChange, emptyLabel }: {
  id: string; value: string; options: string[]; onChange: (v: string) => void; emptyLabel: string;
}) {
  const [typing, setTyping] = useState(() => value !== "" && !options.includes(value));
  if (typing) {
    return (
      <div className="flex gap-2">
        <input id={id} className="input" value={value} autoFocus placeholder="Type a new value" onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="btn shrink-0 px-2.5 text-xs" onClick={() => { setTyping(false); if (!options.includes(value)) onChange(""); }}>
          Pick from list
        </button>
      </div>
    );
  }
  return (
    <select id={id} className="input" value={value}
      onChange={(e) => { if (e.target.value === NEW) { setTyping(true); onChange(""); } else onChange(e.target.value); }}>
      <option value="">{emptyLabel}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
      <option value={NEW}>+ Add new…</option>
    </select>
  );
}
