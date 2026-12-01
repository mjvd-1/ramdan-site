// BOQ engine: work items, their material recipes, and every calculation.
// Material prices come from the Material database (table "materials", matched by code).

import { calcItems, type Calc } from "./calcs";
export type { Calc } from "./calcs";

/** One supplier's price for a material. */
export type Offer = { id: string; supplier_id: string; supplier: string; price: number };
export type Material = {
  id?: string; code: string; name: string; unit: string; price: number; category?: string | null;
  /** main price and its supplier, from the Material database row */
  basePrice?: number; baseSupplier?: string;
  /** other suppliers' prices */
  offers?: Offer[];
  /** supplier whose price this estimate uses ("" = main price) */
  supplierName?: string;
};
export type PriceBook = Record<string, Material>;

export const CATS: [string, string][] = [
  ["site", "Site preparation"],
  ["conc", "Concrete works"],
  ["mason", "Masonry"],
  ["finish", "Finishes"],
  ["roof", "Roofing and ceiling"],
  ["dw", "Doors and windows"],
  ["plumb", "Plumbing"],
  ["elec", "Electrical"],
  ["misc", "Equipment and general"],
];
export const CATNAME: Record<string, string> = Object.fromEntries(CATS);

export type FieldKey = "L" | "W" | "T" | "N" | "M";
export type ItemType = "vol" | "area" | "len" | "count" | "rent" | "fixed";

export const FIELDS: Record<ItemType, [FieldKey, string, string][]> = {
  vol: [["L", "Length", "m"], ["W", "Width", "m"], ["T", "Depth", "m"], ["N", "Count", "×"]],
  area: [["L", "Length", "m"], ["W", "Width/height", "m"], ["N", "Count", "×"]],
  len: [["L", "Length", "m"], ["N", "Runs", "×"]],
  count: [["N", "Quantity", ""]],
  rent: [["N", "Sets", ""], ["M", "Months", ""]],
  fixed: [],
};

export type WorkItem = {
  id: string; cat: string; name: string; alias: string; unit: string; type: ItemType;
  m: Record<string, number>; lab: number; eq: number;
  /** true for items added in one estimate (not built in) */
  custom?: boolean;
  /** quantity worked out by a calculator (e.g. a footing), not typed in */
  fixedQty?: number;
  /** id of the footing this item comes from */
  derived?: string;
};

/** An item added to one estimate: same shape as a built-in work item. */
export type CustomItem = Omit<WorkItem, "custom" | "alias"> & { alias?: string };

/** How an added item's quantity is measured. */
export const MEASURES: { type: ItemType; label: string; example: string }[] = [
  { type: "vol", label: "Length × Width × Depth", example: "volume, e.g. m³ of concrete" },
  { type: "area", label: "Length × Width", example: "area, e.g. m² of wall or floor" },
  { type: "len", label: "Length only", example: "running length, e.g. lm of pipe" },
  { type: "count", label: "Plain number", example: "pieces, sets, lots, bags" },
  { type: "rent", label: "Sets × Months", example: "rentals" },
];

const CONC = { cement: 9, sand: 0.5, gravel: 1.0 }; // class A (1:2:4) per m³
const it = (id: string, cat: string, name: string, alias: string, unit: string, type: ItemType, m: Record<string, number>, lab: number, eq: number): WorkItem =>
  ({ id, cat, name, alias, unit, type, m, lab, eq });

