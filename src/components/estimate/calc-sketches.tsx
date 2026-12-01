"use client";

import { TILE_SIZES, roofGeometry, stairGeometry, type Calc } from "@/lib/calcs";
import { Dim } from "./footing-calc";

const W = 420, H = 260;
const C = { ink: "var(--color-ink)", bar: "var(--color-accent)", dim: "var(--color-muted)", fill: "var(--color-soft)", line: "var(--color-line)" };
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const m = (v: number) => `${v.toFixed(2)} m`;
const Svg = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>{children}</svg>
);
const Note = ({ text }: { text: string }) => <text x={W / 2} y={H - 10} textAnchor="middle" fontSize={12} fill={C.dim}>{text}</text>;
const Title = ({ x, y, text }: { x: number; y: number; text: string }) => <text x={x} y={y} textAnchor="middle" fontSize={11} fontWeight={700} fill={C.dim}>{text}</text>;

/** Fit a w × h (metres) box into a frame, returning scale and top-left. */
function fit(wm: number, hm: number, fw: number, fh: number, cx: number, cy: number) {
  const s = Math.min(fw / Math.max(wm, 0.01), fh / Math.max(hm, 0.01));
  return { s, w: wm * s, h: hm * s, x: cx - (wm * s) / 2, y: cy - (hm * s) / 2 };
}

/** Section with bars at the corners/edges and a tie, used by columns and beams. */
function Section({ b, h, cover, top, bottom, cx, cy, label }: { b: number; h: number; cover: number; top: number; bottom: number; cx: number; cy: number; label: string }) {
  const f = fit(b, h, 120, 150, cx, cy), c = Math.max(cover * f.s, 4);
  const row = (count: number, y: number) => Array.from({ length: Math.max(count, 0) }, (_, i) =>
    <circle key={`${y}-${i}`} cx={count > 1 ? f.x + c + 4 + (i * (f.w - 2 * c - 8)) / (count - 1) : f.x + f.w / 2} cy={y} r={4} fill={C.bar} />);
  return (
    <g>
      <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
      <rect x={f.x + c} y={f.y + c} width={f.w - 2 * c} height={f.h - 2 * c} fill="none" stroke={C.bar} strokeWidth={1.5} rx={3} />
      {row(top, f.y + c + 4)}{row(bottom, f.y + f.h - c - 4)}
      <Dim x1={f.x} y1={f.y - 12} x2={f.x + f.w} y2={f.y - 12} text={m(b)} color={C.dim} />
      <Dim x1={f.x + f.w + 10} y1={f.y} x2={f.x + f.w + 10} y2={f.y + f.h} text={m(h)} color={C.dim} vertical />
      <Title x={cx} y={f.y + f.h + 22} text={label} />
    </g>
  );
}

