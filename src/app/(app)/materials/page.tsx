"use client";

import { useEffect, useState } from "react";
import RecordsPage, { makeCode } from "@/components/records-page";
import { REQUIRED_CODES } from "@/lib/boq";
import { supabase } from "@/lib/supabase/client";

export default function MaterialsPage() {
  const [suppliers, setSuppliers] = useState<{ value: string; label: string }[] | null>(null);

  useEffect(() => {
    supabase().from("suppliers").select("id,name").order("name")
      .then(({ data }) => setSuppliers((data ?? []).map((s) => ({ value: s.id as string, label: s.name as string }))));
  }, []);

  if (!suppliers) return null;

  return (
    <RecordsPage
      table="materials"
      title="Material database"
      noun="Material"
      lead="Your price list. The BOQ estimator uses these prices, so a change here applies to every estimate you open next."
      uniqueKey="code"
      makeKey={makeCode}
      orderBy="name"
      centerColumns
      fields={[
        { key: "name", label: "Name", required: true, inTable: true, aliases: ["material", "material name", "description", "item"] },
        { key: "unit", label: "Unit", type: "choice", emptyLabel: "Choose a unit", required: true, inTable: true, aliases: ["uom", "unit of measure"] },
        { key: "price", label: "Price", type: "money", required: true, inTable: true, aliases: ["unit price", "cost", "unit cost", "amount"] },
        { key: "category", label: "Category", type: "choice", emptyLabel: "No category", inTable: true, aliases: ["type", "group"] },
        { key: "supplier_id", label: "Supplier", type: "select", options: suppliers, inTable: true },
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
  );
}
