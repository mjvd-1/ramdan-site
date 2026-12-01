// Item calculators (column, beam, slab, CHB wall, tiles, roof, stairs).
// Each calculator turns a few sizes into BOQ items with fixed quantities.
// Note: values imported from ./boq are only used inside functions (the two modules import each other).

import { FOOTING_RATES, ITEM, barCode, barsAcross, cutRow, type CutRow, type ProjectData, type WorkItem } from "./boq";

export type CalcKind = "column" | "beam" | "slab" | "wall" | "tiles" | "roof" | "stairs";
export type Calc = {
  id: string; kind: CalcKind; mark: string; pcs: number;
  /** sizes and choices; numbers are metres unless the field says mm, %, ° or m² */
  p: Record<string, number | string>;
  scope: Record<string, boolean>;
};

type Opt = { value: string; label: string };
type Show = (p: Calc["p"]) => boolean;
export type CalcField =
  | { key: string; label: string; type: "num"; unit: string; show?: Show; help?: string }
  | { key: string; label: string; type: "select"; options: Opt[]; show?: Show }
  | { key: string; label: string; type: "bar"; show?: Show };
export type ScopeDef = { key: string; label: string; hint: string; sub?: { key: string; label: string }; show?: Show; fields?: CalcField[] };
export type Built = { items: WorkItem[]; cuts: CutRow[]; info: [string, string][] };
export type CalcDef = {
  kind: CalcKind; title: string; noun: string; prefix: string; intro: string;
  groups: { title: string; fields: CalcField[] }[];
  scope: ScopeDef[];
  defaults: () => { p: Calc["p"]; scope: Calc["scope"] };
  build: (c: Calc, d: ProjectData) => Built;
};

/* ---------- shared pieces ---------- */

const MIX_OPTS: Opt[] = [
  { value: "AA", label: "Class AA · 12 bags per m³" }, { value: "A", label: "Class A · 9 bags per m³" },
  { value: "B", label: "Class B · 7.5 bags per m³" }, { value: "C", label: "Class C · 6 bags per m³" },
];
const MIX: Record<string, [number, number, number]> = { AA: [12, 0.5, 1], A: [9, 0.5, 1], B: [7.5, 0.5, 1], C: [6, 0.5, 1] };
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const s = (v: unknown) => String(v ?? "");
const r2 = (v: number) => (Math.round(v * 100) / 100).toLocaleString("en-PH");
const rate = (d: ProjectData, id: string, k: "lab" | "eq") => d.rates[id]?.[k] ?? ITEM[id][k];

const STRUCT_SCOPE: ScopeDef[] = [
  { key: "concrete", label: "Concrete", hint: "Cement, sand and gravel for the pour.", sub: { key: "concreteEq", label: "With concrete mixer" } },
  { key: "rebar", label: "Rebar", hint: "Steel bars and tie wire, cut, bent and tied.", sub: { key: "rebarEq", label: "With bar cutter" } },
  { key: "forms", label: "Formworks", hint: "Plywood and lumber forms.", sub: { key: "formsEq", label: "With circular saw" } },
];
const STRUCT_ON = { concrete: true, concreteEq: true, rebar: true, rebarEq: true, forms: true, formsEq: true };

function maker(c: Calc, def: CalcDef) {
  const name = `${def.noun} ${c.mark}${c.pcs > 1 ? ` (${c.pcs} pcs)` : ""}`;
  return (part: string, cat: string, label: string, unit: string, qty: number, m: Record<string, number>, lab: number, eq: number): WorkItem =>
    ({ id: `${c.id}-${part}`, cat, name: `${name}: ${label}`, alias: def.title.toLowerCase(), unit, type: "fixed", fixedQty: qty, m, lab, eq, derived: c.id });
}

