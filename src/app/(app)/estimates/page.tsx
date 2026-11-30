"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { dateText, errorText, money } from "@/lib/format";
import { newProjectData } from "@/lib/boq";
import { STATUSES, statusOf, type ProjectRow } from "@/lib/projects";
import { Empty, Loading, Page, PageHeader, useConfirm } from "@/components/ui";

export default function EstimatesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ProjectRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmUI, confirm] = useConfirm();

  const load = useCallback(async () => {
    const { data, error } = await supabase().from("projects")
      .select("id,name,owner_id,location,status,total,created_at,updated_at,owners(name)")
      .order("updated_at", { ascending: false });
    if (error) { toast.error(errorText(error)); setRows([]); return; }
    setRows(data as unknown as ProjectRow[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const t = query.trim().toLowerCase();
    return (rows ?? []).filter((r) =>
      (!status || r.status === status) &&
      (!t || [r.name, r.location, r.owners?.name].some((v) => (v ?? "").toLowerCase().includes(t))));
  }, [rows, query, status]);

  async function create() {
    setBusy(true);
    const { data, error } = await supabase().from("projects").insert({ name: "Untitled project", data: newProjectData() }).select("id").single();
    setBusy(false);
    if (error) return toast.error(errorText(error));
    router.push(`/estimates/${data.id}`);
  }

  async function duplicate(id: string) {
    const { data: src, error } = await supabase().from("projects").select("name,owner_id,location,data,total").eq("id", id).single();
    if (error) return toast.error(errorText(error));
    const { error: e2 } = await supabase().from("projects").insert({ ...src, name: `${src.name} (copy)`, status: "estimate" });
    if (e2) return toast.error(errorText(e2));
    toast.success("Estimate duplicated");
    load();
  }

  async function remove(r: ProjectRow) {
    if (!(await confirm(`Delete "${r.name}"? This cannot be undone.`, "Delete estimate"))) return;
    const { error } = await supabase().from("projects").delete().eq("id", r.id);
    if (error) return toast.error(errorText(error));
    toast.success("Deleted");
    load();
  }

  return (
    <Page>
      {confirmUI}
      <PageHeader title="BOQ Estimates" lead="Enter measurements, get the bill of quantities, materials, manpower and a client quotation. Prices come from the Material database.">
        <button className="btn btn-primary" onClick={create} disabled={busy}><Plus size={16} /> New estimate</button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative w-full max-w-sm">
          <Search size={16} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input className="input pl-8" placeholder="Search by project, owner or location" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search estimates" />
        </label>
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      {!rows ? <Loading /> : !rows.length ? (
        <Empty title="No estimates yet">
          <button className="btn btn-primary" onClick={create} disabled={busy}><Plus size={16} /> Make your first estimate</button>
        </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="th">Project</th><th className="th">Owner</th><th className="th">Location</th><th className="th">Status</th><th className="th">Last changed</th><th className="th text-right">Total</th><th className="th" /></tr></thead>
            <tbody>
              {shown.map((r) => {
                const s = statusOf(r.status);
                return (
                  <tr key={r.id} className="hover:bg-soft/60">
                    <td className="td font-semibold"><Link href={`/estimates/${r.id}`} className="text-accent hover:underline">{r.name}</Link></td>
                    <td className="td">{r.owners?.name ?? ""}</td>
                    <td className="td">{r.location ?? ""}</td>
                    <td className="td"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span></td>
                    <td className="td text-muted">{dateText(r.updated_at)}</td>
                    <td className="td num font-semibold">{money(r.total)}</td>
                    <td className="td whitespace-nowrap text-right">
                      <button className="btn btn-quiet px-2" onClick={() => duplicate(r.id)} aria-label={`Duplicate ${r.name}`} title="Duplicate"><Copy size={15} /></button>
                      <button className="btn btn-danger px-2" onClick={() => remove(r)} aria-label={`Delete ${r.name}`} title="Delete"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  );
}
