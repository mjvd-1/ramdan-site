"use client";

import { useEffect, useState } from "react";
import RecordsPage, { makeCode } from "@/components/records-page";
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
        { key: "unit", label: "Unit", required: true, inTable: true, aliases: ["uom", "unit of measure"] },
        { key: "price", label: "Price", type: "money", required: true, inTable: true, aliases: ["unit price", "cost", "unit cost", "amount"] },
        { key: "category", label: "Category", inTable: true, aliases: ["type", "group"] },
        { key: "supplier_id", label: "Supplier", type: "select", options: suppliers, inTable: true },
        { key: "code", label: "Code", inTable: true, aliases: ["material code", "sku"],
          help: "Short key the BOQ estimator uses (e.g. cement, chb4). Leave empty for new materials and one is made from the name." },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
    />
  );
}