/** Concrete, rebar and formworks items shared by the structural calculators. */
function structural(c: Calc, d: ProjectData, def: CalcDef, vol: number, cuts: CutRow[], formArea: number, cat = "conc"): WorkItem[] {
  const R = FOOTING_RATES, sc = c.scope, mk = maker(c, def), out: WorkItem[] = [];
  const [cem, sand, grav] = MIX[s(c.p.mix)] ?? MIX.A;
  if (sc.concrete && vol > 0)
    out.push(mk("conc", cat, `concrete, Class ${s(c.p.mix) || "A"}`, "m³", vol, { cement: cem, sand, gravel: grav }, R.concLab, sc.concreteEq ? R.mixer : 0));
  const kg = cuts.reduce((t, x) => t + x.kg, 0);
  if (sc.rebar && kg > 0) {
    const m: Record<string, number> = {};
    for (const x of cuts) m[barCode(x.bar)] = (m[barCode(x.bar)] ?? 0) + x.buy / kg;
    m.wire = R.wirePerKg;
    out.push(mk("rebar", cat, "rebar", "kg", kg, m, R.rebarLab, sc.rebarEq ? R.cutter : 0));
  }
  if (sc.forms && formArea > 0)
    out.push(mk("forms", cat, "formworks", "m²", formArea, { ...ITEM.forms.m }, rate(d, "forms", "lab"), sc.formsEq ? R.saw : 0));
  return out;
}

/** Tie or stirrup cut length: perimeter inside the cover plus two 135° hooks. */
const tieCut = (b: number, h: number, cover: number, bar: number) =>
  2 * (Math.max(b - 2 * cover, 0) + Math.max(h - 2 * cover, 0)) + 2 * Math.max(6 * bar / 1000, 0.075);

const barField = (key: string, label: string, show?: Show): CalcField => ({ key, label, type: "bar", show });
const num = (key: string, label: string, unit: string, extra: Partial<{ show: Show; help: string }> = {}): CalcField => ({ key, label, type: "num", unit, ...extra });

export const TILE_SIZES: Record<string, { code: string; area: number; label: string; w: number; h: number }> = {
  "30": { code: "tile30", area: 0.09, label: "30 × 30 cm", w: 0.3, h: 0.3 },
  "40": { code: "tile40", area: 0.16, label: "40 × 40 cm", w: 0.4, h: 0.4 },
  "60": { code: "tile60", area: 0.36, label: "60 × 60 cm", w: 0.6, h: 0.6 },
  "80": { code: "tile80", area: 0.64, label: "80 × 80 cm", w: 0.8, h: 0.8 },
  "60x120": { code: "tile60x120", area: 0.72, label: "60 × 120 cm", w: 1.2, h: 0.6 },
};

/** Number of steps, riser height, total going and sloped length of a straight stair. */
export function stairGeometry(p: Calc["p"]) {
  const rise = n(p.rise), steps = Math.max(1, Math.ceil(rise / Math.max(n(p.rMax), 0.05) - 1e-9));
  const riser = rise / steps, run = steps * n(p.tread);
  return { steps, riser, run, slope: Math.hypot(run, rise) };
}

/** Roof plan, sloped area and purlin runs. */
export function roofGeometry(p: Calc["p"]) {
  const e = n(p.eave), pl = n(p.L) + 2 * e, pw = n(p.W) + 2 * e, cos = Math.cos((n(p.pitch) * Math.PI) / 180) || 1;
  const shed = s(p.type) === "shed";
  const rafter = (shed ? pw : pw / 2) / cos;
  const perSide = rafter > 0 ? Math.floor(rafter / Math.max(n(p.purlinSp), 0.1) + 1e-9) + 1 : 0;
  return { pl, pw, plan: pl * pw, area: (pl * pw) / cos, rafter, runs: perSide * (shed ? 1 : 2), rise: (shed ? pw : pw / 2) * Math.tan((n(p.pitch) * Math.PI) / 180) };
}

/* ---------- the calculators ---------- */

