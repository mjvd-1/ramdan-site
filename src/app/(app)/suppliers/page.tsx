"use client";

import RecordsPage from "@/components/records-page";

export default function SuppliersPage() {
  return (
    <RecordsPage
      table="suppliers"
      title="Suppliers"
      noun="Supplier"
      lead="Where you buy your materials. Link a supplier to each material in the Material database."
      fields={[
        { key: "name", label: "Name", required: true, inTable: true, aliases: ["supplier", "supplier name", "company"] },
        { key: "contact_person", label: "Contact person", inTable: true, aliases: ["contact", "contact name"] },
        { key: "phone", label: "Phone", type: "tel", inTable: true, aliases: ["mobile", "contact number", "phone number"] },
        { key: "email", label: "Email", type: "email", inTable: true },
        { key: "address", label: "Address", inTable: true, aliases: ["location"] },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
    />
  );
}
