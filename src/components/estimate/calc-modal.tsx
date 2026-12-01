"use client";

import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { BAR_SIZES, barCode, line, num, type PriceBook, type ProjectData } from "@/lib/boq";
import { CALCS, type Calc, type CalcField } from "@/lib/calcs";
import { fx, money } from "@/lib/format";
import { Modal } from "@/components/ui";
import CalcSketch from "./calc-sketches";

type Props = {
  calc: Calc; isNew: boolean; data: ProjectData; book: PriceBook;
  onSave: (c: Calc) => void; onDelete?: (id: string) => void; onClose: () => void;
};

/** One window for every calculator: inputs and scope on the left, sketch and live breakdown on the right. */
export default function CalcModal({ calc, isNew, data, book, onSave, onDelete, onClose }: Props) {
  const [c, setC] = useState<Calc>(calc);
  const def = CALCS[c.kind];
  const setP = (key: string, v: number | string) => setC((cur) => ({ ...cur, p: { ...cur.p, [key]: v } }));
  const setScope = (key: string, v: boolean) => setC((cur) => ({ ...cur, scope: { ...cur.scope, [key]: v } }));

  const { parts, cuts, info, total } = useMemo(() => {
    const d = { ...data, calcs: [c] };
    const built = CALCS[c.kind].build(c, d);
    const parts = built.items.map((it) => {
      const l = line(it, d, book);
      const mats = Object.entries(it.m).map(([code, k]) => ({ code, qty: k * l.q }));
      return { id: it.id, title: it.name.split(": ").slice(1).join(": "), unit: it.unit, l, mats };
    });
    return { parts, cuts: built.cuts, info: built.info, total: parts.reduce((t, x) => t + x.l.total, 0) };
  }, [c, data, book]);

  const bars = BAR_SIZES.filter((b) => b <= 16 || book[barCode(b)]);
  const visible = (f: { show?: (p: Calc["p"]) => boolean }) => !f.show || f.show(c.p);
  const ok = c.mark.trim() && c.pcs > 0;

  const field = (f: CalcField) => {
    if (!visible(f)) return null;
    const id = `cm-${f.key}`;
    if (f.type === "select") return (
      <div key={f.key} className="sm:col-span-2">
        <label htmlFor={id} className="label">{f.label}</label>
        <select id={id} className="input" value={String(c.p[f.key] ?? "")} onChange={(e) => setP(f.key, e.target.value)}>
          {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    );
    if (f.type === "bar") return (
      <div key={f.key}>
        <label htmlFor={id} className="label">{f.label}</label>
        <select id={id} className="input" value={Number(c.p[f.key])} onChange={(e) => setP(f.key, Number(e.target.value))}>
          {bars.map((b) => <option key={b} value={b}>{b} mm</option>)}
        </select>
      </div>
    );
    return <NumField key={f.key} id={id} label={f.label} unit={f.unit} help={f.help} value={num(c.p[f.key])} onChange={(v) => setP(f.key, v)} />;
  };

  return (
    <Modal open onClose={onClose} title={isNew ? `New ${def.title.toLowerCase()}` : `${def.noun} ${calc.mark}`} wide="xl">
      <p className="-mt-2 mb-5 text-sm text-muted">{def.intro} The breakdown updates as you type; press <b>Save to estimate</b> to add it to the BOQ.</p>

      <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-6">
          <section>
            <h3 className="mb-2 text-base font-bold">{def.title}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cm-mark" className="label">Mark</label>
                <input id="cm-mark" className="input" value={c.mark} onChange={(e) => setC({ ...c, mark: e.target.value })} />
              </div>
              <NumField id="cm-pcs" label="Number of pieces" unit="pcs" value={c.pcs} onChange={(v) => setC((cur) => ({ ...cur, pcs: Math.max(0, Math.round(v)) }))} />
            </div>
          </section>

          {def.groups.map((g) => (
            <section key={g.title}>
              <h3 className="mb-2 text-base font-bold">{g.title}</h3>
              <div className="grid gap-3 sm:grid-cols-2">{g.fields.map(field)}</div>
            </section>
          ))}

          <section>
            <h3 className="mb-1 text-base font-bold">Scope of work</h3>
            <p className="mb-3 text-sm text-muted">Tick the work to include in the price.</p>
            <div className="divide-y divide-soft rounded-lg border border-line">
              {def.scope.filter(visible).map((sc) => (
                <div key={sc.key} className="p-3">
                  <label className="flex cursor-pointer gap-2.5">
                    <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--color-accent)]" checked={!!c.scope[sc.key]} onChange={(e) => setScope(sc.key, e.target.checked)} />
                    <span><b className="block">{sc.label}</b><span className="text-sm text-muted">{sc.hint}</span></span>
                  </label>
                  {c.scope[sc.key] && sc.sub && (
                    <label className="mt-2 ml-6.5 flex cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={!!c.scope[sc.sub.key]} onChange={(e) => setScope(sc.sub!.key, e.target.checked)} />
                      {sc.sub.label}
                    </label>
                  )}
                  {c.scope[sc.key] && sc.fields && <div className="mt-2 ml-6.5 grid max-w-[360px] gap-3">{sc.fields.map(field)}</div>}
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-5 lg:sticky lg:top-0 lg:self-start">
          <div className="rounded-lg border border-line bg-surface p-2"><CalcSketch calc={c} /></div>

          {info.length > 0 && (
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 rounded-md bg-soft/60 px-3 py-2 text-sm">
              {info.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}
            </dl>
          )}

          {parts.length === 0 ? (
            <p className="rounded-md border border-dashed border-line p-4 text-sm text-muted">Tick at least one item in the scope of work, and check the sizes.</p>
          ) : parts.map((x) => (
            <div key={x.id} className="border-b border-soft pb-4">
              <div className="mb-1 flex items-baseline justify-between gap-3">
                <h4 className="font-bold first-letter:uppercase">{x.title}</h4>
                <b className="whitespace-nowrap tabular-nums">{fx(x.l.q)} {x.unit}</b>
              </div>
              {x.mats.length > 0 ? (
                <ul className="mb-1.5 text-sm">
                  {x.mats.map((mm) => (
                    <li key={mm.code} className="flex justify-between gap-3">
                      <span className={book[mm.code] ? "" : "text-warn"}>{book[mm.code]?.name ?? `${mm.code} (add this code to the Material database)`}</span>
                      <span className="tabular-nums">{fx(mm.qty)} {book[mm.code]?.unit ?? ""}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="mb-1.5 text-sm text-muted">Labor and equipment only.</p>}
              <p className="flex flex-wrap gap-x-5 text-sm text-muted">
                <span>Material <b className="text-ink tabular-nums">{money(x.l.mat)}</b></span>
                <span>Labor <b className="text-ink tabular-nums">{money(x.l.lab)}</b></span>
                <span>Equipment <b className="text-ink tabular-nums">{money(x.l.eq)}</b></span>
              </p>
            </div>
          ))}

          {cuts.some((x) => x.count > 0) && c.scope.rebar && (
            <div className="border-b border-soft pb-4">
              <h4 className="mb-1 font-bold">Bar cutting list</h4>
              <ul className="space-y-0.5 text-sm">
                {cuts.filter((x) => x.count > 0).map((x) => (
                  <li key={x.label} className="flex justify-between gap-3">
                    <span>{x.label}: {x.count} pcs × {x.bar} mm, cut at {fx(x.cut)} m</span>
                    <span className="text-right whitespace-nowrap tabular-nums">{x.perStock ? `${x.perStock} per bar · buy ${x.buy} × 6 m` : `spliced · buy ${x.buy} × 6 m`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-baseline justify-between">
            <span className="font-bold">This {def.title.toLowerCase()}{c.pcs > 1 ? ` (${c.pcs} pcs)` : ""}</span>
            <strong className="text-2xl text-accent tabular-nums [font-stretch:112%]">{money(total)}</strong>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div>{!isNew && onDelete && <button type="button" className="btn btn-danger" onClick={() => onDelete(calc.id)}><Trash2 size={15} /> Delete</button>}</div>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={() => onSave({ ...c, mark: c.mark.trim() })}>Save to estimate</button>
        </div>
      </div>
    </Modal>
  );
}

function NumField({ id, label, unit, help, value, onChange }: { id: string; label: string; unit: string; help?: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const shown = num(text) === value ? text : String(value);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="number" min={0} step="any" inputMode="decimal" className="input tabular-nums" value={shown}
          onChange={(e) => { setText(e.target.value); onChange(num(e.target.value)); }} />
        <span className="w-10 text-sm text-muted">{unit}</span>
      </div>
      {help && <p className="mt-1 text-xs text-muted">{help}</p>}
    </div>
  );
}
