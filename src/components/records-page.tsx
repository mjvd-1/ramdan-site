"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Pencil, Plus, Trash2, Upload, Download, Search, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { errorText, money } from "@/lib/format";
import { downloadFile, parseCsv, slug, toCsv } from "@/lib/csv";
import { Empty, Loading, Modal, Page, PageHeader, useConfirm } from "@/components/ui";

export type Field = {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "textarea" | "number" | "money" | "percent" | "select" | "choice";
  /** for "choice": the list to pick from. Default: every different value already in this column. */
  choices?: (rows: Record<string, unknown>[], editing: Record<string, unknown>) => string[];
  /** for "choice": label of the empty option (default "None") */
  emptyLabel?: string;
  /** for "choice": show "Edit list" to rename or delete values everywhere in this table */
  manageable?: boolean;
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
  const [listVersion, setListVersion] = useState(0);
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
    if (f.type === "percent") return `${Number(v).toLocaleString("en-PH", { maximumFractionDigits: 2 })}%`;
    if (f.type === "select") return f.options?.find((o) => o.value === v)?.label ?? "";
    return String(v);
  }

  function clean(input: Record<string, unknown>) {
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      let v = input[f.key];
      if (typeof v === "string") v = v.trim();
      if (f.type === "number" || f.type === "money" || f.type === "percent") v = v === "" || v == null ? (f.required ? 0 : null) : Number(String(v).replace(/[₱,%\s]/g, ""));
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
    if (!(await confirm(`Import ${bodies.length} ${noun.toLowerCase()}${bodies.length === 1 ? "" : "s"} from "${file.name}"? Columns matched: ${Object.values(map).join(", ")}.${uniqueKey ? ` Rows with the same ${uniqueKey} as an existing one will update it.` : ""}`, "Import"))) return;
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
    centerColumns && i > 0 ? "text-center" : f.type === "money" || f.type === "number" || f.type === "percent" ? "text-right" : "";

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
        <Empty title={`No ${noun.toLowerCase()}s yet`}>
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
                    <>
                      <ChoiceInput key={`${id}-${listVersion}`} id={id} value={String(val)} onChange={set} emptyLabel={f.emptyLabel ?? "None"}
                        options={f.choices ? f.choices(rows ?? [], editing) : distinct(rows ?? [], f.key)} />
                      {f.manageable && (
                        <ListManager table={table} field={f} rows={rows ?? []}
                          onChanged={(oldValue, newValue) => {
                            if (String(editing[f.key] ?? "") === oldValue) set(newValue ?? "");
                            setListVersion((n) => n + 1);
                            load();
                          }} />
                      )}
                    </>
                  ) : f.type === "select" ? (
                    <select id={id} className="input" value={String(val)} onChange={(e) => set(e.target.value || null)}>
                      <option value="">None</option>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : (
                    <input id={id} className="input" value={String(val)} onChange={(e) => set(e.target.value)}
                      type={f.type === "money" || f.type === "number" || f.type === "percent" ? "number" : f.type ?? "text"}
                      step="any" min={f.type === "money" || f.type === "percent" ? 0 : undefined} inputMode={f.type === "money" || f.type === "number" || f.type === "percent" ? "decimal" : undefined} />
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

/** "Edit list": rename or delete a dropdown value in every row of the table that uses it. */
function ListManager({ table, field, rows, onChanged }: {
  table: string; field: Field; rows: Record<string, unknown>[];
  onChanged: (oldValue: string, newValue: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState("");

  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = String(r[field.key] ?? "").trim();
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const values = [...counts.keys()].sort((a, b) => a.localeCompare(b));
  const what = field.label.toLowerCase();

  async function rename(oldValue: string) {
    const next = (drafts[oldValue] ?? oldValue).trim();
    if (!next || next === oldValue) return;
    setBusy(oldValue);
    const { error } = await supabase().from(table).update({ [field.key]: next }).eq(field.key, oldValue);
    setBusy("");
    if (error) return toast.error(errorText(error));
    toast.success(counts.has(next) ? `Merged "${oldValue}" into "${next}"` : `Renamed to "${next}"`);
    setDrafts((d) => { const n = { ...d }; delete n[oldValue]; return n; });
    onChanged(oldValue, next);
  }

  async function remove(value: string) {
    const used = counts.get(value) ?? 0;
    if (field.required && used > 0) {
      setAsking("");
      return toast.error(`"${value}" is used by ${used} row${used > 1 ? "s" : ""}. Rename it to another ${what} instead.`);
    }
    setBusy(value);
    const { error } = await supabase().from(table).update({ [field.key]: null }).eq(field.key, value);
    setBusy(""); setAsking("");
    if (error) return toast.error(errorText(error));
    toast.success(`Deleted "${value}"`);
    onChanged(value, null);
  }

  if (!open) {
    return (
      <button type="button" className="mt-1 text-xs font-semibold text-accent hover:underline" onClick={() => setOpen(true)}>
        Edit list
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-md border border-line bg-soft/50 p-2">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-bold text-muted">Edit {what} list</span>
        <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={() => { setOpen(false); setAsking(""); }}>Done</button>
      </div>
      {values.length === 0 ? (
        <p className="px-1 py-2 text-xs text-muted">No values yet. Choose “+ Add new…” above to add one.</p>
      ) : (
        <ul className="max-h-56 space-y-1 overflow-y-auto">
          {values.map((v) => {
            const draft = drafts[v] ?? v;
            const changed = draft.trim() !== v && draft.trim() !== "";
            const used = counts.get(v) ?? 0;
            return (
              <li key={v} className="flex items-center gap-1.5">
                <input className="input py-1 text-xs" aria-label={`Rename ${v}`} value={draft} disabled={busy === v}
                  onChange={(e) => setDrafts({ ...drafts, [v]: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); rename(v); } }} />
                <span className="w-14 shrink-0 text-right text-[11px] text-muted tabular-nums" title={`Used by ${used}`}>{used} used</span>
                {changed ? (
                  <>
                    <button type="button" className="btn shrink-0 px-1.5 py-1" title="Save new name" aria-label={`Save new name for ${v}`} onClick={() => rename(v)}><Check size={14} /></button>
                    <button type="button" className="btn btn-quiet shrink-0 px-1.5 py-1" title="Cancel" aria-label="Cancel rename"
                      onClick={() => setDrafts((d) => { const n = { ...d }; delete n[v]; return n; })}><X size={14} /></button>
                  </>
                ) : asking === v ? (
                  <>
                    <button type="button" className="btn shrink-0 border-warn px-2 py-1 text-xs text-warn" onClick={() => remove(v)}>Delete</button>
                    <button type="button" className="btn btn-quiet shrink-0 px-1.5 py-1" aria-label="Keep it" onClick={() => setAsking("")}><X size={14} /></button>
                  </>
                ) : (
                  <button type="button" className="btn btn-danger shrink-0 px-1.5 py-1" title="Delete" aria-label={`Delete ${v}`} onClick={() => setAsking(v)}><Trash2 size={14} /></button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-1.5 px-1 text-[11px] text-muted">Renaming changes it on every row that uses it. Deleting clears it from those rows.</p>
    </div>
  );
}
