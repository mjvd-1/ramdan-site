"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { CATNAME, MEASURES, num, type CustomItem, type ItemType, type PriceBook } from "@/lib/boq";
import { money } from "@/lib/format";
import { Modal } from "@/components/ui";

const UNITS = ["m³", "m²", "lm", "pc", "set", "lot", "bag", "kg", "unit", "day", "set·mo"];
const DEFAULT_UNIT: Record<ItemType, string> = { vol: "m³", area: "m²", len: "lm", count: "pc", rent: "set·mo", fixed: "lot" };

type Draft = { name: string; unit: string; type: ItemType; lab: string; eq: string; mats: { code: string; f: string }[] };

const toDraft = (c?: CustomItem): Draft => c
  ? { name: c.name, unit: c.unit, type: c.type, lab: String(c.lab || ""), eq: String(c.eq || ""), mats: Object.entries(c.m).map(([code, f]) => ({ code, f: String(f) })) }
  : { name: "", unit: "m²", type: "area", lab: "", eq: "", mats: [] };

/** Add or edit an item that belongs to one estimate. */
export default function CustomItemModal({ cat, item, book, onSave, onClose }: {
  cat: string; item?: CustomItem; book: PriceBook;
  onSave: (item: CustomItem) => void; onClose: () => void;
}) {
  const [d, setD] = useState<Draft>(() => toDraft(item));
  const materials = useMemo(() => Object.values(book).sort((a, b) => a.name.localeCompare(b.name)), [book]);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const setMat = (i: number, patch: Partial<Draft["mats"][number]>) => set({ mats: d.mats.map((m, j) => (j === i ? { ...m, ...patch } : m)) });

  const matCost = d.mats.reduce((t, m) => t + num(m.f) * (book[m.code]?.price ?? 0), 0);
  const unitCost = matCost + num(d.lab) + num(d.eq);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!d.name.trim()) return toast.error("Give the item a name.");
    if (!d.unit.trim()) return toast.error("Choose a unit.");
    const m: Record<string, number> = {};
    for (const row of d.mats) if (row.code && num(row.f) > 0) m[row.code] = (m[row.code] ?? 0) + num(row.f);
    onSave({
      id: item?.id ?? `c_${crypto.randomUUID().slice(0, 8)}`,
      cat, name: d.name.trim(), unit: d.unit.trim(), type: d.type, m, lab: num(d.lab), eq: num(d.eq),
    });
  }

  return (
    <Modal open onClose={onClose} title={item ? `Edit item: ${item.name}` : `Add item to ${CATNAME[cat]}`} wide>
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <div>
            <label htmlFor="ci-name" className="label">Description *</label>
            <input id="ci-name" className="input" value={d.name} placeholder="e.g. Concrete fence" onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ci-unit" className="label">Unit *</label>
            <input id="ci-unit" className="input" list="ci-units" value={d.unit} onChange={(e) => set({ unit: e.target.value })} />
            <datalist id="ci-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          </div>
        </div>

        <fieldset>
          <legend className="label">How is the quantity measured?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {MEASURES.map((m) => (
              <label key={m.type} className={`flex cursor-pointer gap-2 rounded-md border p-2.5 text-sm ${d.type === m.type ? "border-accent bg-navy-soft" : "border-line"}`}>
                <input type="radio" name="ci-type" className="mt-0.5 accent-[var(--color-accent)]" checked={d.type === m.type}
                  onChange={() => set({ type: m.type, unit: d.unit === DEFAULT_UNIT[d.type] ? DEFAULT_UNIT[m.type] : d.unit })} />
                <span><b className="block">{m.label}</b><span className="text-xs text-muted">{m.example}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Materials used per 1 {d.unit || "unit"}</span>
            <button type="button" className="btn px-2.5 py-1 text-xs" onClick={() => set({ mats: [...d.mats, { code: "", f: "" }] })}><Plus size={14} /> Add material</button>
          </div>
          {d.mats.length === 0 ? (
            <p className="rounded-md border border-dashed border-line px-3 py-3 text-sm text-muted">
              No materials yet. Add the materials that go into one {d.unit || "unit"}, e.g. 12.5 pcs hollow block per m².
              Materials come from the <Link href="/materials" className="font-semibold text-accent underline" target="_blank">Material database</Link>.
            </p>
          ) : (
            <div className="space-y-2">
              {d.mats.map((row, i) => {
                const mat = book[row.code];
                return (
                  <div key={i} className="grid grid-cols-[1fr_110px_auto_auto] items-center gap-2">
                    <select className="input" aria-label="Material" value={row.code} onChange={(e) => setMat(i, { code: e.target.value })}>
                      <option value="">Choose a material…</option>
                      {materials.map((m) => <option key={m.code} value={m.code}>{`${m.name} (${money(m.price)}/${m.unit})`}</option>)}
                    </select>
                    <input type="number" min={0} step="any" inputMode="decimal" aria-label="Amount per unit" placeholder="Amount"
                      className="input text-right tabular-nums" value={row.f} onChange={(e) => setMat(i, { f: e.target.value })} />
                    <span className="w-14 text-sm text-muted">{mat?.unit ?? ""}</span>
                    <button type="button" className="btn btn-quiet px-1.5" aria-label="Remove material" onClick={() => set({ mats: d.mats.filter((_, j) => j !== i) })}><X size={16} /></button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="ci-lab" className="label">Labor per {d.unit || "unit"} (₱)</label>
            <input id="ci-lab" type="number" min={0} step="any" inputMode="decimal" className="input text-right" value={d.lab} placeholder="0" onChange={(e) => set({ lab: e.target.value })} />
          </div>
          <div>
            <label htmlFor="ci-eq" className="label">Equipment per {d.unit || "unit"} (₱)</label>
            <input id="ci-eq" type="number" min={0} step="any" inputMode="decimal" className="input text-right" value={d.eq} placeholder="0" onChange={(e) => set({ eq: e.target.value })} />
          </div>
          <div className="rounded-md bg-soft px-3 py-2">
            <span className="label mb-0">Cost per {d.unit || "unit"}</span>
            <b className="block text-lg tabular-nums">{money(unitCost)}</b>
            <span className="text-xs text-muted">Materials {money(matCost)}</span>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{item ? "Save item" : "Add item"}</button>
        </div>
      </form>
    </Modal>
  );
}