export const CALCS: Record<CalcKind, CalcDef> = {
  column: {
    kind: "column", title: "Column", noun: "Column", prefix: "C",
    intro: "Size and steel of one column type. Use pieces for identical columns.",
    groups: [
      { title: "Size", fields: [num("b", "Width", "m"), num("h", "Depth", "m"), num("H", "Height", "m")] },
      { title: "Concrete", fields: [{ key: "mix", label: "Mix", type: "select", options: MIX_OPTS }] },
      { title: "Reinforcement", fields: [num("cover", "Concrete cover", "mm"), num("nBars", "Number of main bars", "pcs"), barField("bar", "Main bar size"), barField("tieBar", "Tie size"), num("tieSp", "Tie spacing", "mm")] },
    ],
    scope: STRUCT_SCOPE,
    defaults: () => ({ p: { b: 0.3, h: 0.3, H: 3, mix: "A", cover: 40, nBars: 4, bar: 16, tieBar: 10, tieSp: 150 }, scope: { ...STRUCT_ON } }),
    build(c, d) {
      const p = c.p, b = n(p.b), h = n(p.h), H = n(p.H), cov = n(p.cover) / 1000, db = n(p.bar) / 1000;
      const ties = H > 0 ? Math.floor(H / (Math.max(n(p.tieSp), 1) / 1000) + 1e-9) + 1 : 0;
      const cuts = [
        cutRow("Main bars (with 40d lap to the next level)", n(p.bar), n(p.nBars), c.pcs, H + 40 * db),
        cutRow("Ties", n(p.tieBar), ties, c.pcs, tieCut(b, h, cov, n(p.tieBar))),
      ];
      return { items: structural(c, d, this, b * h * H * c.pcs, cuts, 2 * (b + h) * H * c.pcs), cuts,
        info: [["Concrete per column", `${r2(b * h * H)} m³`], ["Ties per column", `${ties}`]] };
    },
  },

  beam: {
    kind: "beam", title: "Beam", noun: "Beam", prefix: "B",
    intro: "Size and steel of one beam type, measured along its clear span.",
    groups: [
      { title: "Size", fields: [num("b", "Width", "m"), num("h", "Depth", "m"), num("L", "Length", "m")] },
      { title: "Concrete", fields: [{ key: "mix", label: "Mix", type: "select", options: MIX_OPTS }] },
      { title: "Reinforcement", fields: [num("cover", "Concrete cover", "mm"), num("nTop", "Top bars", "pcs"), barField("barTop", "Top bar size"),
        num("nBot", "Bottom bars", "pcs"), barField("barBot", "Bottom bar size"), barField("stBar", "Stirrup size"), num("stSp", "Stirrup spacing", "mm")] },
    ],
    scope: STRUCT_SCOPE,
    defaults: () => ({ p: { b: 0.25, h: 0.4, L: 4, mix: "A", cover: 40, nTop: 2, barTop: 16, nBot: 3, barBot: 16, stBar: 10, stSp: 150 }, scope: { ...STRUCT_ON } }),
    build(c, d) {
      const p = c.p, b = n(p.b), h = n(p.h), L = n(p.L), cov = n(p.cover) / 1000;
      const st = L > 0 ? Math.floor(L / (Math.max(n(p.stSp), 1) / 1000) + 1e-9) + 1 : 0;
      const cuts = [
        cutRow("Top bars (hooked at both ends)", n(p.barTop), n(p.nTop), c.pcs, L + 2 * 12 * n(p.barTop) / 1000),
        cutRow("Bottom bars (hooked at both ends)", n(p.barBot), n(p.nBot), c.pcs, L + 2 * 12 * n(p.barBot) / 1000),
        cutRow("Stirrups", n(p.stBar), st, c.pcs, tieCut(b, h, cov, n(p.stBar))),
      ];
      return { items: structural(c, d, this, b * h * L * c.pcs, cuts, (b + 2 * h) * L * c.pcs), cuts,
        info: [["Concrete per beam", `${r2(b * h * L)} m³`], ["Stirrups per beam", `${st}`], ["Forms", "bottom and both sides"]] };
    },
  },

  slab: {
    kind: "slab", title: "Slab", noun: "Slab", prefix: "S",
    intro: "One slab panel with a single layer of bars both ways.",
    groups: [
      { title: "Type", fields: [{ key: "type", label: "Slab", type: "select", options: [{ value: "grade", label: "Slab on grade (on the ground)" }, { value: "suspended", label: "Suspended slab (on beams)" }] }] },
      { title: "Size", fields: [num("L", "Length", "m"), num("W", "Width", "m"), num("T", "Thickness", "m")] },
      { title: "Concrete", fields: [{ key: "mix", label: "Mix", type: "select", options: MIX_OPTS }] },
      { title: "Reinforcement", fields: [num("cover", "Concrete cover", "mm"), barField("bar", "Bar size"), num("spL", "Spacing, bars along the length", "mm"), num("spW", "Spacing, bars along the width", "mm")] },
    ],
    scope: [
      ...STRUCT_SCOPE.slice(0, 2),
      { key: "forms", label: "Formworks", hint: "Edge forms; suspended slabs also get the soffit (underside).", sub: { key: "formsEq", label: "With circular saw" } },
      { key: "bedding", label: "Gravel bedding", hint: "A gravel layer under a slab on grade.", show: (p) => s(p.type) === "grade", fields: [num("bedT", "Bedding thickness", "m")] },
    ],
    defaults: () => ({ p: { type: "grade", L: 4, W: 3, T: 0.1, mix: "A", cover: 25, bar: 10, spL: 200, spW: 200, bedT: 0.1 }, scope: { ...STRUCT_ON, bedding: true } }),
    build(c, d) {
      const p = c.p, L = n(p.L), W = n(p.W), T = n(p.T), cov = n(p.cover) / 1000, grade = s(p.type) === "grade";
      const cuts = [
        cutRow("Bars along the length", n(p.bar), barsAcross(W, cov, n(p.spL)), c.pcs, Math.max(L - 2 * cov, 0)),
        cutRow("Bars along the width", n(p.bar), barsAcross(L, cov, n(p.spW)), c.pcs, Math.max(W - 2 * cov, 0)),
      ];
      const forms = (2 * (L + W) * T + (grade ? 0 : L * W)) * c.pcs;
      const items = structural(c, d, this, L * W * T * c.pcs, cuts, forms);
      const bed = L * W * n(p.bedT) * c.pcs;
      if (grade && c.scope.bedding && bed > 0)
        items.push(maker(c, this)("bed", "site", "gravel bedding", "m³", bed, { ...ITEM.bedding.m }, rate(d, "bedding", "lab"), rate(d, "bedding", "eq")));
      return { items, cuts, info: [["Slab area", `${r2(L * W)} m²`], ["Concrete per slab", `${r2(L * W * T)} m³`]] };
    },
  },

  wall: {
    kind: "wall", title: "CHB wall", noun: "Wall", prefix: "W",
    intro: "One wall: blocks, bars, plaster and paint. Openings are subtracted from the area.",
    groups: [
      { title: "Wall", fields: [{ key: "size", label: "Block", type: "select", options: [{ value: "4", label: 'CHB 4"' }, { value: "6", label: 'CHB 6"' }] },
        num("L", "Length", "m"), num("H", "Height", "m"), num("open", "Openings to subtract (doors, windows)", "m²")] },
      { title: "Reinforcement", fields: [barField("vBar", "Vertical bar size"), num("vSp", "Vertical spacing", "mm"), barField("hBar", "Horizontal bar size"), num("hSp", "Horizontal spacing", "mm", { help: "600 mm = every 3 block courses" })] },
    ],
    scope: [
      { key: "chb", label: "Block laying", hint: "Hollow blocks and mortar (12.5 blocks per m²)." },
      { key: "rebar", label: "Rebar", hint: "Vertical and horizontal bars with tie wire.", sub: { key: "rebarEq", label: "With bar cutter" } },
      { key: "plaster", label: "Plastering (palitada)", hint: "Cement plaster on the faces you choose.", fields: [num("plasterFaces", "Faces to plaster", "faces")] },
      { key: "paint", label: "Painting (pintura)", hint: "Primer and two coats of latex.", fields: [num("paintFaces", "Faces to paint", "faces")] },
    ],
    defaults: () => ({ p: { size: "4", L: 5, H: 3, open: 0, vBar: 10, vSp: 600, hBar: 10, hSp: 600, plasterFaces: 2, paintFaces: 2 }, scope: { chb: true, rebar: true, rebarEq: true, plaster: true, paint: false } }),
    build(c, d) {
      const p = c.p, L = n(p.L), H = n(p.H), six = s(p.size) === "6", R = FOOTING_RATES, mk = maker(c, this);
      const area = Math.max(L * H - n(p.open), 0) * c.pcs, out: WorkItem[] = [];
      const chbId = six ? "chb6" : "chb4";
      if (c.scope.chb && area > 0)
        out.push(mk("chb", "mason", `CHB ${six ? 6 : 4}" laying`, "m²", area,
          { [six ? "chb6" : "chb4"]: 12.5, cement: six ? 0.45 : 0.3, sand: six ? 0.04 : 0.025 }, rate(d, chbId, "lab"), 0));
      const vEach = L > 0 ? Math.floor(L / (Math.max(n(p.vSp), 1) / 1000) + 1e-9) + 1 : 0;
      const hEach = Math.floor(H / (Math.max(n(p.hSp), 1) / 1000) + 1e-9);
      const cuts = [
        cutRow("Vertical bars (with 40d dowel)", n(p.vBar), vEach, c.pcs, H + 40 * n(p.vBar) / 1000),
        cutRow("Horizontal bars", n(p.hBar), hEach, c.pcs, L),
      ];
      const kg = cuts.reduce((t, x) => t + x.kg, 0);
      if (c.scope.rebar && kg > 0) {
        const m: Record<string, number> = {};
        for (const x of cuts) m[barCode(x.bar)] = (m[barCode(x.bar)] ?? 0) + x.buy / kg;
        m.wire = R.wirePerKg;
        out.push(mk("rebar", "mason", "wall rebar", "kg", kg, m, R.rebarLab, c.scope.rebarEq ? R.cutter : 0));
      }
      const pf = Math.max(0, Math.round(n(p.plasterFaces))), paf = Math.max(0, Math.round(n(p.paintFaces)));
      if (c.scope.plaster && area * pf > 0)
        out.push(mk("plaster", "mason", `plastering, ${pf} face${pf > 1 ? "s" : ""}`, "m²", area * pf, { ...ITEM.plaster.m }, rate(d, "plaster", "lab"), 0));
      if (c.scope.paint && area * paf > 0)
        out.push(mk("paint", "finish", `painting, ${paf} face${paf > 1 ? "s" : ""}`, "m²", area * paf, { ...ITEM.paint.m }, rate(d, "paint", "lab"), 0));
      return { items: out, cuts, info: [["Wall area (less openings)", `${r2(area / Math.max(c.pcs, 1))} m²`], ["Blocks per wall", `${Math.ceil((area / Math.max(c.pcs, 1)) * 12.5)} pcs`]] };
    },
  },

  tiles: {
    kind: "tiles", title: "Tiles", noun: "Tiling", prefix: "T",
    intro: "One room floor or wall. Tiles are rounded up with your waste allowance.",
    groups: [
      { title: "Area", fields: [{ key: "where", label: "Surface", type: "select", options: [{ value: "floor", label: "Floor" }, { value: "wall", label: "Wall" }] },
        num("L", "Length", "m"), num("W", "Width or height", "m"), num("deduct", "Area to leave out", "m²")] },
      { title: "Tile", fields: [{ key: "size", label: "Tile size", type: "select", options: Object.entries(TILE_SIZES).map(([v, t]) => ({ value: v, label: t.label })) },
        num("waste", "Waste allowance", "%")] },
    ],
    scope: [{ key: "tiles", label: "Tiling", hint: "Tiles, adhesive and grout, laid and grouted." }],
    defaults: () => ({ p: { where: "floor", L: 4, W: 3, deduct: 0, size: "60", waste: 5 }, scope: { tiles: true } }),
    build(c, d) {
      const p = c.p, t = TILE_SIZES[s(p.size)] ?? TILE_SIZES["60"];
      const area = Math.max(n(p.L) * n(p.W) - n(p.deduct), 0) * c.pcs;
      const pieces = Math.ceil((area * (1 + n(p.waste) / 100)) / t.area - 1e-9);
      const wall = s(p.where) === "wall", out: WorkItem[] = [];
      if (c.scope.tiles && area > 0)
        out.push(maker(c, this)("tiles", "finish", `${wall ? "wall" : "floor"} tiles ${t.label}`, "m²", area,
          { [t.code]: pieces / area, adhesive: t.area <= 0.09 ? 0.25 : 0.22, grout: 0.3 }, rate(d, wall ? "wtile" : "ftile", "lab"), 0));
      return { items: out, cuts: [], info: [["Area to tile", `${r2(area)} m²`], ["Tiles to buy", `${pieces} pcs (${t.label}, +${n(p.waste)}%)`]] };
    },
  },

  roof: {
    kind: "roof", title: "Roof", noun: "Roof", prefix: "R",
    intro: "Roof sheets, purlins and gutters from the building size, overhang and pitch.",
    groups: [
      { title: "Roof", fields: [{ key: "type", label: "Roof type", type: "select", options: [{ value: "gable", label: "Gable (two slopes)" }, { value: "hip", label: "Hip (four slopes)" }, { value: "shed", label: "Shed (one slope)" }] },
        num("L", "Building length (along the ridge)", "m"), num("W", "Building width", "m"), num("eave", "Overhang (eaves)", "m"), num("pitch", "Pitch", "°")] },
      { title: "Framing", fields: [num("purlinSp", "Purlin spacing", "m")] },
    ],
    scope: [
      { key: "sheets", label: "Roof sheets", hint: "Long-span sheets with laps and screws." },
      { key: "frame", label: "Roof framing", hint: "C-purlins at the spacing you set." },
      { key: "gutter", label: "Gutter and flashing", hint: "Along the eaves that drain." },
    ],
    defaults: () => ({ p: { type: "gable", L: 10, W: 8, eave: 0.6, pitch: 20, purlinSp: 0.6 }, scope: { sheets: true, frame: true, gutter: true } }),
    build(c, d) {
      const g = roofGeometry(c.p), mk = maker(c, this), out: WorkItem[] = [], type = s(c.p.type);
      const area = g.area * c.pcs;
      if (c.scope.sheets && area > 0) out.push(mk("sheets", "roof", "roof sheets", "m²", area, { ...ITEM.rsheet.m }, rate(d, "rsheet", "lab"), rate(d, "rsheet", "eq")));
      const perRun = g.pl > 0 ? Math.ceil((g.pl - 0.3) / (6 - 0.3) - 1e-9) : 0; // 6 m purlins lapped 0.3 m
      const purlins = g.runs * Math.max(perRun, 1) * c.pcs;
      if (c.scope.frame && area > 0) out.push(mk("frame", "roof", "roof framing (purlins)", "m²", area, { purlin: purlins / area, screw: 0.02 }, rate(d, "rframe", "lab"), rate(d, "rframe", "eq")));
      const gut = (type === "hip" ? 2 * (g.pl + g.pw) : type === "shed" ? g.pl : 2 * g.pl) * c.pcs;
      if (c.scope.gutter && gut > 0) out.push(mk("gutter", "roof", "gutter and flashing", "lm", gut, { ...ITEM.gutter.m }, rate(d, "gutter", "lab"), rate(d, "gutter", "eq")));
      return { items: out, cuts: [], info: [["Plan area with eaves", `${r2(g.plan)} m²`], ["Roof (sloped) area", `${r2(g.area)} m²`],
        ["Rafter length", `${r2(g.rafter)} m`], ["Purlin runs", `${g.runs} × ${r2(g.pl)} m → ${purlins} pcs of 6 m`]] };
    },
  },

  stairs: {
    kind: "stairs", title: "Stairs", noun: "Stair", prefix: "ST",
    intro: "One straight concrete flight (waist slab with steps).",
    groups: [
      { title: "Flight", fields: [num("width", "Stair width", "m"), num("rise", "Floor-to-floor height", "m"), num("rMax", "Maximum riser", "m"), num("tread", "Tread (going)", "m"), num("waist", "Waist slab thickness", "m")] },
      { title: "Concrete", fields: [{ key: "mix", label: "Mix", type: "select", options: MIX_OPTS }] },
      { title: "Reinforcement", fields: [num("cover", "Concrete cover", "mm"), barField("mainBar", "Main bar size"), num("mainSp", "Main bar spacing", "mm"), barField("distBar", "Distribution bar size"), num("distSp", "Distribution spacing", "mm")] },
    ],
    scope: STRUCT_SCOPE,
    defaults: () => ({ p: { width: 1, rise: 3, rMax: 0.175, tread: 0.25, waist: 0.15, mix: "A", cover: 20, mainBar: 12, mainSp: 150, distBar: 10, distSp: 200 }, scope: { ...STRUCT_ON } }),
    build(c, d) {
      const p = c.p, g = stairGeometry(p), w = n(p.width), cov = n(p.cover) / 1000;
      const stepTri = g.steps * (g.riser * n(p.tread)) / 2;
      const vol = w * (g.slope * n(p.waist) + stepTri) * c.pcs;
      const forms = (g.slope * w + g.steps * g.riser * w + 2 * (g.slope * n(p.waist) + stepTri)) * c.pcs;
      const cuts = [
        cutRow("Main bars (along the flight, 40d anchorage both ends)", n(p.mainBar), barsAcross(w, cov, n(p.mainSp)), c.pcs, g.slope + 2 * 40 * n(p.mainBar) / 1000),
        cutRow("Distribution bars", n(p.distBar), g.slope > 0 ? Math.floor(g.slope / (Math.max(n(p.distSp), 1) / 1000) + 1e-9) + 1 : 0, c.pcs, Math.max(w - 2 * cov, 0)),
      ];
      return { items: structural(c, d, this, vol, cuts, forms), cuts,
        info: [["Steps", `${g.steps} risers of ${Math.round(g.riser * 1000)} mm`], ["Going (run)", `${r2(g.run)} m`], ["Sloped length", `${r2(g.slope)} m`]] };
    },
  },
};