export default function CalcSketch({ calc }: { calc: Calc }) {
  const p = calc.p;
  switch (calc.kind) {
    case "column": {
      const nb = Math.max(0, Math.round(n(p.nBars)));
      const perSide = Math.max(2, Math.ceil(nb / 2));
      const height = n(p.H), f = fit(n(p.b), height, 60, 190, 320, 120);
      const ties = Math.min(Math.floor(height / Math.max(n(p.tieSp) / 1000, 0.05)) + 1, 40);
      return (
        <Svg label={`Column ${calc.mark}: ${m(n(p.b))} by ${m(n(p.h))}, ${m(height)} high`}>
          <Section b={n(p.b)} h={n(p.h)} cover={n(p.cover) / 1000} top={perSide} bottom={nb - perSide} cx={120} cy={115} label="SECTION" />
          <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          {Array.from({ length: ties }, (_, i) => <line key={i} x1={f.x + 3} x2={f.x + f.w - 3} y1={f.y + 3 + (i * (f.h - 6)) / Math.max(ties - 1, 1)} y2={f.y + 3 + (i * (f.h - 6)) / Math.max(ties - 1, 1)} stroke={C.bar} strokeWidth={1} />)}
          <Dim x1={f.x + f.w + 12} y1={f.y} x2={f.x + f.w + 12} y2={f.y + f.h} text={m(height)} color={C.dim} vertical />
          <Title x={320} y={f.y + f.h + 22} text="ELEVATION" />
          <Note text={`${nb} × ${p.bar} mm main bars · ${p.tieBar} mm ties at ${p.tieSp} mm`} />
        </Svg>
      );
    }
    case "beam": {
      const L = n(p.L), f = fit(L, n(p.h), 230, 70, 290, 110);
      const st = Math.min(Math.floor(L / Math.max(n(p.stSp) / 1000, 0.05)) + 1, 60);
      return (
        <Svg label={`Beam ${calc.mark}: ${m(n(p.b))} by ${m(n(p.h))}, ${m(L)} long`}>
          <Section b={n(p.b)} h={n(p.h)} cover={n(p.cover) / 1000} top={n(p.nTop)} bottom={n(p.nBot)} cx={80} cy={115} label="SECTION" />
          <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          <line x1={f.x + 4} x2={f.x + f.w - 4} y1={f.y + 6} y2={f.y + 6} stroke={C.bar} strokeWidth={2} />
          <line x1={f.x + 4} x2={f.x + f.w - 4} y1={f.y + f.h - 6} y2={f.y + f.h - 6} stroke={C.bar} strokeWidth={2} />
          {Array.from({ length: st }, (_, i) => { const x = f.x + 4 + (i * (f.w - 8)) / Math.max(st - 1, 1); return <line key={i} x1={x} x2={x} y1={f.y + 6} y2={f.y + f.h - 6} stroke={C.bar} strokeWidth={1} />; })}
          <Dim x1={f.x} y1={f.y - 14} x2={f.x + f.w} y2={f.y - 14} text={m(L)} color={C.dim} />
          <Title x={290} y={f.y + f.h + 24} text="ELEVATION" />
          <Note text={`${p.nTop} top + ${p.nBot} bottom bars · stirrups ${p.stBar} mm at ${p.stSp} mm`} />
        </Svg>
      );
    }
    case "slab": {
      const L = n(p.L), Wd = n(p.W), f = fit(L, Wd, 300, 170, W / 2, 120), c = (n(p.cover) / 1000) * f.s;
      const nL = Math.min(Math.floor((Wd) / Math.max(n(p.spL) / 1000, 0.05)) + 1, 45), nW = Math.min(Math.floor(L / Math.max(n(p.spW) / 1000, 0.05)) + 1, 45);
      return (
        <Svg label={`Slab ${calc.mark}: ${m(L)} by ${m(Wd)}`}>
          <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          {Array.from({ length: nL }, (_, i) => { const y = f.y + c + (i * (f.h - 2 * c)) / Math.max(nL - 1, 1); return <line key={`a${i}`} x1={f.x + c} x2={f.x + f.w - c} y1={y} y2={y} stroke={C.bar} strokeWidth={0.9} />; })}
          {Array.from({ length: nW }, (_, i) => { const x = f.x + c + (i * (f.w - 2 * c)) / Math.max(nW - 1, 1); return <line key={`b${i}`} x1={x} x2={x} y1={f.y + c} y2={f.y + f.h - c} stroke={C.bar} strokeWidth={0.9} />; })}
          <Dim x1={f.x} y1={f.y - 14} x2={f.x + f.w} y2={f.y - 14} text={m(L)} color={C.dim} />
          <Dim x1={f.x + f.w + 12} y1={f.y} x2={f.x + f.w + 12} y2={f.y + f.h} text={m(Wd)} color={C.dim} vertical />
          <Note text={`${p.type === "suspended" ? "Suspended" : "On grade"} · ${m(n(p.T))} thick · ${p.bar} mm at ${p.spL} / ${p.spW} mm`} />
        </Svg>
      );
    }
    case "wall": {
      const L = n(p.L), Hh = n(p.H), f = fit(L, Hh, 320, 175, W / 2, 118), course = 0.2 * f.s, block = 0.4 * f.s;
      const courses = Math.min(Math.floor(Hh / 0.2), 40), open = Math.max(n(p.open), 0);
      const ow = Math.min(Math.sqrt(open * 1.5), L * 0.8) * f.s, oh = Math.min(open > 0 ? (open / Math.max(Math.sqrt(open * 1.5), 0.01)) : 0, Hh * 0.8) * f.s;
      const vEach = Math.min(Math.floor(L / Math.max(n(p.vSp) / 1000, 0.1)) + 1, 40);
      return (
        <Svg label={`Wall ${calc.mark}: ${m(L)} long, ${m(Hh)} high`}>
          <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          {Array.from({ length: courses }, (_, i) => {
            const y = f.y + f.h - (i + 1) * course, off = i % 2 ? block / 2 : 0;
            return <g key={i}>
              <line x1={f.x} x2={f.x + f.w} y1={y} y2={y} stroke={C.line} strokeWidth={0.8} />
              {Array.from({ length: Math.ceil(f.w / Math.max(block, 4)) + 1 }, (_, j) => { const x = f.x + off + j * block; return x > f.x && x < f.x + f.w ? <line key={j} x1={x} x2={x} y1={y} y2={y + course} stroke={C.line} strokeWidth={0.8} /> : null; })}
            </g>;
          })}
          {Array.from({ length: vEach }, (_, i) => { const x = f.x + (i * f.w) / Math.max(vEach - 1, 1); return <line key={`v${i}`} x1={x} x2={x} y1={f.y} y2={f.y + f.h} stroke={C.bar} strokeWidth={1.4} />; })}
          {open > 0 && <rect x={f.x + f.w / 2 - ow / 2} y={f.y + f.h * 0.15} width={ow} height={oh} fill="var(--color-surface)" stroke={C.ink} strokeWidth={1.5} strokeDasharray="4 3" />}
          <Dim x1={f.x} y1={f.y - 14} x2={f.x + f.w} y2={f.y - 14} text={m(L)} color={C.dim} />
          <Dim x1={f.x + f.w + 12} y1={f.y} x2={f.x + f.w + 12} y2={f.y + f.h} text={m(Hh)} color={C.dim} vertical />
          <Note text={`CHB ${p.size}" · ${open ? `${open} m² openings · ` : ""}vertical bars at ${p.vSp} mm`} />
        </Svg>
      );
    }
    case "tiles": {
      const L = n(p.L), Wd = n(p.W), t = TILE_SIZES[String(p.size)] ?? TILE_SIZES["60"], f = fit(L, Wd, 320, 175, W / 2, 118);
      const cols = Math.min(Math.ceil(L / t.w), 60), rows = Math.min(Math.ceil(Wd / t.h), 60);
      return (
        <Svg label={`Tiling ${calc.mark}: ${m(L)} by ${m(Wd)} with ${t.label} tiles`}>
          <rect x={f.x} y={f.y} width={f.w} height={f.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          {Array.from({ length: cols - 1 }, (_, i) => { const x = f.x + (i + 1) * t.w * f.s; return x < f.x + f.w ? <line key={`c${i}`} x1={x} x2={x} y1={f.y} y2={f.y + f.h} stroke={C.bar} strokeWidth={0.8} /> : null; })}
          {Array.from({ length: rows - 1 }, (_, i) => { const y = f.y + (i + 1) * t.h * f.s; return y < f.y + f.h ? <line key={`r${i}`} x1={f.x} x2={f.x + f.w} y1={y} y2={y} stroke={C.bar} strokeWidth={0.8} /> : null; })}
          <Dim x1={f.x} y1={f.y - 14} x2={f.x + f.w} y2={f.y - 14} text={m(L)} color={C.dim} />
          <Dim x1={f.x + f.w + 12} y1={f.y} x2={f.x + f.w + 12} y2={f.y + f.h} text={m(Wd)} color={C.dim} vertical />
          <Note text={`${p.where === "wall" ? "Wall" : "Floor"} · ${t.label} tiles · ${cols} × ${rows} grid`} />
        </Svg>
      );
    }
    case "roof": {
      const g = roofGeometry(p), shed = p.type === "shed";
      const prof = fit(g.pw, Math.max(g.rise, 0.1), 180, 110, 110, 130);
      const base = prof.y + prof.h, left = prof.x, right = prof.x + prof.w;
      const apexX = shed ? right : (left + right) / 2;
      const plan = fit(g.pl, g.pw, 150, 120, 320, 125);
      return (
        <Svg label={`Roof ${calc.mark}: ${p.type}, pitch ${p.pitch} degrees`}>
          <polygon points={`${left},${base} ${apexX},${prof.y} ${shed ? right : right},${shed ? prof.y : base}${shed ? ` ${right},${base}` : ""}`} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          <line x1={left} x2={right} y1={base} y2={base} stroke={C.ink} strokeWidth={1} />
          <text x={left + 26} y={base - 6} fontSize={12} fill={C.bar} fontWeight={700}>{n(p.pitch)}°</text>
          <Dim x1={left} y1={base + 14} x2={right} y2={base + 14} text={m(g.pw)} color={C.dim} />
          <Title x={110} y={base + 44} text="END PROFILE" />
          <rect x={plan.x} y={plan.y} width={plan.w} height={plan.h} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          {p.type === "gable" && <line x1={plan.x} x2={plan.x + plan.w} y1={plan.y + plan.h / 2} y2={plan.y + plan.h / 2} stroke={C.bar} strokeWidth={2} />}
          {p.type === "hip" && <g stroke={C.bar} strokeWidth={2}>
            <line x1={plan.x} y1={plan.y} x2={plan.x + plan.h / 2} y2={plan.y + plan.h / 2} /><line x1={plan.x} y1={plan.y + plan.h} x2={plan.x + plan.h / 2} y2={plan.y + plan.h / 2} />
            <line x1={plan.x + plan.w} y1={plan.y} x2={plan.x + plan.w - plan.h / 2} y2={plan.y + plan.h / 2} /><line x1={plan.x + plan.w} y1={plan.y + plan.h} x2={plan.x + plan.w - plan.h / 2} y2={plan.y + plan.h / 2} />
            <line x1={plan.x + plan.h / 2} y1={plan.y + plan.h / 2} x2={plan.x + plan.w - plan.h / 2} y2={plan.y + plan.h / 2} /></g>}
          <Dim x1={plan.x} y1={plan.y - 12} x2={plan.x + plan.w} y2={plan.y - 12} text={m(g.pl)} color={C.dim} />
          <Title x={320} y={plan.y + plan.h + 22} text="PLAN WITH EAVES" />
          <Note text={`Sloped area ${g.area.toFixed(2)} m² · ${g.runs} purlin runs`} />
        </Svg>
      );
    }
    case "stairs": {
      const g = stairGeometry(p), f = fit(g.run, n(p.rise), 300, 170, W / 2, 120);
      const steps = Math.min(g.steps, 40), sx = f.w / steps, sy = f.h / steps;
      let d = `M ${f.x} ${f.y + f.h}`;
      for (let i = 0; i < steps; i++) d += ` L ${f.x + i * sx} ${f.y + f.h - (i + 1) * sy} L ${f.x + (i + 1) * sx} ${f.y + f.h - (i + 1) * sy}`;
      const waist = n(p.waist) * f.s;
      return (
        <Svg label={`Stair ${calc.mark}: ${g.steps} risers, ${m(n(p.rise))} high`}>
          <path d={`${d} L ${f.x + f.w} ${f.y + waist} L ${f.x} ${f.y + f.h + waist} Z`} fill={C.fill} stroke={C.ink} strokeWidth={2} />
          <line x1={f.x + 6} y1={f.y + f.h + waist - 8} x2={f.x + f.w - 6} y2={f.y + waist - 8 + 6} stroke={C.bar} strokeWidth={2} />
          <Dim x1={f.x} y1={f.y + f.h + waist + 16} x2={f.x + f.w} y2={f.y + f.h + waist + 16} text={`${m(g.run)} going`} color={C.dim} />
          <Dim x1={f.x + f.w + 14} y1={f.y} x2={f.x + f.w + 14} y2={f.y + f.h} text={m(n(p.rise))} color={C.dim} vertical />
          <Note text={`${g.steps} risers × ${Math.round(g.riser * 1000)} mm · treads ${Math.round(n(p.tread) * 1000)} mm · waist ${Math.round(n(p.waist) * 1000)} mm`} />
        </Svg>
      );
    }
  }
}