export const ITEMS: WorkItem[] = [
  it("clear", "site", "Clearing and grubbing", "linis ng lote", "m²", "area", {}, 35, 10),
  it("layout", "site", "Layout and staking", "batter board", "m²", "area", { lumber: 0.6, nails: 0.02 }, 25, 0),
  it("excav", "site", "Excavation", "hukay", "m³", "vol", {}, 480, 120),
  it("backfill", "site", "Backfill and compaction", "tambak", "m³", "vol", { fill: 1.25 }, 280, 150),
  it("bedding", "site", "Gravel bedding", "graba", "m³", "vol", { gravel: 1.15 }, 300, 50),

  it("footing", "conc", "Footings", "pundasyon", "m³", "vol", { ...CONC, rsb12: 10, wire: 1.5 }, 1900, 250),
  it("column", "conc", "Columns", "poste haligi", "m³", "vol", { ...CONC, rsb16: 14, rsb10: 6, wire: 2 }, 2400, 250),
  it("beam", "conc", "Beams", "biga", "m³", "vol", { ...CONC, rsb16: 12, rsb10: 7, wire: 2 }, 2400, 250),
  it("sog", "conc", "Slab on grade", "sahig buhos", "m³", "vol", { ...CONC, rsb10: 6, wire: 1 }, 1500, 250),
  it("slab", "conc", "Suspended slab", "buhos second floor", "m³", "vol", { ...CONC, rsb12: 10, rsb10: 8, wire: 2 }, 2200, 400),
  it("stairs", "conc", "Stairs", "hagdan", "m³", "vol", { ...CONC, rsb12: 12, rsb10: 6, wire: 2 }, 2800, 250),
  it("forms", "conc", "Formworks", "porma", "m²", "area", { ply: 0.35, lumber: 7, nails: 0.25 }, 350, 0),

  it("chb4", "mason", 'CHB wall 4"', "pader hollow block", "m²", "area", { chb4: 12.5, cement: 0.55, sand: 0.045, rsb10: 0.9, wire: 0.06 }, 290, 0),
  it("chb6", "mason", 'CHB wall 6"', "pader hollow block", "m²", "area", { chb6: 12.5, cement: 0.75, sand: 0.06, rsb10: 0.9, wire: 0.06 }, 330, 0),
  it("plaster", "mason", "Plastering", "palitada", "m²", "area", { cement: 0.24, sand: 0.026 }, 230, 0),
  it("waterpr", "mason", "Waterproofing", "waterproof", "m²", "area", { waterproof: 0.12 }, 120, 0),

  it("ftile", "finish", "Floor tiles 60×60", "sahig tiles", "m²", "area", { tile60: 2.9, adhesive: 0.22, grout: 0.3 }, 420, 0),
  it("wtile", "finish", "Wall tiles 30×30", "tiles banyo", "m²", "area", { tile30: 11.5, adhesive: 0.25, grout: 0.3 }, 450, 0),
  it("skim", "finish", "Skimcoat", "masilya", "m²", "area", { skim: 0.12 }, 90, 0),
  it("paint", "finish", "Painting, walls", "pintura", "m²", "area", { primer: 0.04, paint: 0.07 }, 130, 0),
  it("paintw", "finish", "Painting, wood and metal", "pintura enamel", "m²", "area", { enamel: 0.08 }, 150, 0),

  it("rframe", "roof", "Roof framing", "kilo purlins", "m²", "area", { purlin: 0.42, screw: 0.02 }, 280, 30),
  it("rsheet", "roof", "Roof sheets", "bubong yero", "m²", "area", { roofsheet: 1.12, screw: 0.06 }, 180, 0),
  it("gutter", "roof", "Gutter and flashing", "alulod", "lm", "len", { gutter: 1.05 }, 150, 0),
  it("ceiling", "roof", "Ceiling, gypsum board", "kisame", "m²", "area", { gypsum: 0.36, furring: 1.2, screw: 0.03 }, 320, 0),

  it("door", "dw", "Doors", "pinto", "set", "count", { door: 1 }, 1200, 0),
  it("window", "dw", "Windows, aluminum", "bintana", "m²", "area", { window: 1 }, 450, 0),

  it("wline", "plumb", "Water line, per fixture", "tubo tubig", "fixture", "count", { ppr: 3, fittings: 1 }, 900, 0),
  it("sline", "plumb", "Sanitary line", "tubo poso negro", "lm", "len", { pvc4: 0.36, fittings: 0.15 }, 220, 0),
  it("wc", "plumb", "Water closet", "inidoro kubeta", "set", "count", { wc: 1 }, 1500, 0),
  it("lav", "plumb", "Lavatory", "lababo", "set", "count", { lav: 1 }, 1200, 0),
  it("shower", "plumb", "Shower", "paliguan", "set", "count", { shower: 1 }, 800, 0),
  it("septic", "plumb", "Septic tank", "poso negro", "unit", "count", { chb6: 220, cement: 30, sand: 1.6, gravel: 1.2, rsb10: 25, wire: 3 }, 18000, 0),

  it("outlet", "elec", "Convenience outlets", "saksakan", "set", "count", { outlet: 1, conduit: 2 }, 350, 0),
  it("switch", "elec", "Switches", "switch kuryente", "set", "count", { switch: 1, conduit: 2 }, 300, 0),
  it("light", "elec", "Light fixtures", "ilaw", "set", "count", { light: 1, conduit: 1.5 }, 300, 0),
  it("wiring", "elec", "Wiring runs", "kable kuryente", "lm", "len", { thhn: 0.0135, conduit: 0.34 }, 45, 0),
  it("panel", "elec", "Panel board", "breaker", "set", "count", { panel: 1 }, 2500, 0),

  it("scaffold", "misc", "Scaffolding rental", "plantsa", "set·mo", "rent", {}, 0, 1800),
  it("mixer", "misc", "Concrete mixer rental", "mixer", "day", "count", {}, 0, 1500),
  it("mobil", "misc", "Mobilization and demobilization", "hakot", "lot", "count", {}, 5000, 15000),
  it("temp", "misc", "Temporary facilities", "bodega barracks", "lot", "count", { lumber: 150, ply: 6, nails: 5 }, 8000, 0),
  it("clean", "misc", "Final cleanup and hauling", "linis", "lot", "count", {}, 6000, 4000),
];
export const ITEM: Record<string, WorkItem> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** Every material code the work items need. */
export const REQUIRED_CODES = [...new Set(ITEMS.flatMap((i) => Object.keys(i.m)))];

