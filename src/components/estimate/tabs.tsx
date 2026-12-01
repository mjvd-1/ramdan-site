"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Pencil, Plus, Printer, RotateCcw, Trash2, X } from "lucide-react";
import {
  CATS, FIELDS, ITEMS, ITEM, CATNAME, itemsOf, laborPct, materialLaborPct, priceOf, qtyOf, bom, cheapestPick, boqRows, crewDaily, elecLoad, eqRate, labRate, line, num, roundUp, unitMat,
  type BoqRow, type CustomItem, type FieldKey, type Footing, type PriceBook, type ProjectData, type Summary, type WorkItem,
} from "@/lib/boq";
import { fx, longDate, money } from "@/lib/format";
import { Empty } from "@/components/ui";
import type { TabId, Update } from "./editor";
import CustomItemModal from "./custom-item";
import FootingCalc from "./footing-calc";
import CalcModal from "./calc-modal";
import { CALCS, CALC_ROWS, newCalc, type Calc } from "@/lib/calcs";

type Props = {
  data: ProjectData; book: PriceBook; update: Update; summary: Summary;
  meta: { name: string; location: string; ownerName: string };
  confirm: (msg: string, ok?: string) => Promise<boolean>;
  setTab: (t: TabId) => void;
};

const NumIn = ({ id, value, onChange, className = "", placeholder, label, align = "right" }: {
  id: string; value: string | number; onChange: (v: string) => void; className?: string; placeholder?: string; label?: string; align?: "left" | "right";
}) => (
  <input id={id} type="number" inputMode="decimal" min={0} step="any" aria-label={label}
    className={`input block tabular-nums ${align === "right" ? "text-right" : "text-left"} ${className}`} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
);

function NoQuantities({ setTab }: { setTab: (t: TabId) => void }) {
  return <Empty title="No quantities yet"><button className="btn btn-primary" onClick={() => setTab("estimate")}>Enter measurements</button></Empty>;
}

