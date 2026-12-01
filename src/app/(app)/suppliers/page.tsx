"use client";

import RecordsPage from "@/components/records-page";

export default function SuppliersPage() {
  return (
    <RecordsPage
      table="suppliers"
      title="Supplier Database"
      noun="Supplier"
      lead="Where you buy your materials and what each supplier supplies. Link suppliers to materials in the Material database."
      fields={[
        { key: "name", label: "Name", required: true, inTable: true, aliases: ["supplier", "supplier name", "company"] },
        { key: "contact_person", label: "Contact person", inTable: true, aliases: ["contact", "contact name"] },
        { key: "phone", label: "Phone", type: "tel", inTable: true, aliases: ["mobile", "contact number", "phone number"] },
        { key: "email", label: "Email", type: "email", inTable: true },
        { key: "address", label: "Address", inTable: true, aliases: ["location"] },
        { key: "category", label: "Category", type: "choice", emptyLabel: "No category", manageable: true, inTable: true,
          aliases: ["supplies", "type", "products", "line"],
          help: "What they supply, e.g. Steel, Electrical, Aggregates." },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
    />
  );
}