export const BREAKERS = [15, 20, 30, 40, 50, 60, 70, 80, 100, 125, 150, 175, 200, 225, 250];

export type CrewRow = { role: string; count: number; rate: number };
export type LoadRow = { name: string; va: number; qty: number };
export type ProjectData = {
  qty: Record<string, Partial<Record<FieldKey, string>>>;
  rates: Record<string, { lab?: number; eq?: number }>;
  /** items added to this estimate */
  custom: CustomItem[];
  /** how labor is priced: per-unit rates, or a percentage of each item's material cost */
  labor: LaborSetting;
  /** BOQ remarks per item id */
  remarks: Record<string, string>;
  /** footings worked out with the footing calculator */
  footings: Footing[];
  /** columns, beams, slabs, walls, tiles, roofs and stairs worked out with calculators */
  calcs: Calc[];
  /** material code → chosen offer id; missing or "" means the main price */
  supplierPick: Record<string, string>;
  crew: CrewRow[];
  loads: LoadRow[];
  lightVA: number;
  outletVA: number;
  quote: { preparedBy: string; contingency: number; markup: number; vat: boolean; validity: number; notes: string };
};

export function newProjectData(): ProjectData {
  return {
    qty: {},
    rates: {},
    custom: [],
    remarks: {},
    labor: { mode: "rates", pct: 40, bySection: {}, byItem: {} },
    footings: [],
    calcs: [],
    supplierPick: {},
    crew: [
      { role: "Foreman", count: 1, rate: 1200 },
      { role: "Skilled worker (mason, carpenter)", count: 3, rate: 850 },
      { role: "Laborer", count: 4, rate: 650 },
    ],
    loads: [
      { name: "Air conditioner, 1 HP", va: 1100, qty: 0 },
      { name: "Water heater", va: 3500, qty: 0 },
      { name: "Electric range", va: 3000, qty: 0 },
    ],
    lightVA: 60,
    outletVA: 180,
    quote: {
      preparedBy: "",
      contingency: 5,
      markup: 15,
      vat: false,
      validity: 30,
      notes: "Price is based on the plans and measurements given. Changes in scope will be billed separately.",
    },
  };
}

/** Fill in anything missing from older saved projects. */
export function normalize(raw: unknown): ProjectData {
  const base = newProjectData();
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<ProjectData>;
  return {
    ...base, ...d,
    quote: { ...base.quote, ...(d.quote ?? {}) },
    labor: { ...base.labor, ...(d.labor ?? {}), bySection: { ...(d.labor?.bySection ?? {}) }, byItem: { ...(d.labor?.byItem ?? {}) } },
  };
}

/** Built-in items plus this estimate's added items. */
export function itemsOf(d: ProjectData): WorkItem[] {
  return [
    ...ITEMS,
    ...(d.custom ?? []).map((c): WorkItem => ({ ...c, alias: c.alias ?? "", custom: true })),
    ...footingItems(d),
    ...calcItems(d),
  ];
}

export const num = (v: unknown) => { const x = parseFloat(String(v ?? "")); return Number.isFinite(x) ? x : 0; };
const blank = (v: unknown) => v === undefined || v === null || v === "";

