import {
  CATNAME, CATS, itemsOf, bom, boqRows, crewDaily, elecLoad, eqRate, labRate, num, qtyOf, roundUp, summarize, unitMat,
  type PriceBook, type ProjectData,
} from "./boq";
import { cleanFileName, longDate } from "./format";
import { downloadFile } from "./csv";

type Meta = { name: string; owner: string; location: string };
type Cell = string | number | null;

/** Builds the full estimate workbook (7 sheets) and downloads it. */
export async function exportEstimateXlsx(meta: Meta, d: ProjectData, book: PriceBook) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Ramdan Builders Corporation";
  const s = summarize(d, book), q = d.quote;
  const r2 = (v: number) => Math.round((v || 0) * 100) / 100;

  function sheet(name: string, title: string, header: string[], rows: Cell[][], widths: number[], moneyCols: number[] = []) {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 8 }] });
    ws.columns = widths.map((w) => ({ width: w }));
    ws.addRow(["Ramdan Builders Corporation"]).font = { bold: true, size: 14, color: { argb: "FF0C1937" } };
    ws.addRow([title]).font = { bold: true, size: 12 };
    ws.addRow(["Project", meta.name || "Untitled project"]);
    ws.addRow(["Owner", meta.owner]);
    ws.addRow(["Location", meta.location]);
    ws.addRow(["Date", longDate()]);
    ws.addRow([]);
    const h = ws.addRow(header);
    h.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0C1937" } };
    });
    for (const r of rows) {
      const row = ws.addRow(r);
      if ((typeof r[0] === "string" && /^[A-Z]\. |^\d+\. |^TOTAL|^Direct cost|^Crew cost|^Total/.test(r[0])) || (typeof r[1] === "string" && / total$|^Direct cost|^TOTAL/.test(r[1]))) row.font = { bold: true };
    }
    for (const c of moneyCols) ws.getColumn(c).numFmt = "#,##0.00";
    return ws;
  }

  sheet("Summary", "Project summary", ["Scope of work", "Materials", "Labor", "Equipment", "Amount"], [
    ...CATS.filter(([c]) => s.cats[c]?.total > 0).map(([c, n]): Cell[] => [n, r2(s.cats[c].mat), r2(s.cats[c].lab), r2(s.cats[c].eq), r2(s.cats[c].total)]),
    ["Direct cost", r2(s.mat), r2(s.lab), r2(s.eq), r2(s.direct)], [],
    [`Contingency (${num(q.contingency)}%)`, null, null, null, r2(s.contingency)],
    [`Overhead and profit (${num(q.markup)}%)`, null, null, null, r2(s.markup)],
    ["VAT (12%)", null, null, null, r2(s.vat)],
    ["TOTAL PROJECT COST", null, null, null, r2(s.total)],
  ], [40, 16, 16, 16, 18], [2, 3, 4, 5]);

  const rows = boqRows(d, book);
  const boq: Cell[][] = [];
  rows.forEach((r, i) => {
    if ("head" in r) { boq.push([r.head]); return; }
    const um = unitMat(r.item, book), ul = labRate(r.item, d, book), ue = eqRate(r.item, d);
    boq.push([r.no, r.item.name, r2(r.l.q), r.item.unit, r2(um), r2(r.l.mat), r2(ul), r2(r.l.lab), r2(ue), r2(r.l.eq), r2(um + ul + ue), r2(r.l.total), d.remarks[r.item.id] ?? ""]);
    const next = rows[i + 1];
    if (!next || "head" in next) {
      const c = s.cats[r.item.cat];
      boq.push([null, `${CATNAME[r.item.cat]} total`, null, null, null, r2(c.mat), null, r2(c.lab), null, r2(c.eq), null, r2(c.total), null]);
    }
  });
  sheet("BOQ", "Bill of quantities", [
    "Item", "Description", "Qty", "Unit",
    "Material unit cost", "Material amount", "Labor unit cost", "Labor amount",
    "Equipment unit cost", "Equipment amount", "Total unit cost", "Total amount", "Remarks",
  ], [
    ...boq,
    [], [null, "Direct cost", null, null, null, r2(s.mat), null, r2(s.lab), null, r2(s.eq), null, r2(s.direct)],
    [null, `Contingency (${num(q.contingency)}%)`, null, null, null, null, null, null, null, null, null, r2(s.contingency)],
    [null, `Overhead and profit (${num(q.markup)}%)`, null, null, null, null, null, null, null, null, null, r2(s.markup)],
    [null, "VAT (12%)", null, null, null, null, null, null, null, null, null, r2(s.vat)],
    [null, "TOTAL PROJECT COST", null, null, null, null, null, null, null, null, null, r2(s.total)],
  ], [8, 36, 9, 8, 13, 14, 13, 14, 13, 14, 13, 15, 28], [3, 5, 6, 7, 8, 9, 10, 11, 12]);

  const b = bom(d);
  let matTotal = 0;
  sheet("Materials", "Bill of materials", ["Material", "Qty", "Unit", "Supplier", "Unit price", "Amount"], [
    ...Object.keys(b).map((code): Cell[] => {
      const m = book[code]; const unit = m?.unit ?? ""; const qq = roundUp(b[code], unit); const p = m?.price ?? 0;
      matTotal += qq * p;
      return [m?.name ?? `${code} (missing from Material database)`, qq, unit, m?.supplierName || "Main price", p, r2(qq * p)];
    }),
    [], ["Total materials (rounded quantities)", null, null, null, null, r2(matTotal)],
  ], [40, 10, 8, 26, 12, 16], [5, 6]);

  const meas: Cell[][] = [];
  for (const it of itemsOf(d)) {
    const qn = qtyOf(it, d); if (!qn) continue;
    const v = d.qty[it.id] ?? {};
    const c = (k: "L" | "W" | "T" | "N" | "M") => (v[k] === undefined || v[k] === "" ? null : num(v[k]));
    meas.push([CATNAME[it.cat], it.name, c("L"), c("W"), c("T"), c("N"), c("M"), r2(qn), it.unit]);
  }
  if (meas.length) sheet("Measurements", "Measurements entered", ["Section", "Item", "Length (m)", "Width/height (m)", "Depth (m)", "Count/qty", "Months", "Quantity", "Unit"], meas, [22, 30, 11, 15, 10, 10, 8, 11, 8]);

  const daily = crewDaily(d), days = daily ? Math.ceil(s.lab / daily) : 0;
  sheet("Manpower", "Manpower and schedule", ["Role", "Headcount", "Day rate", "Per day"], [
    ...d.crew.map((c): Cell[] => [c.role, num(c.count), num(c.rate), num(c.count) * num(c.rate)]),
    ["Crew cost per day", null, null, r2(daily)], [],
    ["Labor in estimate", r2(s.lab)], ["Working days", days], ["Calendar weeks (6-day week)", Math.ceil(days / 6)], [],
    ["Phase", "Working days"],
    ...CATS.map(([c, n]): Cell[] => [n, daily ? Math.ceil((s.cats[c]?.lab || 0) / daily) : 0]).filter((r) => Number(r[1]) > 0),
  ], [36, 14, 12, 14], [3, 4]);

  const e = elecLoad(d);
  sheet("Electrical", "Electrical load", ["Load", "VA each", "Qty", "Total VA"], [
    ...e.rows.map((r): Cell[] => [r[0], r[1], r[2], r2(r[3])]), [],
    ["Total connected load (VA)", r2(e.va)], ["Current at 230 V (A)", r2(e.amps)], ["Design current ×1.25 (A)", r2(e.need)], ["Suggested main breaker (AT)", e.breaker], [],
    ["Estimate only. A licensed electrical engineer must check and sign the final plan."],
  ], [38, 10, 8, 12]);

  sheet("Prices", "Prices used", ["Material / work item", "Unit", "Price or labor", "Equipment"], [
    ...Object.values(book).sort((a, b2) => a.name.localeCompare(b2.name)).map((m): Cell[] => [m.name, m.unit, m.price, null]),
    [], ["Labor and equipment per unit of work"],
    ...itemsOf(d).map((it): Cell[] => [it.custom ? `${it.name} (added)` : it.name, it.unit, labRate(it, d, book), eqRate(it, d)]),
  ], [40, 10, 14, 14], [3, 4]);

  const buf = await wb.xlsx.writeBuffer();
  downloadFile(`${cleanFileName(meta.name)}.xlsx`, buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