/** Built-in Estimate rows that open a calculator, with starting values for that row. */
export const CALC_ROWS: Record<string, { kind: CalcKind; preset?: Calc["p"] }> = {
  column: { kind: "column" },
  beam: { kind: "beam" },
  sog: { kind: "slab", preset: { type: "grade", T: 0.1 } },
  slab: { kind: "slab", preset: { type: "suspended", T: 0.125, cover: 20 } },
  stairs: { kind: "stairs" },
  chb4: { kind: "wall", preset: { size: "4" } },
  chb6: { kind: "wall", preset: { size: "6" } },
  ftile: { kind: "tiles", preset: { where: "floor", size: "60" } },
  wtile: { kind: "tiles", preset: { where: "wall", size: "30", W: 2.4 } },
  rframe: { kind: "roof" },
  rsheet: { kind: "roof" },
};

export function newCalc(kind: CalcKind, existing: Calc[], preset: Calc["p"] = {}): Calc {
  const def = CALCS[kind], base = def.defaults();
  const same = existing.filter((x) => x.kind === kind).length;
  return { id: `cx_${Math.random().toString(36).slice(2, 10)}`, kind, mark: `${def.prefix}-${same + 1}`, pcs: 1, p: { ...base.p, ...preset }, scope: base.scope };
}

/** BOQ items from every calculator in the estimate. */
export function calcItems(d: ProjectData): WorkItem[] {
  return (d.calcs ?? []).flatMap((c) => (CALCS[c.kind] ? CALCS[c.kind].build(c, d).items : []));
}