export function qtyOf(item: WorkItem, d: ProjectData): number {
  if (item.fixedQty !== undefined) return item.fixedQty;
  const v = d.qty[item.id];
  if (!v) return 0;
  const n = blank(v.N) ? 1 : num(v.N);
  switch (item.type) {
    case "vol": return blank(v.L) && blank(v.W) && blank(v.T) ? 0 : num(v.L) * num(v.W) * num(v.T) * n;
    case "area": return blank(v.L) && blank(v.W) ? 0 : num(v.L) * num(v.W) * n;
    case "len": return blank(v.L) ? 0 : num(v.L) * n;
    case "count": return num(v.N);
    case "rent": return num(v.N) * num(v.M);
    case "fixed": return 0;
  }
}

export const priceOf = (code: string, book: PriceBook) => book[code]?.price ?? 0;

/** The price book this estimate uses: each material at its picked supplier's price (or the main price). */
export function applyPicks(book: PriceBook, d: ProjectData): PriceBook {
  const out: PriceBook = {};
  for (const [code, m] of Object.entries(book)) {
    const base = m.basePrice ?? m.price;
    const offer = m.offers?.find((o) => o.id === d.supplierPick[code]);
    out[code] = offer
      ? { ...m, basePrice: base, price: offer.price, supplierName: offer.supplier }
      : { ...m, basePrice: base, price: base, supplierName: m.baseSupplier ?? "" };
  }
  return out;
}

/** The cheapest choice for a material: an offer id, or "" when the main price is lowest. */
export function cheapestPick(m: Material): string {
  const base = m.basePrice ?? m.price;
  const best = (m.offers ?? []).reduce<Offer | null>((b, o) => (o.price < (b?.price ?? base) ? o : b), null);
  return best ? best.id : "";
}
/** Labor per unit from the rates (built-in, calculator, or edited in the Labor rates tab). */
export const baseLabRate = (item: WorkItem, d: ProjectData) => d.rates[item.id]?.lab ?? item.lab;

export type LaborSetting = {
  mode: "rates" | "percent"; pct: number;
  bySection: Record<string, number | undefined>;
  /**
   * labor % per work item, then per material code, set in this estimate's Labor rates tab.
   * The key "*" is the % for every material in that work item that has no % of its own.
   */
  byItem?: Record<string, Record<string, number | undefined>>;
};

/** Labor percentage that applies to a section in percentage mode. */
export const laborPct = (d: ProjectData, cat: string) => {
  const own = d.labor?.bySection?.[cat];
  return own === undefined || own === null || Number.isNaN(own) ? num(d.labor?.pct) : num(own);
};

const isPct = (v: unknown): v is number => v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v));

/**
 * Labor % for one material inside one work item: that material's % in this work, else the work's
 * "all materials" %, else the section %, else the estimate's default.
 */
export const materialLaborPct = (code: string, d: ProjectData, item: Pick<WorkItem, "id" | "cat">) => {
  const own = d.labor?.byItem?.[item.id];
  if (isPct(own?.[code])) return Number(own[code]);
  if (isPct(own?.["*"])) return Number(own["*"]);
  return laborPct(d, item.cat);
};

/**
 * Labor per unit actually used. In percentage mode it is the sum, over the item's materials, of
 * (amount per unit × price × that material's labor %). Labor-only items (no materials) keep their
 * per-unit rate. Pass the price book to apply percentage mode.
 */
export function labRate(item: WorkItem, d: ProjectData, book?: PriceBook): number {
  if (book && d.labor?.mode === "percent" && unitMat(item, book) > 0) {
    return Object.entries(item.m).reduce((t, [code, f]) => t + (f * priceOf(code, book) * materialLaborPct(code, d, item)) / 100, 0);
  }
  return baseLabRate(item, d);
}
export const eqRate = (item: WorkItem, d: ProjectData) => d.rates[item.id]?.eq ?? item.eq;
export const unitMat = (item: WorkItem, book: PriceBook) =>
  Object.entries(item.m).reduce((s, [code, f]) => s + f * priceOf(code, book), 0);

export type Line = { q: number; mat: number; lab: number; eq: number; total: number };
export function line(item: WorkItem, d: ProjectData, book: PriceBook): Line {
  const q = qtyOf(item, d);
  const mat = q * unitMat(item, book), lab = q * labRate(item, d, book), eq = q * eqRate(item, d);
  return { q, mat, lab, eq, total: mat + lab + eq };
}

