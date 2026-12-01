"use client";

import { useEffect, useState } from "react";
import RecordsPage from "@/components/records-page";
import { supabase } from "@/lib/supabase/client";

export default function SuppliersPage() {
  // Category choices: the categories used in the Material database, plus any already given to suppliers.
  const [materialCats, setMaterialCats] = useState<string[] | null>(null);

  useEffect(() => {
    supabase().from("materials").select("category")
      .then(({ data }) => setMaterialCats((data ?? []).map((m) => String(m.category ?? "").trim()).filter(Boolean)));
  }, []);

  if (!materialCats) return null;

  return (
    <RecordsPage
      table="suppliers"
      title="Supplier Database"
      noun="Supplier"
      lead="Where you buy your materials and what each supplier supplies. Link suppliers to materials in the Material database."
      fields={[
        { key: "name", label: "Name", required: true, inTable: true, aliases: ["supplier", "supplier name", "company"] },
        { key: "category", label: "Category", type: "choice", emptyLabel: "No category", inTable: true,
          aliases: ["supplies", "type", "products", "line"],
          help: "What they supply, e.g. Steel, Electrical, Aggregates.",
          choices: (rows) => [...new Set([...materialCats, ...rows.map((r) => String(r.category ?? "").trim())].filter(Boolean))]
            .sort((a, b) => a.localeCompare(b)) },
        { key: "contact_person", label: "Contact person", inTable: true, aliases: ["contact", "contact name"] },
        { key: "phone", label: "Phone", type: "tel", inTable: true, aliases: ["mobile", "contact number", "phone number"] },
        { key: "email", label: "Email", type: "email", inTable: true },
        { key: "address", label: "Address", inTable: true, aliases: ["location"] },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
    />
  );
}
