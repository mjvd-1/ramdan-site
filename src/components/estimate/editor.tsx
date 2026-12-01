"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, FileSpreadsheet, Redo2, Search, Undo2 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { errorText, money } from "@/lib/format";
import { CATNAME, REQUIRED_CODES, itemsOf, applyPicks, normalize, summarize, type PriceBook, type ProjectData } from "@/lib/boq";
import { STATUSES } from "@/lib/projects";
import { exportEstimateXlsx } from "@/lib/excel";
import { Loading, Page, useConfirm } from "@/components/ui";
import { BoqTab, ElectricalTab, EstimateTab, ManpowerTab, MaterialsTab, QuoteTab, RatesTab } from "./tabs";

type Meta = { name: string; owner_id: string | null; location: string; status: string };
type Owner = { id: string; name: string };

const TABS = [
  ["estimate", "Estimate"], ["boq", "BOQ"], ["materials", "Materials"], ["manpower", "Manpower & schedule"],
  ["electrical", "Electrical load"], ["quote", "Quotation"], ["rates", "Labor rates"],
] as const;
export type TabId = (typeof TABS)[number][0];

export type Update = (fn: (d: ProjectData) => ProjectData) => void;

export default function Editor({ id }: { id: string }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [data, setData] = useState<ProjectData | null>(null);
  const [book, setBook] = useState<PriceBook>({});
  const [owners, setOwners] = useState<Owner[]>([]);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState<TabId>("estimate");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [query, setQuery] = useState("");
  const [focusItem, setFocusItem] = useState<string | null>(null);
  const [confirmUI, confirm] = useConfirm();
  const clearFocus = useCallback(() => setFocusItem(null), []);

  const undo = useRef<ProjectData[]>([]);
  const redo = useRef<ProjectData[]>([]);
  const lastPush = useRef(0);
  const [hist, setHist] = useState({ undo: 0, redo: 0 });
  const syncHist = () => setHist({ undo: undo.current.length, redo: redo.current.length });
  const dirty = useRef(false);
  const dataRef = useRef<ProjectData | null>(null);

  // Load project, owners and the price book
  useEffect(() => {
    (async () => {
      const sb = supabase();
      const [p, o, m] = await Promise.all([
        sb.from("projects").select("name,owner_id,location,status,data").eq("id", id).maybeSingle(),
        sb.from("owners").select("id,name").order("name"),
        loadMaterials(sb),
      ]);
      if (p.error || !p.data) { setMissing(true); if (p.error) toast.error(errorText(p.error)); return; }
      setOwners((o.data ?? []) as Owner[]);
      setBook(m);
      setMeta({ name: p.data.name, owner_id: p.data.owner_id, location: p.data.location ?? "", status: p.data.status });
      const loaded = normalize(p.data.data);
      dataRef.current = loaded;
      setData(loaded);
    })();
  }, [id]);

  // The price book this estimate uses: each material at its picked supplier's price.
  const used = useMemo(() => (data ? applyPicks(book, data) : book), [data, book]);
  const summary = useMemo(() => (data ? summarize(data, used) : null), [data, used]);

  // Autosave 800 ms after the last change
  useEffect(() => {
    if (!dirty.current || !meta || !data || !summary) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      const { error } = await supabase().from("projects").update({
        name: meta.name.trim() || "Untitled project", owner_id: meta.owner_id, location: meta.location || null,
        status: meta.status, data, total: Math.round(summary.total * 100) / 100,
      }).eq("id", id);
      if (error) { setSaveState("error"); toast.error(errorText(error)); return; }
      dirty.current = false;
      setSaveState("saved");
    }, 800);
    return () => clearTimeout(t);
  }, [meta, data, summary, id]);

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);


  const update: Update = useCallback((fn) => {
    const prev = dataRef.current;
    if (!prev) return;
    const now = Date.now();
    if (now - lastPush.current > 800) { undo.current.push(prev); if (undo.current.length > 100) undo.current.shift(); }
    lastPush.current = now;
    redo.current = [];
    dirty.current = true;
    const next = fn(prev);
    dataRef.current = next;
    setData(next);
    syncHist();
  }, []);

  const setMetaField = (k: keyof Meta, v: string | null) => { dirty.current = true; setMeta((m) => (m ? { ...m, [k]: v } : m)); };

  const travel = useCallback((from: React.RefObject<ProjectData[]>, to: React.RefObject<ProjectData[]>) => {
    const cur = dataRef.current;
    const next = from.current.pop();
    if (!cur || !next) return;
    to.current.push(cur);
    dirty.current = true;
    lastPush.current = 0;
    dataRef.current = next;
    setData(next);
    syncHist();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); travel(undo, redo); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); travel(redo, undo); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [travel]);

  const results = useMemo(() => {
    const t = query.trim().toLowerCase();
    if (t.length < 2) return [];
    return (data ? itemsOf(data) : []).filter((i) => `${i.name} ${i.alias} ${CATNAME[i.cat]}`.toLowerCase().includes(t)).slice(0, 10);
  }, [query, data]);

  if (missing) return <Page><p className="py-10 text-center">This estimate was not found. <Link className="font-semibold text-accent underline" href="/estimates">Back to estimates</Link></p></Page>;
  if (!meta || !data || !summary) return <Page><Loading label="Opening estimate…" /></Page>;

  const missingCodes = REQUIRED_CODES.filter((c) => !book[c]);
  const ownerName = owners.find((o) => o.id === meta.owner_id)?.name ?? "";

  async function exportXlsx() {
    try { await exportEstimateXlsx({ name: meta!.name, owner: ownerName, location: meta!.location }, data!, used); toast.success("Excel file downloaded"); }
    catch (e) { toast.error("Could not make the Excel file: " + errorText(e)); }
  }

  const props = { data, book: used, update, summary, meta: { ...meta, ownerName }, confirm, setTab };

  return (
    <div>
      {confirmUI}
      <header className="no-print sticky top-[44px] z-20 border-b border-line bg-surface lg:top-0">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3 px-4 pt-3 pb-3 sm:px-6">
          <Link href="/estimates" className="btn btn-quiet self-center px-1" aria-label="Back to estimates"><ArrowLeft size={18} /></Link>
          <div className="min-w-[180px] flex-[1.2_1_180px]">
            <label htmlFor="p-name" className="label">Project</label>
            <input id="p-name" className="input text-base font-bold" value={meta.name} placeholder="Name this project" onChange={(e) => setMetaField("name", e.target.value)} />
          </div>
          <div className="min-w-[150px] flex-[1_1_150px]">
            <label htmlFor="p-owner" className="label">Owner</label>
            <select id="p-owner" className="input" value={meta.owner_id ?? ""} onChange={(e) => setMetaField("owner_id", e.target.value || null)}>
              <option value="">No owner</option>
              {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
          <div className="min-w-[150px] flex-[1_1_150px]">
            <label htmlFor="p-loc" className="label">Location</label>
            <input id="p-loc" className="input" value={meta.location} placeholder="City or address" onChange={(e) => setMetaField("location", e.target.value)} />
          </div>
          <div className="w-[130px]">
            <label htmlFor="p-status" className="label">Status</label>
            <select id="p-status" className="input" value={meta.status} onChange={(e) => setMetaField("status", e.target.value)}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="relative min-w-[180px] flex-[1_1_180px]">
            <label htmlFor="p-search" className="label">Find an item</label>
            <Search size={15} className="absolute bottom-2.5 left-2.5 text-muted" />
            <input id="p-search" type="search" className="input pl-8" placeholder="e.g. palitada, hagdan" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
            {results.length > 0 && (
              <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-80 overflow-auto rounded-md border border-line bg-surface shadow-xl">
                {results.map((i) => (
                  <button key={i.id} className="block w-full border-b border-soft px-3 py-2 text-left hover:bg-soft"
                    onClick={() => { setTab("estimate"); setFocusItem(i.id); setQuery(""); }}>
                    <b className="text-sm">{i.name}</b><span className="block text-xs text-muted">{CATNAME[i.cat]} · {i.alias}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-1.5">
            <button className="btn px-2.5" onClick={() => travel(undo, redo)} disabled={!hist.undo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={16} /></button>
            <button className="btn px-2.5" onClick={() => travel(redo, undo)} disabled={!hist.redo} title="Redo (Ctrl+Y)" aria-label="Redo"><Redo2 size={16} /></button>
            <button className="btn btn-excel" onClick={exportXlsx}><FileSpreadsheet size={16} /> Export to Excel</button>
          </div>
          <div className="ml-auto text-right">
            <span className="label mb-0">Estimated total</span>
            <strong className="block text-[22px] whitespace-nowrap text-accent tabular-nums [font-stretch:112%]">{money(summary.total)}</strong>
            <span className={`text-xs ${saveState === "error" ? "text-warn" : "text-muted"}`}>
              {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved. Check your connection." : "All changes saved"}
            </span>
          </div>
        </div>
        <nav className="flex gap-0.5 overflow-x-auto px-4 sm:px-6" aria-label="Estimate sections">
          {TABS.map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              className={`border-b-[3px] px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap ${tab === t ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <Page>
        {missingCodes.length > 0 && (
          <p className="no-print mb-4 rounded-md border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn">
            {missingCodes.length} material{missingCodes.length > 1 ? "s" : ""} used by the estimator {missingCodes.length > 1 ? "are" : "is"} missing from the{" "}
            <Link href="/materials" className="font-semibold underline">Material database</Link>, so {missingCodes.length > 1 ? "they count" : "it counts"} as ₱0: {missingCodes.join(", ")}.
            Add them with exactly these codes.
          </p>
        )}
        {tab === "estimate" && <EstimateTab {...props} focusItem={focusItem} clearFocus={clearFocus} />}
        {tab === "boq" && <BoqTab {...props} />}
        {tab === "materials" && <MaterialsTab {...props} />}
        {tab === "manpower" && <ManpowerTab {...props} />}
        {tab === "electrical" && <ElectricalTab {...props} />}
        {tab === "quote" && <QuoteTab {...props} />}
        {tab === "rates" && <RatesTab {...props} />}
      </Page>
    </div>
  );
}

type MatRow = {
  id: string; code: string; name: string; unit: string; price: number | string; category: string | null; labor_pct?: number | string | null;
  main?: { name: string } | null;
  material_prices?: { id: string; price: number | string; supplier_id: string; suppliers: { name: string } | null }[];
};

/** Materials with their main supplier and other suppliers' prices (falls back to plain rows before the supplier-prices update). */
async function loadMaterials(sb: ReturnType<typeof supabase>): Promise<PriceBook> {
  // Newest columns first; fall back step by step if a database update has not been run yet.
  let res = await sb.from("materials")
    .select("id,code,name,unit,price,category,labor_pct, main:suppliers!materials_supplier_id_fkey(name), material_prices(id,price,supplier_id,suppliers(name))");
  if (res.error) res = await sb.from("materials")
    .select("id,code,name,unit,price,category, main:suppliers!materials_supplier_id_fkey(name), material_prices(id,price,supplier_id,suppliers(name))");
  if (res.error) res = await sb.from("materials").select("id,code,name,unit,price,category");
  if (res.error) { toast.error(errorText(res.error)); return {}; }
  const rows = (res.data ?? []) as unknown as MatRow[];
  return Object.fromEntries(rows.map((x) => [x.code, {
    id: x.id, code: x.code, name: x.name, unit: x.unit, category: x.category,
    price: Number(x.price), basePrice: Number(x.price), baseSupplier: x.main?.name ?? "",
    laborPct: x.labor_pct === null || x.labor_pct === undefined || x.labor_pct === "" ? null : Number(x.labor_pct),
    offers: (x.material_prices ?? [])
      .map((o) => ({ id: o.id, supplier_id: o.supplier_id, supplier: o.suppliers?.name ?? "Supplier", price: Number(o.price) }))
      .sort((a, b) => a.price - b.price),
  }]));
}