export type CatTotals = { mat: number; lab: number; eq: number; total: number };
export type Summary = {
  mat: number; lab: number; eq: number; direct: number; contingency: number; markup: number;
  sub: number; vat: number; total: number; cats: Record<string, CatTotals>;
};
export function summarize(d: ProjectData, book: PriceBook): Summary {
  let mat = 0, lab = 0, eq = 0;
  const cats: Record<string, CatTotals> = {};
  for (const item of itemsOf(d)) {
    const l = line(item, d, book);
    mat += l.mat; lab += l.lab; eq += l.eq;
    const c = (cats[item.cat] ??= { mat: 0, lab: 0, eq: 0, total: 0 });
    c.mat += l.mat; c.lab += l.lab; c.eq += l.eq; c.total += l.total;
  }
  const direct = mat + lab + eq;
  const contingency = (direct * num(d.quote.contingency)) / 100;
  const markup = ((direct + contingency) * num(d.quote.markup)) / 100;
  const sub = direct + contingency + markup;
  const vat = d.quote.vat ? sub * 0.12 : 0;
  return { mat, lab, eq, direct, contingency, markup, sub, vat, total: sub + vat, cats };
}

export type BoqRow =
  | { head: string; letter: string; name: string; cat: string }
  | { no: string; item: WorkItem; l: Line };

/** Bill of quantities rows: lettered sections (A, B, C…) with numbered items (A.1, A.2…); only items that have a quantity. */
export function boqRows(d: ProjectData, book: PriceBook): BoqRow[] {
  const rows: BoqRow[] = [];
  let si = 0;
  CATS.forEach(([c, n]) => {
    const its = itemsOf(d).filter((i) => i.cat === c).map((i) => [i, line(i, d, book)] as const).filter(([, l]) => l.q);
    if (!its.length) return;
    const letter = String.fromCharCode(65 + si++);
    rows.push({ head: `${letter}. ${n}`, letter, name: n, cat: c });
    its.forEach(([item, l], ii) => rows.push({ no: `${letter}.${ii + 1}`, item, l }));
  });
  return rows;
}

export const roundUp = (q: number, unit: string) =>
  ["m³", "m²", "lm"].includes(unit) ? Math.ceil(q * 100) / 100 : Math.ceil(q - 1e-9);

/** Bill of materials: code → total quantity needed. */
export function bom(d: ProjectData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of itemsOf(d)) {
    const q = qtyOf(item, d);
    if (!q) continue;
    for (const [code, f] of Object.entries(item.m)) out[code] = (out[code] || 0) + q * f;
  }
  return out;
}

export const crewDaily = (d: ProjectData) => d.crew.reduce((s, c) => s + num(c.count) * num(c.rate), 0);

export function elecLoad(d: ProjectData) {
  const lights = qtyOf(ITEM.light, d), outlets = qtyOf(ITEM.outlet, d);
  const rows: [string, number, number, number][] = [
    [`Lighting (${lights} fixtures)`, num(d.lightVA), lights, lights * num(d.lightVA)],
    [`Convenience outlets (${outlets} sets)`, num(d.outletVA), outlets, outlets * num(d.outletVA)],
    ...d.loads.map((l): [string, number, number, number] => [l.name, num(l.va), num(l.qty), num(l.va) * num(l.qty)]),
  ];
  const va = rows.reduce((t, r) => t + r[3], 0), amps = va / 230, need = amps * 1.25;
  return { rows, va, amps, need, breaker: BREAKERS.find((b) => b >= need) ?? BREAKERS[BREAKERS.length - 1] };
}

/* ------------------------------------------------------------------ */
/* Footing calculator                                                  */
/* ------------------------------------------------------------------ */

export type FootingKind = "isolated" | "wall";
export type MixClass = "AA" | "A" | "B" | "C";

/** Concrete mixes per m³ (40 kg cement bags, m³ sand, m³ gravel). */
export const MIXES: Record<MixClass, { label: string; cement: number; sand: number; gravel: number }> = {
  AA: { label: "Class AA · 12 bags per m³", cement: 12, sand: 0.5, gravel: 1.0 },
  A: { label: "Class A · 9 bags per m³", cement: 9, sand: 0.5, gravel: 1.0 },
  B: { label: "Class B · 7.5 bags per m³", cement: 7.5, sand: 0.5, gravel: 1.0 },
  C: { label: "Class C · 6 bags per m³", cement: 6, sand: 0.5, gravel: 1.0 },
};

