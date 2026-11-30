"use client";

import RecordsPage from "@/components/records-page";

export default function OwnersPage() {
  return (
    <RecordsPage
      table="owners"
      title="Owners"
      noun="Owner"
      lead="Project owners and clients. Pick an owner when you make a BOQ estimate."
      fields={[
        { key: "name", label: "Name", required: true, inTable: true, aliases: ["owner", "owner name", "client", "client name", "full name"] },
        { key: "phone", label: "Phone", type: "tel", inTable: true, aliases: ["mobile", "contact number", "phone number", "contact"] },
        { key: "email", label: "Email", type: "email", inTable: true },
        { key: "address", label: "Address", inTable: true, aliases: ["location"] },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
    />
  );
}