/* ---------- Estimate ---------- */
export function EstimateTab({ data, book, update, summary, confirm, focusItem, clearFocus }: Props & { focusItem: string | null; clearFocus: () => void }) {
  const [adding, setAdding] = useState<{ cat: string; item?: CustomItem } | null>(null);
  const [footCalc, setFootCalc] = useState<{ footing?: Footing } | null>(null);
  const [calcOpen, setCalcOpen] = useState<{ calc: Calc; isNew: boolean } | null>(null);

  const saveCalc = (c: Calc) => {
    update((d) => {
      const list = d.calcs ?? [];
      return { ...d, calcs: list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [...list, c] };
    });
    setCalcOpen(null);
  };
  const deleteCalc = async (id: string) => {
    const c = data.calcs?.find((x) => x.id === id);
    if (!(await confirm(`Delete ${c ? `${CALCS[c.kind].noun.toLowerCase()} ${c.mark}` : "this item"} and all its quantities? You can undo this.`, "Delete"))) return;
    update((d) => ({ ...d, calcs: (d.calcs ?? []).filter((x) => x.id !== id) }));
    setCalcOpen(null);
  };

  const saveFooting = (f: Footing) => {
    update((d) => {
      const list = d.footings ?? [];
      return { ...d, footings: list.some((x) => x.id === f.id) ? list.map((x) => (x.id === f.id ? f : x)) : [...list, f] };
    });
    setFootCalc(null);
  };
  const deleteFooting = async (id: string) => {
    const f = data.footings?.find((x) => x.id === id);
    if (!(await confirm(`Delete footing ${f?.mark ?? ""} and all its quantities? You can undo this.`, "Delete footing"))) return;
    update((d) => ({ ...d, footings: (d.footings ?? []).filter((x) => x.id !== id) }));
    setFootCalc(null);
  };

  useEffect(() => {
    if (!focusItem) return;
    const row = document.getElementById(`row-${focusItem}`);
    row?.scrollIntoView({ block: "center", behavior: "smooth" });
    row?.querySelector("input")?.focus({ preventScroll: true });
    row?.classList.add("bg-flash");
    const t = setTimeout(() => { row?.classList.remove("bg-flash"); clearFocus(); }, 1600);
    return () => clearTimeout(t);
  }, [focusItem, clearFocus]);

  const setQty = (id: string, k: FieldKey, v: string) =>
    update((d) => ({ ...d, qty: { ...d.qty, [id]: { ...d.qty[id], [k]: v } } }));

  const saveItem = (item: CustomItem) => {
    update((d) => {
      const exists = d.custom.some((c) => c.id === item.id);
      return { ...d, custom: exists ? d.custom.map((c) => (c.id === item.id ? item : c)) : [...d.custom, item] };
    });
    setAdding(null);
  };

  const removeItem = async (item: WorkItem) => {
    if (!(await confirm(`Remove "${item.name}" from this estimate? You can undo this.`, "Remove item"))) return;
    update((d) => {
      const qty = { ...d.qty }; delete qty[item.id];
      return { ...d, qty, custom: d.custom.filter((c) => c.id !== item.id) };
    });
  };

  const all = itemsOf(data);

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-1.5">
        {CATS.map(([c, n]) => (
          <a key={c} href={`#sec-${c}`} className="rounded-full bg-navy-soft px-3 py-1 text-[13px] font-semibold text-accent hover:bg-navy hover:text-white">{n}</a>
        ))}
      </div>
      <p className="mb-4 text-sm text-muted">Enter sizes in meters. Quantities and costs update as you type and save automatically. Use <b>+ Add item</b> in any section for work that is not listed.</p>
      {CATS.map(([c, n]) => (
        <section key={c} id={`sec-${c}`} className="card mb-4 scroll-mt-48 overflow-x-auto p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{n}</h2>
            <strong className="text-lg text-accent tabular-nums">{money(summary.cats[c]?.total)}</strong>
          </div>
          <table className="w-full min-w-[800px] text-sm">
            <thead><tr><th className="th w-[24%]">Item</th><th className="th">Measurements</th><th className="th text-right">Quantity</th><th className="th text-right">Unit cost</th><th className="th text-right">Amount</th><th className="th w-[72px]" /></tr></thead>
            <tbody>
              {all.filter((i) => i.cat === c).map((it) => {
                const l = line(it, data, book);
                const v = data.qty[it.id] ?? {};
                const dim = l.q ? "" : "text-faint";
                const mats = Object.keys(it.m).length;
                if (it.derived) {
                  const ft = data.footings?.find((x) => x.id === it.derived);
                  const cc = data.calcs?.find((x) => x.id === it.derived);
                  return (
                    <tr key={it.id} id={`row-${it.id}`} className="border-b border-soft bg-navy-soft/40">
                      <td className="px-2 py-2">
                        <b className="block text-accent">{it.name}</b>
                        <small className="text-muted"><span className="mr-1 rounded bg-navy px-1.5 py-px text-[10px] font-bold tracking-wide text-white uppercase">Calculated</span>{it.alias}</small>
                      </td>
                      <td className="px-2 py-2 text-xs text-muted">From the {cc ? CALCS[cc.kind].title.toLowerCase() : "footing"} calculator. Open ✏️ to change sizes or scope.</td>
                      <td className="num px-2 whitespace-nowrap">{fx(l.q)} {it.unit}</td>
                      <td className="num px-2 whitespace-nowrap text-muted">{money(unitMat(it, book) + labRate(it, data, book) + eqRate(it, data))}</td>
                      <td className="num px-2 font-bold whitespace-nowrap">{money(l.total)}</td>
                      <td className="px-1 text-right whitespace-nowrap">
                        {ft && <>
                          <button className="btn btn-quiet px-1.5" title="Open footing calculator" aria-label={`Edit footing ${ft.mark}`} onClick={() => setFootCalc({ footing: ft })}><Pencil size={15} /></button>
                          <button className="btn btn-danger px-1.5" title="Delete footing" aria-label={`Delete footing ${ft.mark}`} onClick={() => deleteFooting(ft.id)}><Trash2 size={15} /></button>
                        </>}
                        {cc && <>
                          <button className="btn btn-quiet px-1.5" title="Open calculator" aria-label={`Edit ${cc.mark}`} onClick={() => setCalcOpen({ calc: cc, isNew: false })}><Pencil size={15} /></button>
                          <button className="btn btn-danger px-1.5" title="Delete" aria-label={`Delete ${cc.mark}`} onClick={() => deleteCalc(cc.id)}><Trash2 size={15} /></button>
                        </>}
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={it.id} id={`row-${it.id}`} className="border-b border-soft transition-colors">
                    <td className="px-2 py-2">
                      <b className={`block ${l.q ? "text-accent" : ""}`}>{it.name}</b>
                      {it.custom
                        ? <small className="text-muted"><span className="mr-1 rounded bg-navy-soft px-1.5 py-px text-[10px] font-bold tracking-wide text-accent uppercase">Added</span>{mats ? `${mats} material${mats > 1 ? "s" : ""}` : "no materials"}</small>
                        : <small className="text-muted italic">{it.alias}</small>}
                      {it.id === "footing" && (
                        <button className="btn mt-1.5 px-2 py-1 text-xs" onClick={() => setFootCalc({})}>Footing calculator</button>
                      )}
                      {CALC_ROWS[it.id] && (
                        <button className="btn mt-1.5 px-2 py-1 text-xs"
                          onClick={() => setCalcOpen({ calc: newCalc(CALC_ROWS[it.id].kind, data.calcs ?? [], CALC_ROWS[it.id].preset), isNew: true })}>
                          {CALCS[CALC_ROWS[it.id].kind].title} calculator
                        </button>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex flex-wrap gap-2">
                        {FIELDS[it.type].map(([k, label, unit]) => (
                          <label key={k} className="flex w-[100px] flex-col text-[11px] font-semibold text-muted">
                            <span>{label} {unit && <i className="font-normal not-italic text-faint">{unit}</i>}</span>
                            <NumIn id={`q-${it.id}-${k}`} value={v[k] ?? ""} onChange={(val) => setQty(it.id, k, val)}
                              placeholder={k === "N" && it.type !== "count" && it.type !== "rent" ? "1" : "0"} className="py-1" />
                          </label>
                        ))}
                      </div>
                    </td>
                    <td className={`num px-2 whitespace-nowrap ${dim}`}>{fx(l.q)} {it.unit}</td>
                    <td className="num px-2 whitespace-nowrap text-muted">{money(unitMat(it, book) + labRate(it, data, book) + eqRate(it, data))}</td>
                    <td className={`num px-2 font-bold whitespace-nowrap ${dim}`}>{money(l.total)}</td>
                    <td className="px-1 text-right whitespace-nowrap">
                      {it.custom && <>
                        <button className="btn btn-quiet px-1.5" title="Edit item" aria-label={`Edit ${it.name}`}
                          onClick={() => setAdding({ cat: c, item: data.custom.find((x) => x.id === it.id) })}><Pencil size={15} /></button>
                        <button className="btn btn-danger px-1.5" title="Remove item" aria-label={`Remove ${it.name}`} onClick={() => removeItem(it)}><Trash2 size={15} /></button>
                      </>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <button className="btn mt-3" onClick={() => setAdding({ cat: c })}><Plus size={15} /> Add item to {n}</button>
        </section>
      ))}
      {calcOpen && (
        <CalcModal calc={calcOpen.calc} isNew={calcOpen.isNew} data={data} book={book} onSave={saveCalc}
          onDelete={deleteCalc} onClose={() => setCalcOpen(null)} />
      )}
      {footCalc && (
        <FootingCalc footing={footCalc.footing} data={data} book={book} onSave={saveFooting}
          onDelete={deleteFooting} onClose={() => setFootCalc(null)} />
      )}
      {adding && <CustomItemModal cat={adding.cat} item={adding.item} book={book} onSave={saveItem} onClose={() => setAdding(null)} />}
    </div>
  );
}

/* ---------- totals block ---------- */
function Row({ label, v, cls = "" }: { label: string; v: number; cls?: string }) {
  return <tr className={cls}><td className="px-2 py-1.5">{label}</td><td className="num px-2 py-1.5">{money(v)}</td></tr>;
}

function Totals({ summary, data, full = true }: { summary: Summary; data: ProjectData; full?: boolean }) {
  const q = data.quote;
  return (
    <table className="ml-auto w-full max-w-md text-sm">
      <tbody>
        {full && <>
          <Row label="Materials" v={summary.mat} /><Row label="Labor" v={summary.lab} /><Row label="Equipment" v={summary.eq} />
          <Row label="Direct cost" v={summary.direct} cls="border-t border-rule font-bold" />
          <Row label={`Contingency (${fx(num(q.contingency))}%)`} v={summary.contingency} />
          <Row label={`Overhead and profit (${fx(num(q.markup))}%)`} v={summary.markup} />
        </>}
        {!full && <Row label="Subtotal" v={summary.sub} />}
        {q.vat && <Row label="VAT (12%)" v={summary.vat} />}
        <tr className="border-t-2 border-rule text-lg font-extrabold text-accent">
          <td className="px-2 py-2">{full ? "Total project cost" : "Total contract price"}</td><td className="num px-2 py-2">{money(summary.total)}</td>
        </tr>
      </tbody>
    </table>
  );
}

/* ---------- BOQ ---------- */
const cell = "border border-line px-2 py-1.5";
const head = `${cell} bg-soft text-[12px] font-bold text-ink`;

export function BoqTab({ data, book, update, summary, setTab }: Props) {
  const rows = boqRows(data, book);
  if (!rows.length) return <NoQuantities setTab={setTab} />;

  // Group the flat row list into sections with their items.
  const sections: { letter: string; name: string; cat: string; items: Extract<BoqRow, { no: string }>[] }[] = [];
  for (const r of rows) {
    if ("head" in r) sections.push({ letter: r.letter, name: r.name, cat: r.cat, items: [] });
    else sections[sections.length - 1].items.push(r);
  }
  const setRemark = (id: string, v: string) => update((d) => ({ ...d, remarks: { ...d.remarks, [id]: v } }));
  const amt = (v: number) => <td className={`${cell} text-right tabular-nums`}>{money(v)}</td>;
  const unit = (v: number) => <td className={`${cell} text-right text-muted tabular-nums`}>{money(v)}</td>;

  return (
    <div className="space-y-4">
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[1380px] border-collapse text-sm">
          <thead>
            <tr>
              <th rowSpan={2} className={`${head} w-[64px] text-center`}>Item</th>
              <th rowSpan={2} className={`${head} min-w-[260px] text-center`}>Description</th>
              <th rowSpan={2} className={`${head} w-[64px] text-right`}>Qty</th>
              <th rowSpan={2} className={`${head} w-[60px] text-center`}>Unit</th>
              {["Material", "Labor", "Equipment", "Total"].map((g) => <th key={g} colSpan={2} className={`${head} text-center`}>{g}</th>)}
              <th rowSpan={2} className={`${head} w-[190px] text-center`}>Remarks</th>
            </tr>
            <tr>
              {["Material", "Labor", "Equipment", "Total"].flatMap((g) => [
                <th key={`${g}-u`} className={`${head} w-[96px] text-right`}>Unit cost</th>,
                <th key={`${g}-a`} className={`${head} w-[112px] text-right`}>Amount</th>,
              ])}
            </tr>
          </thead>
          {sections.map((sec) => {
            const t = summary.cats[sec.cat];
            return (
              <tbody key={sec.cat}>
                <tr><td colSpan={13} className="bg-navy px-2.5 py-2 text-[15px] font-bold text-white">{sec.letter}. {sec.name}</td></tr>
                {sec.items.map(({ no, item, l }) => {
                  const um = unitMat(item, book), ul = labRate(item, data, book), ue = eqRate(item, data);
                  return (
                    <tr key={no} className="hover:bg-soft/50">
                      <td className={`${cell} text-center text-muted tabular-nums`}>{no}</td>
                      <td className={cell}>
                        <b className="font-semibold">{item.name}</b>
                        {item.custom ? <span className="ml-2 text-xs text-muted">added</span> : item.alias && <span className="ml-2 text-xs text-muted">{item.alias}</span>}
                      </td>
                      <td className={`${cell} text-right tabular-nums`}>{fx(l.q)}</td>
                      <td className={`${cell} text-center`}>{item.unit}</td>
                      {unit(um)}{amt(l.mat)}
                      {unit(ul)}{amt(l.lab)}
                      {unit(ue)}{amt(l.eq)}
                      {unit(um + ul + ue)}<td className={`${cell} text-right font-bold tabular-nums`}>{money(l.total)}</td>
                      <td className={`${cell} p-1`}>
                        <input className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-xs hover:border-line focus:border-accent focus:outline-none"
                          aria-label={`Remarks for ${item.name}`} placeholder="Add a remark" value={data.remarks[item.id] ?? ""}
                          onChange={(e) => setRemark(item.id, e.target.value)} />
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-soft font-bold">
                  <td className={cell} />
                  <td className={cell} colSpan={3}>{sec.name} total</td>
                  <td className={cell} />{amt(t.mat)}
                  <td className={cell} />{amt(t.lab)}
                  <td className={cell} />{amt(t.eq)}
                  <td className={cell} /><td className={`${cell} text-right tabular-nums`}>{money(t.total)}</td>
                  <td className={cell} />
                </tr>
              </tbody>
            );
          })}
          <tfoot>
            <tr className="font-extrabold">
              <td className={`${cell} border-t-2 border-t-rule`} />
              <td className={`${cell} border-t-2 border-t-rule`} colSpan={3}>Direct cost</td>
              <td className={`${cell} border-t-2 border-t-rule`} /><td className={`${cell} border-t-2 border-t-rule text-right tabular-nums`}>{money(summary.mat)}</td>
              <td className={`${cell} border-t-2 border-t-rule`} /><td className={`${cell} border-t-2 border-t-rule text-right tabular-nums`}>{money(summary.lab)}</td>
              <td className={`${cell} border-t-2 border-t-rule`} /><td className={`${cell} border-t-2 border-t-rule text-right tabular-nums`}>{money(summary.eq)}</td>
              <td className={`${cell} border-t-2 border-t-rule`} /><td className={`${cell} border-t-2 border-t-rule text-right text-accent tabular-nums`}>{money(summary.direct)}</td>
              <td className={`${cell} border-t-2 border-t-rule`} />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="card p-4"><Totals summary={summary} data={data} />
        <p className="mt-2 text-right text-xs text-muted">Contingency, overhead and VAT are set in the Quotation tab.</p></div>
    </div>
  );
}

/* ---------- Materials ---------- */
export function MaterialsTab({ data, book, update, setTab }: Props) {
  const b = bom(data);
  const codes = Object.keys(b);
  if (!codes.length) return <NoQuantities setTab={setTab} />;

  const rows = codes.map((code) => {
    const m = book[code];
    const unit = m?.unit ?? "";
    const q = roundUp(b[code], unit);
    return { code, m, unit, q, amt: q * (m?.price ?? 0) };
  });
  const total = rows.reduce((t, r) => t + r.amt, 0);
  const withChoices = rows.filter((r) => r.m?.offers?.length);
  const pick = (code: string, offerId: string) =>
    update((d) => ({ ...d, supplierPick: { ...d.supplierPick, [code]: offerId } }));
  const pickAll = (choose: (m: NonNullable<(typeof rows)[number]["m"]>) => string) =>
    update((d) => ({ ...d, supplierPick: { ...d.supplierPick, ...Object.fromEntries(withChoices.map((r) => [r.code, choose(r.m!)])) } }));

  return (
    <div className="card overflow-x-auto p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-[65ch] text-sm text-muted">
          What to buy, rounded up to whole units. Choose a supplier for each material; prices and suppliers are kept in the{" "}
          <Link href="/materials" className="font-semibold text-accent underline">Material database</Link>.
        </p>
        {withChoices.length > 0 && (
          <div className="flex gap-2">
            <button className="btn" onClick={() => pickAll(cheapestPick)}>Use cheapest for all</button>
            <button className="btn btn-quiet" onClick={() => pickAll(() => "")}>Use main prices</button>
          </div>
        )}
      </div>
      <table className="w-full min-w-[820px] text-sm">
        <thead><tr><th className="th">Material</th><th className="th text-right">Quantity</th><th className="th">Unit</th><th className="th">Supplier</th><th className="th text-right">Unit price</th><th className="th text-right">Amount</th></tr></thead>
        <tbody>
          {rows.map(({ code, m, unit, q, amt }) => {
            const offers = m?.offers ?? [];
            const chosen = offers.some((o) => o.id === data.supplierPick[code]) ? data.supplierPick[code] : "";
            const best = m ? cheapestPick(m) : "";
            return (
              <tr key={code}>
                <td className="td">{m?.name ?? <span className="text-warn">{code} (missing from Material database)</span>}</td>
                <td className="td num">{fx(q)}</td><td className="td">{unit}</td>
                <td className="td">
                  {!m ? null : offers.length === 0 ? (
                    <span className="text-muted">{m.baseSupplier || "Main price"}</span>
                  ) : (
                    <select className="input min-w-[200px] py-1" aria-label={`Supplier for ${m.name}`} value={chosen} onChange={(e) => pick(code, e.target.value)}>
                      <option value="">{`Main price${m.baseSupplier ? ` · ${m.baseSupplier}` : ""} · ${money(m.basePrice)}${best === "" ? " (cheapest)" : ""}`}</option>
                      {offers.map((o) => <option key={o.id} value={o.id}>{`${o.supplier} · ${money(o.price)}${best === o.id ? " (cheapest)" : ""}`}</option>)}
                    </select>
                  )}
                </td>
                <td className="td num">{money(m?.price)}</td><td className="td num">{money(amt)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr className="font-extrabold"><td className="border-t-2 border-rule px-2 py-2" colSpan={5}>Total materials (rounded quantities)</td><td className="num border-t-2 border-rule px-2 py-2">{money(total)}</td></tr></tfoot>
      </table>
    </div>
  );
}

/* ---------- Manpower ---------- */
export function ManpowerTab({ data, update, summary }: Props) {
  const daily = crewDaily(data);
  const days = daily ? Math.ceil(summary.lab / daily) : 0;
  const phases = CATS.map(([c, n]) => ({ n, d: daily ? (summary.cats[c]?.lab || 0) / daily : 0, start: 0 })).filter((p) => p.d > 0);
  phases.forEach((p, i) => { p.start = i ? phases[i - 1].start + phases[i - 1].d : 0; });
  const setCrew = (i: number, k: "role" | "count" | "rate", v: string) =>
    update((d) => ({ ...d, crew: d.crew.map((c, j) => (j === i ? { ...c, [k]: k === "role" ? v : num(v) } : c)) }));
  return (
    <div className="space-y-4">
      <div className="card overflow-x-auto p-4">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-lg font-bold">Crew</h2>
          <button className="btn" onClick={() => update((d) => ({ ...d, crew: [...d.crew, { role: "New role", count: 1, rate: 650 }] }))}><Plus size={15} /> Add role</button></div>
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr><th className="th">Role</th><th className="th w-[130px] text-right">Headcount</th><th className="th w-[160px] text-right">Day rate (₱)</th><th className="th w-[150px] text-right">Per day</th><th className="th w-[48px]" /></tr></thead>
          <tbody>
            {data.crew.map((c, i) => (
              <tr key={i}>
                <td className="td"><input className="input" aria-label="Role" value={c.role} onChange={(e) => setCrew(i, "role", e.target.value)} /></td>
                <td className="td"><NumIn id={`crew-${i}-count`} label="Headcount" className="ml-auto w-[100px]" value={c.count} onChange={(v) => setCrew(i, "count", v)} /></td>
                <td className="td"><NumIn id={`crew-${i}-rate`} label="Day rate" className="ml-auto w-[130px]" value={c.rate} onChange={(v) => setCrew(i, "rate", v)} /></td>
                <td className="td num">{money(num(c.count) * num(c.rate))}</td>
                <td className="td text-right"><button className="btn btn-quiet px-2" aria-label="Remove role" onClick={() => update((d) => ({ ...d, crew: d.crew.filter((_, j) => j !== i) }))}><X size={16} /></button></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="font-extrabold"><td className="border-t-2 border-rule px-2 py-2" colSpan={3}>Crew cost per day</td><td className="num border-t-2 border-rule px-2 py-2">{money(daily)}</td><td className="border-t-2 border-rule" /></tr></tfoot>
        </table>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Labor in estimate", money(summary.lab)], ["Working days", String(days)], ["Calendar weeks (6-day week)", String(Math.ceil(days / 6))], ["Workers on site", String(data.crew.reduce((a, c) => a + num(c.count), 0))]].map(([k, v]) => (
          <div key={k} className="card border-l-4 border-l-accent p-4"><span className="block text-xs font-semibold text-muted">{k}</span><b className="text-2xl tabular-nums [font-stretch:112%]">{v}</b></div>
        ))}
      </div>
      <div className="card p-4">
        <h2 className="mb-3 text-lg font-bold">Project schedule</h2>
        {!phases.length ? <p className="text-sm text-muted">Enter measurements to see the schedule.</p> : <>
          <div className="grid gap-2">
            {phases.map((p) => {
              const left = days ? (p.start / days) * 100 : 0, width = days ? (p.d / days) * 100 : 0;
              return (
                <div key={p.n} className="grid grid-cols-[minmax(120px,190px)_1fr_56px] items-center gap-3 text-sm">
                  <span>{p.n}</span>
                  <div className="relative h-[18px] rounded bg-soft"><div className="absolute inset-y-0 rounded bg-navy" style={{ left: `${left}%`, width: `${Math.max(width, 1)}%` }} /></div>
                  <em className="text-right text-muted not-italic tabular-nums">{Math.ceil(p.d)} d</em>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted">Phases are shown one after another with the full crew. Some can overlap on site, which shortens the schedule.</p>
        </>}
      </div>
    </div>
  );
}

/* ---------- Electrical ---------- */
export function ElectricalTab({ data, update }: Props) {
  const e = elecLoad(data);
  const setLoad = (i: number, k: "name" | "va" | "qty", v: string) =>
    update((d) => ({ ...d, loads: d.loads.map((l, j) => (j === i ? { ...l, [k]: k === "name" ? v : num(v) } : l)) }));
  return (
    <div className="space-y-4">
      <div className="card overflow-x-auto p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Load schedule</h2>
          <button className="btn" onClick={() => update((d) => ({ ...d, loads: [...d.loads, { name: "Appliance", va: 1000, qty: 1 }] }))}><Plus size={15} /> Add appliance</button></div>
        <p className="mb-3 text-sm text-muted">Lights and outlets come from the Electrical items in your estimate.</p>
        <div className="mb-3 flex flex-wrap gap-5 text-sm">
          <label className="flex items-center gap-2 font-semibold text-muted">VA per light <NumIn id="lightVA" className="w-24" value={data.lightVA} onChange={(v) => update((d) => ({ ...d, lightVA: num(v) }))} /></label>
          <label className="flex items-center gap-2 font-semibold text-muted">VA per outlet <NumIn id="outletVA" className="w-24" value={data.outletVA} onChange={(v) => update((d) => ({ ...d, outletVA: num(v) }))} /></label>
        </div>
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr><th className="th">Load</th><th className="th w-[140px] text-right">VA each</th><th className="th w-[110px] text-right">Qty</th><th className="th w-[130px] text-right">Total VA</th><th className="th w-[48px]" /></tr></thead>
          <tbody>
            {e.rows.slice(0, 2).map((r) => <tr key={r[0]}><td className="td">{r[0]}</td><td className="td" /><td className="td" /><td className="td num">{fx(r[3], 0)}</td><td className="td" /></tr>)}
            {data.loads.map((l, i) => (
              <tr key={i}>
                <td className="td"><input className="input" aria-label="Appliance" value={l.name} onChange={(ev) => setLoad(i, "name", ev.target.value)} /></td>
                <td className="td"><NumIn id={`load-${i}-va`} label="VA each" className="ml-auto w-[110px]" value={l.va} onChange={(v) => setLoad(i, "va", v)} /></td>
                <td className="td"><NumIn id={`load-${i}-qty`} label="Quantity" className="ml-auto w-[90px]" value={l.qty} onChange={(v) => setLoad(i, "qty", v)} /></td>
                <td className="td num">{fx(num(l.va) * num(l.qty), 0)}</td>
                <td className="td text-right"><button className="btn btn-quiet px-2" aria-label="Remove appliance" onClick={() => update((d) => ({ ...d, loads: d.loads.filter((_, j) => j !== i) }))}><X size={16} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Total connected load", `${fx(e.va, 0)} VA`], ["Current at 230 V", `${fx(e.amps, 1)} A`], ["Design current (×1.25)", `${fx(e.need, 1)} A`], ["Suggested main breaker", `${e.breaker} AT`]].map(([k, v]) => (
          <div key={k} className="card border-l-4 border-l-accent p-4"><span className="block text-xs font-semibold text-muted">{k}</span><b className="text-2xl tabular-nums [font-stretch:112%]">{v}</b></div>
        ))}
      </div>
      <p className="text-sm text-warn">This is a quick estimate. A licensed electrical engineer must check and sign the final plan and load schedule.</p>
    </div>
  );
}

/* ---------- Quotation ---------- */
export function QuoteTab({ data, book, update, summary, meta }: Props) {
  const q = data.quote;
  const setQ = (k: keyof ProjectData["quote"], v: string | number | boolean) => update((d) => ({ ...d, quote: { ...d.quote, [k]: v } }));
  const cats = CATS.filter(([c]) => summary.cats[c]?.total > 0);
  const factor = summary.direct ? summary.sub / summary.direct : 1;
  return (
    <div className="space-y-4">
      <div className="no-print card p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-bold text-muted">Prepared by<input className="input mt-1" value={q.preparedBy} placeholder="Your name" onChange={(e) => setQ("preparedBy", e.target.value)} /></label>
          <label className="text-xs font-bold text-muted">Contingency (%)<NumIn id="q-cont" align="left" className="mt-1" value={q.contingency} onChange={(v) => setQ("contingency", num(v))} /></label>
          <label className="text-xs font-bold text-muted">Overhead and profit (%)<NumIn id="q-markup" align="left" className="mt-1" value={q.markup} onChange={(v) => setQ("markup", num(v))} /></label>
          <label className="text-xs font-bold text-muted">Valid for (days)<NumIn id="q-valid" align="left" className="mt-1" value={q.validity} onChange={(v) => setQ("validity", num(v))} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold"><input type="checkbox" checked={q.vat} onChange={(e) => setQ("vat", e.target.checked)} className="h-4 w-4 accent-navy" /> Add 12% VAT</label>
          <label className="text-xs font-bold text-muted sm:col-span-2 lg:col-span-3">Notes and terms<textarea className="input mt-1" rows={3} value={q.notes} onChange={(e) => setQ("notes", e.target.value)} /></label>
        </div>
        <div className="mt-4 flex justify-end"><button className="btn btn-primary" onClick={() => window.print()}><Printer size={16} /> Print or save as PDF</button></div>
      </div>

      <article className="mx-auto max-w-[860px] rounded-lg border border-line bg-surface p-8 shadow-sm sm:p-12 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="mb-5 flex flex-wrap justify-between gap-4 border-b-[3px] border-accent pb-4">
          <div className="flex items-center gap-4">
            <img src="/brand/mark.png" alt="" className="h-14 w-14 rounded [print-color-adjust:exact]" />
            <div><h2 className="text-2xl font-extrabold">Ramdan Builders Corporation</h2><p className="text-sm text-muted">Quotation · Building Stories. Creating Legacies.</p></div>
          </div>
          <div className="text-right text-sm text-muted"><p>Date: {longDate()}</p><p>Valid for {q.validity} days</p></div>
        </header>
        <dl className="mb-5 grid grid-cols-[90px_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="font-bold text-muted">Project</dt><dd>{meta.name || "—"}</dd>
          <dt className="font-bold text-muted">Owner</dt><dd>{meta.ownerName || "—"}</dd>
          <dt className="font-bold text-muted">Location</dt><dd>{meta.location || "—"}</dd>
        </dl>
        <table className="w-full text-sm">
          <thead><tr><th className="th w-12">No.</th><th className="th">Scope of work</th><th className="th text-right">Amount</th></tr></thead>
          <tbody>
            {cats.length ? cats.map(([c, n], i) => (
              <tr key={c}><td className="td align-top">{i + 1}</td>
                <td className="td">{n}<small className="block text-xs text-muted">{itemsOf(data).filter((it) => it.cat === c && line(it, data, book).q).map((it) => it.name).join(", ")}</small></td>
                <td className="td num align-top">{money(summary.cats[c].total * factor)}</td></tr>
            )) : <tr><td colSpan={3} className="td text-muted">No work items yet.</td></tr>}
          </tbody>
        </table>
        <div className="mt-3"><Totals summary={summary} data={data} full={false} /></div>
        {q.notes && <p className="mt-6 text-sm whitespace-pre-wrap text-ink/80">{q.notes}</p>}
        <div className="mt-14 grid grid-cols-2 gap-14 text-sm text-muted">
          <div><span className="mb-1 block min-h-[26px] border-b border-rule font-semibold text-ink">{q.preparedBy}</span>Prepared by</div>
          <div><span className="mb-1 block min-h-[26px] border-b border-rule" />Conforme (owner)</div>
        </div>
      </article>
    </div>
  );
}

/* ---------- Labor and equipment rates ---------- */
export function RatesTab({ data, book, update, summary }: Props) {
  const set = (id: string, k: "lab" | "eq", v: string) =>
    update((d) => ({ ...d, rates: { ...d.rates, [id]: { ...d.rates[id], [k]: v === "" ? undefined : num(v) } } }));
  const reset = (id: string) => update((d) => { const r = { ...d.rates }; delete r[id]; return { ...d, rates: r }; });
  const setLabor = (patch: Partial<ProjectData["labor"]>) => update((d) => ({ ...d, labor: { ...d.labor, ...patch } }));
  const setSection = (cat: string, v: string) =>
    update((d) => ({ ...d, labor: { ...d.labor, bySection: { ...d.labor.bySection, [cat]: v === "" ? undefined : num(v) } } }));
  const setItemPct = (id: string, code: string, v: string) =>
    update((d) => {
      const byItem = { ...(d.labor.byItem ?? {}) };
      const row = { ...(byItem[id] ?? {}), [code]: v === "" ? undefined : num(v) };
      byItem[id] = row;
      return { ...d, labor: { ...d.labor, byItem } };
    });
  const clearItemPct = () => update((d) => ({ ...d, labor: { ...d.labor, byItem: {} } }));
  const pct = data.labor.mode === "percent";

  // Every work item that has materials, with each material's quantity, cost and labor in that work.
  const works = itemsOf(data)
    .map((it) => {
      const q = qtyOf(it, data);
      const mats = Object.entries(it.m).map(([code, f]) => {
        const cost = q * f * priceOf(code, book), p = materialLaborPct(code, data, it);
        return { code, qty: q * f, cost, p, lab: (cost * p) / 100 };
      });
      return { it, q, mats, cost: mats.reduce((t, m) => t + m.cost, 0), lab: mats.reduce((t, m) => t + m.lab, 0) };
    })
    .filter((w) => w.q > 0 && w.cost > 0)
    .sort((a, b) => CATS.findIndex(([c]) => c === a.it.cat) - CATS.findIndex(([c]) => c === b.it.cat));
  const anyOwn = Object.values(data.labor.byItem ?? {}).some((r) => Object.values(r).some((v) => v !== undefined));

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <h2 className="mb-1 text-lg font-bold">How to price labor</h2>
        <p className="mb-3 text-sm text-muted">Applies to this estimate only: every tab, the BOQ, the quotation and Excel follow it.</p>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Labor pricing">
          {([["rates", "Per-unit rates", "A fixed peso amount per m³, m², kg or piece, set in the table below."],
             ["percent", "Percentage of materials", "Labor = each material's cost × its labor %, set below for this estimate."]] as const).map(([mode, label, hint]) => (
            <label key={mode} className={`flex cursor-pointer gap-2.5 rounded-md border p-3 ${data.labor.mode === mode ? "border-accent bg-navy-soft" : "border-line"}`}>
              <input type="radio" name="labor-mode" className="mt-1 accent-[var(--color-accent)]" checked={data.labor.mode === mode} onChange={() => setLabor({ mode })} />
              <span><b className="block">{label}</b><span className="text-sm text-muted">{hint}</span></span>
            </label>
          ))}
        </div>

        {pct && (
          <div className="mt-4">
            <div className="mb-3 flex flex-wrap items-end gap-3">
              <label className="text-xs font-bold text-muted">Default labor % (all sections)
                <NumIn id="labor-pct" align="left" className="mt-1 w-32" value={data.labor.pct} onChange={(v) => setLabor({ pct: num(v) })} />
              </label>
              <p className="max-w-[60ch] pb-2 text-sm text-muted">
                Used for any material left blank below, unless its section has its own %.
              </p>
            </div>

            <div className="mb-1 flex items-baseline justify-between gap-3">
              <h3 className="text-base font-bold">Labor % per work and material</h3>
              {anyOwn && <button type="button" className="btn btn-quiet px-2 py-1 text-xs" onClick={clearItemPct}><RotateCcw size={13} /> Clear all</button>}
            </div>
            <p className="mb-2 text-sm text-muted">
              Each work (footing, slab, CHB wall…) has its own materials. Type a % on a material, or on the work&apos;s <b>All materials</b> box to set every material in it at once.
            </p>
            {works.length === 0 ? (
              <p className="mb-5 rounded-md border border-dashed border-line p-3 text-sm text-muted">No materials yet. Enter quantities on the Estimate tab first.</p>
            ) : (
              <div className="mb-6 overflow-x-auto">
                <table className="w-full min-w-[680px] text-sm">
                  <thead><tr><th className="th">Work / material</th><th className="th w-[130px] text-right">Quantity</th><th className="th w-[140px] text-right">Material cost</th>
                    <th className="th w-[130px] text-right">Labor %</th><th className="th w-[140px] text-right">Labor</th></tr></thead>
                  {works.map(({ it, q, mats, cost, lab }) => {
                    const own = data.labor.byItem?.[it.id] ?? {}, all = own["*"];
                    return (
                      <tbody key={it.id} className="border-t-2 border-line">
                        <tr className="bg-soft/70">
                          <td className="td font-bold">{it.name}<span className="ml-2 text-xs font-normal text-muted">{CATNAME[it.cat]}</span></td>
                          <td className="td num font-semibold">{fx(q)} <span className="font-normal text-muted">{it.unit}</span></td>
                          <td className="td num font-semibold">{money(cost)}</td>
                          <td className="td">
                            <span className="mb-0.5 block text-right text-[11px] text-muted">All materials</span>
                            <NumIn id={`labor-${it.id}-all`} label={`Labor % for all materials in ${it.name}`} className={`ml-auto w-[100px] ${all !== undefined ? "bg-changed" : ""}`}
                              placeholder={String(laborPct(data, it.cat))} value={all ?? ""} onChange={(v) => setItemPct(it.id, "*", v)} />
                          </td>
                          <td className="td num font-bold">{money(lab)}</td>
                        </tr>
                        {mats.map((m) => {
                          const mat = book[m.code], mine = own[m.code];
                          return (
                            <tr key={m.code} className={mine !== undefined ? "bg-changed" : ""}>
                              <td className="td pl-6">{mat?.name ?? m.code}</td>
                              <td className="td num">{fx(m.qty)} <span className="text-muted">{mat?.unit ?? ""}</span></td>
                              <td className="td num text-muted">{money(m.cost)}</td>
                              <td className="td"><NumIn id={`labor-${it.id}-${m.code}`} label={`Labor % for ${mat?.name ?? m.code} in ${it.name}`} className="ml-auto w-[100px]"
                                placeholder={fx(m.p, 2)} value={mine ?? ""} onChange={(v) => setItemPct(it.id, m.code, v)} /></td>
                              <td className="td num">{money(m.lab)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    );
                  })}
                  <tfoot><tr className="font-extrabold"><td className="border-t-2 border-rule px-2 py-2" colSpan={2}>Total</td>
                    <td className="num border-t-2 border-rule px-2 py-2">{money(works.reduce((t, w) => t + w.cost, 0))}</td><td className="border-t-2 border-rule" />
                    <td className="num border-t-2 border-rule px-2 py-2">{money(works.reduce((t, w) => t + w.lab, 0))}</td></tr></tfoot>
                </table>
                <p className="mt-1 text-xs text-muted">Grey numbers are the % used now (from the work&apos;s All materials box, its section, or the default). Type to change.</p>
              </div>
            )}

            <h3 className="mb-1 text-base font-bold">By section</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr><th className="th">Section</th><th className="th w-[150px] text-right">Section % (optional)</th><th className="th w-[150px] text-right">Materials</th><th className="th w-[150px] text-right">Labor</th></tr></thead>
                <tbody>
                  {CATS.map(([c, n]) => {
                    const t = summary.cats[c];
                    return (
                      <tr key={c}>
                        <td className="td">{n}<span className="ml-2 text-xs text-muted">{laborPct(data, c)}%</span></td>
                        <td className="td"><NumIn id={`labor-pct-${c}`} label={`Labor % for ${n}`} className="ml-auto w-[110px]" placeholder={String(data.labor.pct)}
                          value={data.labor.bySection[c] ?? ""} onChange={(v) => setSection(c, v)} /></td>
                        <td className="td num text-muted">{money(t?.mat)}</td>
                        <td className="td num font-semibold">{money(t?.lab)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr className="font-extrabold"><td className="border-t-2 border-rule px-2 py-2" colSpan={2}>Total</td>
                  <td className="num border-t-2 border-rule px-2 py-2">{money(summary.mat)}</td><td className="num border-t-2 border-rule px-2 py-2">{money(summary.lab)}</td></tr></tfoot>
              </table>
            </div>
            <p className="mt-2 text-xs text-muted">Labor-only work with no materials (clearing, excavation, backfill, mobilization, cleanup, rentals) keeps its per-unit rate below.</p>
          </div>
        )}
      </div>

      <div className="card overflow-x-auto p-4">
        <h2 className="mb-1 text-lg font-bold">{pct ? "Per-unit rates (labor-only work and equipment)" : "Per-unit rates"}</h2>
        <p className="mb-3 text-sm text-muted">
          Labor and equipment per unit of work, for this estimate only. Material prices are set in the{" "}
          <Link href="/materials" className="font-semibold text-accent underline">Material database</Link>.
          Items you added yourself keep their own rates in their window (✏️ on the Estimate tab).
        </p>
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr><th className="th">Item</th><th className="th w-[90px]">Unit</th>
            <th className="th w-[160px] text-right">Labor rate (₱)</th>
            {pct && <th className="th w-[150px] text-right">Labor used (₱)</th>}
            <th className="th w-[160px] text-right">Equipment (₱)</th><th className="th w-[48px]" /></tr></thead>
          <tbody>
            {ITEMS.map((it) => {
              const changed = data.rates[it.id] && (labRate(it, data) !== ITEM[it.id].lab || eqRate(it, data) !== ITEM[it.id].eq);
              const used = labRate(it, data, book), fromPct = pct && unitMat(it, book) > 0;
              return (
                <tr key={it.id} className={changed ? "bg-changed" : ""}>
                  <td className="td">{it.name}</td><td className="td">{it.unit}</td>
                  <td className="td"><NumIn id={`rate-${it.id}-lab`} label={`Labor for ${it.name}`} className={`ml-auto w-[130px] ${fromPct ? "opacity-50" : ""}`} value={labRate(it, data)} onChange={(v) => set(it.id, "lab", v)} /></td>
                  {pct && <td className="td num" title={fromPct ? "Sum of each material's cost × its labor %" : "No materials: uses the rate"}>
                    {money(used)}<span className="block text-[11px] text-muted">{fromPct ? `${fx((used / unitMat(it, book)) * 100, 1)}% of ${money(unitMat(it, book))}` : "rate kept"}</span></td>}
                  <td className="td"><NumIn id={`rate-${it.id}-eq`} label={`Equipment for ${it.name}`} className="ml-auto w-[130px]" value={eqRate(it, data)} onChange={(v) => set(it.id, "eq", v)} /></td>
                  <td className="td text-right">{changed && <button className="btn btn-quiet px-2" title="Back to default" aria-label={`Reset ${it.name}`} onClick={() => reset(it.id)}><RotateCcw size={15} /></button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