export type FootingScope = {
  concrete: boolean; concreteEq: boolean;
  rebar: boolean; rebarEq: boolean;
  forms: boolean; formsEq: boolean;
  excav: boolean; backfill: boolean; bedding: boolean;
};

export type Footing = {
  id: string; mark: string; kind: FootingKind; pcs: number;
  /** metres; for a wall footing L is the run length */
  L: number; W: number; T: number;
  mix: MixClass;
  /** millimetres */
  cover: number; barL: number; spL: number; barW: number; spW: number;
  /** metres: depth of the dig from ground to the bottom of the footing, and gravel bedding thickness */
  depth: number; bedT: number;
  scope: FootingScope;
};

/** Labor and equipment used by the calculator (peso per unit). Forms, excavation, backfill and bedding use the Labor rates tab. */
export const FOOTING_RATES = {
  concLab: 900,      // per m³ poured
  mixer: 250,        // per m³, concrete mixer
  rebarLab: 12,      // per kg cut, bent and tied
  cutter: 2,         // per kg, bar cutter
  saw: 15,           // per m² of forms, circular saw
  wirePerKg: 0.02,   // kg tie wire per kg rebar
  workSpace: 0.3,    // m added on each side of the dig
  stock: 6,          // m, commercial bar length
};

export const BAR_SIZES = [10, 12, 16, 20, 25];
export const barCode = (mm: number) => `rsb${mm}`;
export const kgPerM = (mm: number) => (mm * mm) / 162;

export function newFooting(n = 1): Footing {
  return {
    id: `ft_${Math.random().toString(36).slice(2, 10)}`, mark: `F-${n}`, kind: "isolated", pcs: 1,
    L: 1, W: 1, T: 0.3, mix: "A", cover: 75, barL: 12, spL: 150, barW: 12, spW: 150, depth: 1.2, bedT: 0.1,
    scope: { concrete: true, concreteEq: true, rebar: true, rebarEq: true, forms: true, formsEq: true, excav: false, backfill: false, bedding: false },
  };
}

/** Cutting-list row for `count` bars cut at `cut` m from 6 m stock (splicing bars longer than 6 m with a 40-diameter lap). */
export function cutRow(label: string, bar: number, each: number, pcs: number, cut: number): CutRow {
  const S = FOOTING_RATES.stock, db = bar / 1000, lap = 40 * db;
  const count = Math.max(each, 0) * Math.max(pcs, 0);
  let perStock = 0, buy = 0;
  if (count > 0 && cut > 0 && cut <= S) { perStock = Math.floor(S / cut + 1e-9); buy = Math.ceil(count / perStock); }
  else if (count > 0 && cut > 0) buy = count * Math.ceil((cut - lap) / (S - lap));
  return { label, bar, each, count, cut, perStock, buy, kg: count * cut * kgPerM(bar) };
}

/** Bars that fit across a width at a spacing, inside the cover on both sides. */
export const barsAcross = (span: number, coverM: number, spacingMm: number) =>
  span - 2 * coverM > 0 ? Math.floor((span - 2 * coverM) / (Math.max(spacingMm, 1) / 1000) + 1e-9) + 1 : 0;

export type CutRow = {
  label: string; bar: number;
  /** bars per footing and in total */
  each: number; count: number;
  /** cut length in m (includes 90° hooks of 12 bar diameters at both ends) */
  cut: number;
  /** cuts per 6 m bar (0 when a bar is longer than 6 m and has to be spliced) */
  perStock: number;
  /** 6 m bars to buy */
  buy: number;
  kg: number;
};

