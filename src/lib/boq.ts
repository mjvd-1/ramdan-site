// BOQ engine: work items, their material recipes, and every calculation.
// Material prices come from the Material database (table "materials", matched by code).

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
export type ItemType = "vol" | "area" | "len" | "count" | "rent";

export const FIELDS: Record<ItemType, [FieldKey, string, string][]> = {
  vol: [["L", "Length", "m"], ["W", "Width", "m"], ["T", "Depth", "m"], ["N", "Count", "×"]],
  area: [["L", "Length", "m"], ["W", "Width/height", "m"], ["N", "Count", "×"]],
  len: [["L", "Length", "m"], ["N", "Runs", "×"]],
  count: [["N", "Quantity", ""]],
  rent: [["N", "Sets", ""], ["M", "Months", ""]],
};

export type WorkItem = {
  id: string; cat: string; name: string; alias: string; unit: string; type: ItemType;
  m: Record<string, number>; lab: number; eq: number;
  /** true for items added in one estimate (not built in) */
  custom?: boolean;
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
  /** BOQ remarks per item id */
  remarks: Record<string, string>;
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
  return { ...base, ...d, quote: { ...base.quote, ...(d.quote ?? {}) } };
}

/** Built-in items plus this estimate's added items. */
export function itemsOf(d: ProjectData): WorkItem[] {
  return [...ITEMS, ...(d.custom ?? []).map((c): WorkItem => ({ ...c, alias: c.alias ?? "", custom: true }))];
}

export const num = (v: unknown) => { const x = parseFloat(String(v ?? "")); return Number.isFinite(x) ? x : 0; };
const blank = (v: unknown) => v === undefined || v === null || v === "";

export function qtyOf(item: WorkItem, d: ProjectData): number {
  const v = d.qty[item.id];
  if (!v) return 0;
  const n = blank(v.N) ? 1 : num(v.N);
  switch (item.type) {
    case "vol": return blank(v.L) && blank(v.W) && blank(v.T) ? 0 : num(v.L) * num(v.W) * num(v.T) * n;
    case "area": return blank(v.L) && blank(v.W) ? 0 : num(v.L) * num(v.W) * n;
    case "len": return blank(v.L) ? 0 : num(v.L) * n;
    case "count": return num(v.N);
    case "rent": return num(v.N) * num(v.M);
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
export const labRate = (item: WorkItem, d: ProjectData) => d.rates[item.id]?.lab ?? item.lab;
export const eqRate = (item: WorkItem, d: ProjectData) => d.rates[item.id]?.eq ?? item.eq;
export const unitMat = (item: WorkItem, book: PriceBook) =>
  Object.entries(item.m).reduce((s, [code, f]) => s + f * priceOf(code, book), 0);

export type Line = { q: number; mat: number; lab: number; eq: number; total: number };
export function line(item: WorkItem, d: ProjectData, book: PriceBook): Line {
  const q = qtyOf(item, d);
  const mat = q * unitMat(item, book), lab = q * labRate(item, d), eq = q * eqRate(item, d);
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
