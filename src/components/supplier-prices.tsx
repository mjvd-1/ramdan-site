"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { dateText, errorText, money } from "@/lib/format";
import { Modal } from "@/components/ui";

type Offer = { id: string; supplier_id: string; price: number; notes: string | null; updated_at: string };
type Option = { value: string; label: string };
export type MaterialLite = { id: string; name: string; unit: string; price: number; supplier_id: string | null };

/** Lists and edits the supplier prices of one material. */
export default function SupplierPrices({ material, suppliers, onClose, onChanged }: {
  material: MaterialLite | null; suppliers: Option[]; onClose: () => void; onChanged: () => void;
}) {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [missingTable, setMissingTable] = useState(false);
  const [draft, setDraft] = useState({ supplier_id: "", price: "", notes: "" });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!material) return;
    const { data, error } = await supabase().from("material_prices")
      .select("id,supplier_id,price,notes,updated_at").eq("material_id", material.id).order("price");
    if (error) {
      if (/material_prices/.test(error.message)) setMissingTable(true);
      else toast.error(errorText(error));
      setOffers([]);
      return;
    }
    setOffers((data ?? []).map((o) => ({ ...o, price: Number(o.price) })) as Offer[]);
  }, [material]);

  useEffect(() => {
    setOffers(null); setEdits({}); setDraft({ supplier_id: "", price: "", notes: "" }); setMissingTable(false);
    load();
  }, [load]);

  if (!material) return null;
  const name = (id: string | null) => suppliers.find((s) => s.value === id)?.label ?? "Unknown supplier";
  const used = new Set((offers ?? []).map((o) => o.supplier_id));
  const free = suppliers.filter((s) => !used.has(s.value));
  const lowest = Math.min(material.price, ...(offers ?? []).map((o) => o.price));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const price = Number(draft.price);
    if (!draft.supplier_id) return toast.error("Choose a supplier.");
    if (draft.price === "" || !Number.isFinite(price) || price < 0) return toast.error("Enter a price.");
    setBusy(true);
    const { error } = await supabase().from("material_prices")
      .insert({ material_id: material!.id, supplier_id: draft.supplier_id, price, notes: draft.notes.trim() || null });
    setBusy(false);
    if (error) return toast.error(errorText(error));
    setDraft({ supplier_id: "", price: "", notes: "" });
    toast.success("Supplier price added");
    load(); onChanged();
  }

  const dropEdit = (id: string) => setEdits((cur) => { const next = { ...cur }; delete next[id]; return next; });

  async function savePrice(o: Offer) {
    const v = edits[o.id];
    const price = Number(v);
    if (v === undefined || v === "" || !Number.isFinite(price) || price < 0) return;
    if (price === o.price) { dropEdit(o.id); return; }
    const { error } = await supabase().from("material_prices").update({ price }).eq("id", o.id);
    if (error) return toast.error(errorText(error));
    dropEdit(o.id);
    toast.success("Price updated");
    load(); onChanged();
  }

  async function remove(o: Offer) {
    const { error } = await supabase().from("material_prices").delete().eq("id", o.id);
    if (error) return toast.error(errorText(error));
    toast.success(`Removed ${name(o.supplier_id)}`);
    load(); onChanged();
  }

  return (
    <Modal open onClose={onClose} title={`Supplier prices: ${material.name}`} wide>
      {missingTable ? (
        <p className="text-sm text-warn">
          Supplier prices need a one-time database update. Run <code className="rounded bg-soft px-1">supabase/002_supplier_prices.sql</code> in
          Supabase → SQL Editor, then reopen this window.
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">
            Each estimate can use any of these prices. Pick one per estimate in its <b>Materials</b> tab.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr><th className="th">Supplier</th><th className="th text-right">Price per {material.unit}</th><th className="th">Updated</th><th className="th" /></tr></thead>
              <tbody>
                <tr className="bg-soft/60">
                  <td className="td"><b>Main price</b>{material.supplier_id && <span className="text-muted"> · {name(material.supplier_id)}</span>}</td>
                  <td className="td num">{money(material.price)}{material.price === lowest && (offers?.length ?? 0) > 0 && <Cheapest />}</td>
                  <td className="td text-muted">Edit with ✏️</td>
                  <td className="td" />
                </tr>
                {offers === null ? (
                  <tr><td className="td text-muted" colSpan={4}>Loading…</td></tr>
                ) : offers.map((o) => (
                  <tr key={o.id}>
                    <td className="td">{name(o.supplier_id)}{o.notes && <small className="block text-xs text-muted">{o.notes}</small>}</td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-2">
                        {o.price === lowest && <Cheapest />}
                        <input type="number" min={0} step="any" inputMode="decimal" aria-label={`Price from ${name(o.supplier_id)}`}
                          className="input w-32 text-right tabular-nums" value={edits[o.id] ?? String(o.price)}
                          onChange={(e) => setEdits({ ...edits, [o.id]: e.target.value })}
                          onBlur={() => savePrice(o)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), savePrice(o))} />
                      </div>
                    </td>
                    <td className="td text-muted">{dateText(o.updated_at)}</td>
                    <td className="td text-right">
                      <button type="button" className="btn btn-danger px-2" onClick={() => remove(o)} aria-label={`Remove ${name(o.supplier_id)}`}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {suppliers.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Add suppliers first on the <Link href="/suppliers" className="font-semibold text-accent underline">Supplier Database</Link>.</p>
          ) : free.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Every supplier already has a price for this material.</p>
          ) : (
            <form onSubmit={add} className="mt-5 grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[1.3fr_0.8fr_1fr_auto] sm:items-end">
              <div><label htmlFor="sp-sup" className="label">Supplier</label>
                <select id="sp-sup" className="input" value={draft.supplier_id} onChange={(e) => setDraft({ ...draft, supplier_id: e.target.value })}>
                  <option value="">Choose…</option>
                  {free.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select></div>
              <div><label htmlFor="sp-price" className="label">Price (₱)</label>
                <input id="sp-price" type="number" min={0} step="any" inputMode="decimal" className="input text-right" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} /></div>
              <div><label htmlFor="sp-notes" className="label">Notes</label>
                <input id="sp-notes" className="input" placeholder="e.g. delivery included" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></div>
              <button className="btn btn-primary" disabled={busy}><Plus size={16} /> Add</button>
            </form>
          )}
        </>
      )}
      <div className="mt-5 flex justify-end"><button type="button" className="btn" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

const Cheapest = () => (
  <span className="ml-2 rounded-full bg-good-soft px-2 py-0.5 text-[11px] font-semibold text-good">Cheapest</span>
);