/** Bar cutting list for one footing mark (all pieces). */
export function footingCuts(f: Footing): CutRow[] {
  const c = f.cover / 1000, S = FOOTING_RATES.stock;
  const row = (label: string, bar: number, spacing: number, across: number, run: number): CutRow => {
    const db = bar / 1000, sp = Math.max(spacing, 1) / 1000;
    const each = Math.max(across - 2 * c, 0) > 0 ? Math.floor((across - 2 * c) / sp + 1e-9) + 1 : 0;
    const count = each * Math.max(f.pcs, 0);
    const cut = Math.max(run - 2 * c, 0) + 2 * 12 * db;
    const lap = 40 * db;
    let perStock = 0, buy = 0;
    if (count > 0 && cut <= S) { perStock = Math.floor(S / cut + 1e-9); buy = Math.ceil(count / perStock); }
    else if (count > 0) { buy = count * Math.ceil((cut - lap) / (S - lap)); }
    return { label, bar, each, count, cut, perStock, buy, kg: count * cut * kgPerM(bar) };
  };
  return f.kind === "wall"
    ? [row("Main bars, along the run", f.barL, f.spL, f.W, f.L), row("Cross bars", f.barW, f.spW, f.L, f.W)]
    : [row("Along the length", f.barL, f.spL, f.W, f.L), row("Along the width", f.barW, f.spW, f.L, f.W)];
}

export const footingVolume = (f: Footing) => f.L * f.W * f.T * f.pcs;
export const excavationVolume = (f: Footing) =>
  (f.L + 2 * FOOTING_RATES.workSpace) * (f.W + 2 * FOOTING_RATES.workSpace) * f.depth * f.pcs;

/** BOQ items produced by the footings of an estimate (fixed quantities). */
export function footingItems(d: ProjectData): WorkItem[] {
  const out: WorkItem[] = [];
  const rate = (id: string, k: "lab" | "eq") => d.rates[id]?.[k] ?? ITEM[id][k];
  for (const f of d.footings ?? []) {
    const s = f.scope, R = FOOTING_RATES, mix = MIXES[f.mix];
    const name = `Footing ${f.mark}${f.pcs > 1 ? ` (${f.pcs} pcs)` : ""}`;
    const base = { alias: f.kind === "wall" ? "wall footing" : "isolated footing", derived: f.id, type: "fixed" as const };
    const vol = footingVolume(f);

    if (s.concrete && vol > 0)
      out.push({ ...base, id: `${f.id}-conc`, cat: "conc", name: `${name}: concrete, Class ${f.mix}`, unit: "m³", fixedQty: vol,
        m: { cement: mix.cement, sand: mix.sand, gravel: mix.gravel }, lab: R.concLab, eq: s.concreteEq ? R.mixer : 0 });

    if (s.rebar) {
      const cuts = footingCuts(f);
      const kg = cuts.reduce((t, c) => t + c.kg, 0);
      if (kg > 0) {
        const m: Record<string, number> = {};
        for (const c of cuts) m[barCode(c.bar)] = (m[barCode(c.bar)] ?? 0) + c.buy / kg;
        m.wire = R.wirePerKg;
        out.push({ ...base, id: `${f.id}-rebar`, cat: "conc", name: `${name}: rebar`, unit: "kg", fixedQty: kg,
          m, lab: R.rebarLab, eq: s.rebarEq ? R.cutter : 0 });
      }
    }

    const formArea = 2 * (f.L + f.W) * f.T * f.pcs;
    if (s.forms && formArea > 0)
      out.push({ ...base, id: `${f.id}-forms`, cat: "conc", name: `${name}: formworks`, unit: "m²", fixedQty: formArea,
        m: { ...ITEM.forms.m }, lab: rate("forms", "lab"), eq: s.formsEq ? R.saw : 0 });

    const exVol = excavationVolume(f);
    const bedVol = f.L * f.W * f.bedT * f.pcs;
    if (s.excav && exVol > 0)
      out.push({ ...base, id: `${f.id}-excav`, cat: "site", name: `${name}: excavation`, unit: "m³", fixedQty: exVol,
        m: {}, lab: rate("excav", "lab"), eq: rate("excav", "eq") });
    if (s.bedding && bedVol > 0)
      out.push({ ...base, id: `${f.id}-bed`, cat: "site", name: `${name}: gravel bedding`, unit: "m³", fixedQty: bedVol,
        m: { ...ITEM.bedding.m }, lab: rate("bedding", "lab"), eq: rate("bedding", "eq") });
    if (s.backfill) {
      const back = Math.max(exVol - vol - (s.bedding ? bedVol : 0), 0);
      if (back > 0)
        out.push({ ...base, id: `${f.id}-back`, cat: "site", name: `${name}: backfill (excavated soil)`, unit: "m³", fixedQty: back,
          m: {}, lab: rate("backfill", "lab"), eq: rate("backfill", "eq") });
    }
  }
  return out;
}
