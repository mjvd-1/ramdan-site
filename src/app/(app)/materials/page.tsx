"use client";

import { useEffect, useRef, useState } from "react";
import { Store } from "lucide-react";
import RecordsPage, { makeCode, type Row } from "@/components/records-page";
import SupplierPrices, { type MaterialLite } from "@/components/supplier-prices";
import { money } from "@/lib/format";
import { REQUIRED_CODES } from "@/lib/boq";
import { supabase } from "@/lib/supabase/client";

export default function MaterialsPage() {
  const [suppliers, setSuppliers] = useState<{ value: string; label: string }[] | null>(null);
  const [pricesFor, setPricesFor] = useState<MaterialLite | null>(null);
  const reload = useRef<() => void>(() => {});

  useEffect(() => {
    supabase().from("suppliers").select("id,name").order("name")
      .then(({ data }) => setSuppliers((data ?? []).map((s) => ({ value: s.id as string, label: s.name as string }))));
  }, []);

  if (!suppliers) return null;

  const offerPrices = (r: Row) => ((r.material_prices as { price: number }[] | undefined) ?? []).map((o) => Number(o.price));

  return (
    <>
    <RecordsPage
      table="materials"
      title="Material database"
      noun="Material"
      lead="Your price list. Each material has a main price, and the store button on each row adds other suppliers' prices. In an estimate you choose which supplier to use."
      uniqueKey="code"
      makeKey={makeCode}
      orderBy="name"
      centerColumns
      select="*, material_prices(price)"
      fallbackSelect="*"
      extraColumns={[{
        label: "Other suppliers",
        render: (r) => {
          const p = offerPrices(r);
          if (!p.length) return <span className="text-faint">None</span>;
          return <span>{p.length} · from <b>{money(Math.min(...p))}</b></span>;
        },
      }]}
      rowActions={(r, load) => (
        <button className="btn btn-quiet px-2" title="Supplier prices" aria-label={`Supplier prices for ${String(r.name)}`}
          onClick={() => { reload.current = load; setPricesFor({ id: r.id, name: String(r.name), unit: String(r.unit), price: Number(r.price), supplier_id: (r.supplier_id as string) ?? null }); }}>
          <Store size={15} />
        </button>
      )}
      fields={[
        { key: "name", label: "Name", required: true, inTable: true, aliases: ["material", "material name", "description", "item"] },
        { key: "unit", label: "Unit", type: "choice", emptyLabel: "Choose a unit", manageable: true, required: true, inTable: true, aliases: ["uom", "unit of measure"] },
        { key: "price", label: "Main price", type: "money", required: true, inTable: true, aliases: ["price", "unit price", "cost", "unit cost", "amount"] },
        { key: "labor_pct", label: "Labor %", type: "percent", inTable: true, aliases: ["labor", "labor percent", "labor percentage", "labor rate %"],
          help: "Labor as a % of this material's cost, used when an estimate prices labor by percentage. Leave blank to use the estimate's %." },
        { key: "category", label: "Category", type: "choice", emptyLabel: "No category", manageable: true, inTable: true, aliases: ["type", "group"] },
        { key: "supplier_id", label: "Main supplier", type: "select", options: suppliers, inTable: true },
        { key: "code", label: "Code", type: "choice", emptyLabel: "Make one from the name", inTable: true, aliases: ["material code", "sku"],
          choices: (rows, editing) => {
            // Estimator codes no other material uses yet, plus this material's own code.
            const taken = new Set(rows.filter((r) => r.id !== editing.id).map((r) => String(r.code)));
            const own = editing.code ? [String(editing.code)] : [];
            return [...new Set([...own, ...REQUIRED_CODES.filter((c) => !taken.has(c))])].sort();
          },
          help: "The short key the BOQ estimator uses (e.g. cement, chb4). Each code can belong to one material only." },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
    />
    <SupplierPrices material={pricesFor} suppliers={suppliers} onClose={() => setPricesFor(null)} onChanged={() => reload.current()} />
    </>
  );
}
