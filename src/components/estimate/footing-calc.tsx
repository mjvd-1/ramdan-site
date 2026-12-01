"use client";

import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  BAR_SIZES, FOOTING_RATES, MIXES, barCode, footingCuts, footingItems, line, num, newFooting,
  type Footing, type FootingScope, type MixClass, type PriceBook, type ProjectData,
} from "@/lib/boq";
import { fx, money } from "@/lib/format";
import { Modal } from "@/components/ui";

type Props = {
  footing?: Footing; data: ProjectData; book: PriceBook;
  onSave: (f: Footing) => void; onDelete?: (id: string) => void; onClose: () => void;
};

const PART_TITLE: Record<string, string> = {
  conc: "Concrete", rebar: "Rebar", forms: "Formworks", excav: "Excavation", bed: "Gravel bedding", back: "Backfill",
};

/** Footing calculator: inputs on the left, drawing and live breakdown on the right. */
export default function FootingCalc({ footing, data, book, onSave, onDelete, onClose }: Props) {
  const [f, setF] = useState<Footing>(() => footing ?? newFooting((data.footings?.length ?? 0) + 1));
  const [view, setView] = useState<"top" | "side">("top");
  const set = (patch: Partial<Footing>) => setF((cur) => ({ ...cur, ...patch }));
  const setScope = (patch: Partial<FootingScope>) => setF((cur) => ({ ...cur, scope: { ...cur.scope, ...patch } }));

  const { parts, cuts, total } = useMemo(() => {
    const d = { ...data, footings: [f] };
    const items = footingItems(d);
    const parts = items.map((it) => {
      const l = line(it, d, book);
      const key = it.id.slice(f.id.length + 1);
      const mats = Object.entries(it.m).map(([code, k]) => ({ code, name: book[code]?.name ?? code, unit: book[code]?.unit ?? "", qty: k * l.q }));
      return { key, title: PART_TITLE[key] ?? it.name, unit: it.unit, l, mats };
    });
    return { parts, cuts: footingCuts(f), total: parts.reduce((t, p) => t + p.l.total, 0) };
  }, [f, data, book]);

  const bars = BAR_SIZES.filter((b) => b <= 16 || book[barCode(b)]);
  const isWall = f.kind === "wall";
  const ok = f.mark.trim() && f.pcs > 0 && f.L > 0 && f.W > 0 && f.T > 0;

  return (
    <Modal open onClose={onClose} title={footing ? `Footing ${footing.mark}` : "New footing"} wide="xl">
      <p className="-mt-2 mb-4 text-sm text-muted">
        Enter the footing size and steel. The breakdown on the right updates as you type; press <b>Save to estimate</b> to add it to the BOQ.
      </p>
      <div className="mb-5 inline-flex rounded-md border border-line p-0.5" role="radiogroup" aria-label="Footing type">
        {(["isolated", "wall"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={f.kind === k} onClick={() => set({ kind: k })}
            className={`rounded px-3.5 py-1.5 text-sm font-semibold ${f.kind === k ? "bg-navy text-white" : "text-muted hover:text-ink"}`}>
            {k === "isolated" ? "Isolated footing" : "Wall footing"}
          </button>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
        {/* ---------- inputs ---------- */}
        <div className="space-y-6">
          <Group title="Footing">
            <Text id="fc-mark" label="Mark" value={f.mark} onChange={(v) => set({ mark: v })} placeholder="F-1" />
            <Num id="fc-pcs" label="Number of pieces" unit="pcs" value={f.pcs} onChange={(v) => set({ pcs: Math.max(0, Math.round(v)) })} />
          </Group>

          <Group title="Size">
            <Num id="fc-L" label={isWall ? "Run length" : "Length"} unit="m" value={f.L} onChange={(v) => set({ L: v })} />
            <Num id="fc-W" label="Width" unit="m" value={f.W} onChange={(v) => set({ W: v })} />
            <Num id="fc-T" label="Thickness" unit="m" value={f.T} onChange={(v) => set({ T: v })} />
          </Group>

          <Group title="Concrete">
            <div className="sm:col-span-2">
              <label htmlFor="fc-mix" className="label">Mix</label>
              <select id="fc-mix" className="input" value={f.mix} onChange={(e) => set({ mix: e.target.value as MixClass })}>
                {(Object.keys(MIXES) as MixClass[]).map((m) => <option key={m} value={m}>{MIXES[m].label}</option>)}
              </select>
            </div>
          </Group>

          <Group title="Reinforcement">
            <Num id="fc-cover" label="Concrete cover" unit="mm" value={f.cover} onChange={(v) => set({ cover: v })} />
            <div />
            <Bar id="fc-barL" label={isWall ? "Main bars (along the run)" : "Bars along the length"} sizes={bars} value={f.barL} onChange={(v) => set({ barL: v })} />
            <Num id="fc-spL" label="Spacing" unit="mm" value={f.spL} onChange={(v) => set({ spL: v })} />
            <Bar id="fc-barW" label={isWall ? "Cross bars" : "Bars along the width"} sizes={bars} value={f.barW} onChange={(v) => set({ barW: v })} />
            <Num id="fc-spW" label="Spacing" unit="mm" value={f.spW} onChange={(v) => set({ spW: v })} />
          </Group>

          <section>
            <h3 className="mb-1 text-base font-bold">Scope of work</h3>
            <p className="mb-3 text-sm text-muted">Tick the work to include in the price.</p>
            <div className="divide-y divide-soft rounded-lg border border-line">
              <Scope label="Concrete" hint="Cement, sand and gravel for the pour." checked={f.scope.concrete} onChange={(v) => setScope({ concrete: v })}
                sub={{ label: "With concrete mixer", checked: f.scope.concreteEq, onChange: (v) => setScope({ concreteEq: v }) }} />
              <Scope label="Rebar" hint="Steel bars and tie wire, cut, bent and tied." checked={f.scope.rebar} onChange={(v) => setScope({ rebar: v })}
                sub={{ label: "With bar cutter", checked: f.scope.rebarEq, onChange: (v) => setScope({ rebarEq: v }) }} />
              <Scope label="Formworks" hint="Plywood and lumber around the sides." checked={f.scope.forms} onChange={(v) => setScope({ forms: v })}
                sub={{ label: "With circular saw", checked: f.scope.formsEq, onChange: (v) => setScope({ formsEq: v }) }} />
              <Scope label="Excavation (hukay)" hint={`Digging with ${FOOTING_RATES.workSpace * 100} cm working space on each side.`} checked={f.scope.excav} onChange={(v) => setScope({ excav: v })}>
                <div className="mt-2 max-w-[220px]"><Num id="fc-depth" label="Depth to bottom of footing" unit="m" value={f.depth} onChange={(v) => set({ depth: v })} /></div>
              </Scope>
              <Scope label="Gravel bedding" hint="A layer of gravel under the footing." checked={f.scope.bedding} onChange={(v) => setScope({ bedding: v })}>
                <div className="mt-2 max-w-[220px]"><Num id="fc-bed" label="Bedding thickness" unit="m" value={f.bedT} onChange={(v) => set({ bedT: v })} /></div>
              </Scope>
              <Scope label="Backfill (tambak)" hint="Putting the dug soil back after the pour." checked={f.scope.backfill} onChange={(v) => setScope({ backfill: v })} />
            </div>
          </section>
        </div>

        {/* ---------- drawing and breakdown ---------- */}
        <div className="space-y-5 lg:sticky lg:top-0 lg:self-start">
          <div>
            <div className="mb-2 inline-flex rounded-md border border-line p-0.5" role="radiogroup" aria-label="Drawing view">
              {(["top", "side"] as const).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}
                  className={`rounded px-3 py-1 text-sm font-semibold ${view === v ? "bg-navy text-white" : "text-muted hover:text-ink"}`}>
                  {v === "top" ? "Top view" : "Side view"}
                </button>
              ))}
            </div>
            <div className="rounded-lg border border-line bg-surface p-2">
              <Drawing f={f} view={view} />
            </div>
          </div>

          {parts.length === 0 ? (
            <p className="rounded-md border border-dashed border-line p-4 text-sm text-muted">Tick at least one item in the scope of work.</p>
          ) : parts.map((p) => (
            <div key={p.key} className="border-b border-soft pb-4">
              <div className="mb-1 flex items-baseline justify-between">
                <h4 className="font-bold">{p.title}</h4>
                <b className="tabular-nums">{fx(p.l.q)} {p.unit}</b>
              </div>
              {p.mats.length > 0 ? (
                <ul className="mb-1.5 text-sm">
                  {p.mats.map((m) => (
                    <li key={m.code} className="flex justify-between gap-3">
                      <span className={book[m.code] ? "" : "text-warn"}>{book[m.code] ? m.name : `${m.code} (not in the Material database)`}</span>
                      <span className="tabular-nums">{fx(m.qty)} {m.unit}</span>
                    </li>
                  ))}
                </ul>
              ) : p.key === "back" ? <p className="mb-1.5 text-sm text-muted">Reuses the excavated soil, labor and compaction only.</p>
                : <p className="mb-1.5 text-sm text-muted">Labor and equipment only.</p>}
              <p className="flex flex-wrap gap-x-5 text-sm text-muted">
                <span>Material <b className="text-ink tabular-nums">{money(p.l.mat)}</b></span>
                <span>Labor <b className="text-ink tabular-nums">{money(p.l.lab)}</b></span>
                <span>Equipment <b className="text-ink tabular-nums">{money(p.l.eq)}</b></span>
              </p>
            </div>
          ))}

          {f.scope.rebar && cuts.some((c) => c.count > 0) && (
            <div className="border-b border-soft pb-4">
              <h4 className="mb-1 font-bold">Bar cutting list</h4>
              <ul className="space-y-0.5 text-sm">
                {cuts.map((c) => (
                  <li key={c.label} className="flex justify-between gap-3">
                    <span>{c.label}: {c.count} pcs × {c.bar} mm, cut at {fx(c.cut)} m</span>
                    <span className="text-right whitespace-nowrap tabular-nums">
                      {c.perStock ? `${c.perStock} per bar · buy ${c.buy} × 6 m` : `spliced · buy ${c.buy} × 6 m`}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted">Cut lengths include a 90° hook of 12 bar diameters at each end. Bars longer than 6 m are spliced with a 40-diameter lap.</p>
            </div>
          )}

          <div className="flex items-baseline justify-between">
            <span className="font-bold">This footing{f.pcs > 1 ? ` (${f.pcs} pcs)` : ""}</span>
            <strong className="text-2xl text-accent tabular-nums [font-stretch:112%]">{money(total)}</strong>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div>
          {footing && onDelete && (
            <button type="button" className="btn btn-danger" onClick={() => onDelete(footing.id)}><Trash2 size={15} /> Delete footing</button>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={() => onSave({ ...f, mark: f.mark.trim() })}>
            Save to estimate
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- small form pieces ---------- */

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-base font-bold">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Num({ id, label, unit, value, onChange }: { id: string; label: string; unit: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const shown = num(text) === value ? text : String(value);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="number" min={0} step="any" inputMode="decimal" className="input tabular-nums" value={shown}
          onChange={(e) => { setText(e.target.value); onChange(num(e.target.value)); }} />
        <span className="w-8 text-sm text-muted">{unit}</span>
      </div>
    </div>
  );
}

function Text({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Bar({ id, label, sizes, value, onChange }: { id: string; label: string; sizes: number[]; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {sizes.map((b) => <option key={b} value={b}>{b} mm</option>)}
      </select>
    </div>
  );
}

function Scope({ label, hint, checked, onChange, sub, children }: {
  label: string; hint: string; checked: boolean; onChange: (v: boolean) => void;
  sub?: { label: string; checked: boolean; onChange: (v: boolean) => void }; children?: React.ReactNode;
}) {
  return (
    <div className="p-3">
      <label className="flex cursor-pointer gap-2.5">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span><b className="block">{label}</b><span className="text-sm text-muted">{hint}</span></span>
      </label>
      {checked && sub && (
        <label className="mt-2 ml-6.5 flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={sub.checked} onChange={(e) => sub.onChange(e.target.checked)} />
          {sub.label}
        </label>
      )}
      {checked && children && <div className="ml-6.5">{children}</div>}
    </div>
  );
}

/* ---------- drawing ---------- */

function Drawing({ f, view }: { f: Footing; view: "top" | "side" }) {
  const W = 420, H = 260, pad = 46, padX = 74; // extra side room for the vertical size label
  const ink = "var(--color-ink)", bar = "var(--color-accent)", dim = "var(--color-muted)", fill = "var(--color-soft)";
  const cover = f.cover / 1000;
  const lines = (span: number, sp: number) => {
    const n = span - 2 * cover > 0 ? Math.floor((span - 2 * cover) / (Math.max(sp, 1) / 1000) + 1e-9) + 1 : 0;
    return Math.min(n, 40);
  };
  const label = (v: number) => `${v.toFixed(2)} m`;

  if (view === "side") {
    // section through the length: L wide, T high
    const scale = Math.min((W - 2 * padX) / Math.max(f.L, 0.01), (H - 2 * pad) / Math.max(f.T, 0.01));
    const w = f.L * scale, h = f.T * scale, x = (W - w) / 2, y = (H - h) / 2;
    const c = cover * scale;
    const hook = Math.min(12 * (f.barL / 1000) * scale, h - 2 * c); // 90° hook, 12 bar diameters
    const dots = lines(f.L, f.spW);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Side view: ${label(f.L)} long, ${label(f.T)} thick`}>
        <rect x={x} y={y} width={w} height={h} fill={fill} stroke={ink} strokeWidth={2} />
        <line x1={x + c} y1={y + h - c} x2={x + w - c} y2={y + h - c} stroke={bar} strokeWidth={2.5} />
        <line x1={x + c} y1={y + h - c} x2={x + c} y2={y + h - c - hook} stroke={bar} strokeWidth={2.5} />
        <line x1={x + w - c} y1={y + h - c} x2={x + w - c} y2={y + h - c - hook} stroke={bar} strokeWidth={2.5} />
        {Array.from({ length: dots }, (_, i) => (
          <circle key={i} cx={x + c + (dots > 1 ? (i * (w - 2 * c)) / (dots - 1) : (w - 2 * c) / 2)} cy={y + h - c - 4} r={2.6} fill={bar} />
        ))}
        <Dim x1={x} y1={y - 16} x2={x + w} y2={y - 16} text={label(f.L)} color={dim} />
        <Dim x1={x + w + 16} y1={y} x2={x + w + 16} y2={y + h} text={label(f.T)} color={dim} vertical />
        <text x={W / 2} y={H - 10} textAnchor="middle" fontSize={12} fill={dim}>Cover {f.cover} mm · hooks at both ends</text>
      </svg>
    );
  }

  // top view; a long wall footing is drawn as a strip
  const shownL = f.kind === "wall" ? Math.min(f.L, f.W * 4) : f.L;
  const scale = Math.min((W - 2 * padX) / Math.max(shownL, 0.01), (H - 2 * pad) / Math.max(f.W, 0.01));
  const w = shownL * scale, h = f.W * scale, x = (W - w) / 2, y = (H - h) / 2, c = cover * scale;
  const nAlongL = lines(f.W, f.spL), nAlongW = lines(shownL, f.spW);
  const pos = (n: number, a: number, b: number, i: number) => (n > 1 ? a + (i * (b - a)) / (n - 1) : (a + b) / 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Top view: ${label(f.L)} by ${label(f.W)}`}>
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke={ink} strokeWidth={2} />
      {Array.from({ length: nAlongL }, (_, i) => {
        const yy = pos(nAlongL, y + c, y + h - c, i);
        return <line key={`l${i}`} x1={x + c} y1={yy} x2={x + w - c} y2={yy} stroke={bar} strokeWidth={1.5} />;
      })}
      {Array.from({ length: nAlongW }, (_, i) => {
        const xx = pos(nAlongW, x + c, x + w - c, i);
        return <line key={`w${i}`} x1={xx} y1={y + c} x2={xx} y2={y + h - c} stroke={bar} strokeWidth={1.5} />;
      })}
      <Dim x1={x} y1={y - 16} x2={x + w} y2={y - 16} text={f.kind === "wall" && shownL < f.L ? `${label(f.L)} run (part shown)` : label(f.L)} color={dim} />
      <Dim x1={x + w + 16} y1={y} x2={x + w + 16} y2={y + h} text={label(f.W)} color={dim} vertical />
      <text x={W / 2} y={H - 10} textAnchor="middle" fontSize={12} fill={dim}>Thickness {label(f.T)} · bars at {f.spL} / {f.spW} mm</text>
    </svg>
  );
}

export function Dim({ x1, y1, x2, y2, text, color, vertical }: { x1: number; y1: number; x2: number; y2: number; text: string; color: string; vertical?: boolean }) {
  const t = 5;
  return (
    <g stroke={color} fill={color} fontSize={12}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={1} />
      {vertical ? (
        <>
          <line x1={x1 - t} y1={y1} x2={x1 + t} y2={y1} strokeWidth={1} />
          <line x1={x2 - t} y1={y2} x2={x2 + t} y2={y2} strokeWidth={1} />
          <text x={x1 + 8} y={(y1 + y2) / 2 + 4} stroke="none" fontWeight={600}>{text}</text>
        </>
      ) : (
        <>
          <line x1={x1} y1={y1 - t} x2={x1} y2={y1 + t} strokeWidth={1} />
          <line x1={x2} y1={y2 - t} x2={x2} y2={y2 + t} strokeWidth={1} />
          <text x={(x1 + x2) / 2} y={y1 - 7} stroke="none" textAnchor="middle" fontWeight={600}>{text}</text>
        </>
      )}
    </g>
  );
}
