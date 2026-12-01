"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Boxes, Calculator, Truck, Users } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { dateText, errorText, money } from "@/lib/format";
import { STATUSES, statusOf, type ProjectRow } from "@/lib/projects";
import { Loading, Page, PageHeader } from "@/components/ui";

type Stats = { projects: ProjectRow[]; materials: number; suppliers: number; owners: number };

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    (async () => {
      const sb = supabase();
      const count = (t: string) => sb.from(t).select("id", { count: "exact", head: true });
      const [p, m, s, o] = await Promise.all([
        sb.from("projects").select("id,name,status,total,location,updated_at,owners(name)").order("updated_at", { ascending: false }),
        count("materials"), count("suppliers"), count("owners"),
      ]);
      const err = p.error ?? m.error ?? s.error ?? o.error;
      if (err) toast.error(errorText(err));
      setStats({ projects: (p.data ?? []) as unknown as ProjectRow[], materials: m.count ?? 0, suppliers: s.count ?? 0, owners: o.count ?? 0 });
    })();
  }, []);

  if (!stats) return <Page><Loading /></Page>;

  const open = stats.projects.filter((p) => p.status === "estimate" || p.status === "quoted");
  const won = stats.projects.filter((p) => p.status === "won" || p.status === "done");
  const pipeline = open.reduce((s, p) => s + Number(p.total), 0);
  const wonValue = won.reduce((s, p) => s + Number(p.total), 0);
  const byStatus = STATUSES.map((s) => ({ ...s, n: stats.projects.filter((p) => p.status === s.value).length }));

  return (
    <Page>
      <PageHeader title="Dashboard" lead="Where your estimates and price list stand today.">
        <Link href="/estimates" className="btn btn-primary"><Calculator size={16} /> Go to estimates</Link>
      </PageHeader>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Open estimates" value={String(open.length)} note="Estimating or quoted" />
        <Tile label="Value of open estimates" value={money(pipeline)} note="Total of estimating and quoted" />
        <Tile label="Won and completed" value={String(won.length)} note={money(wonValue)} />
        <Tile label="All estimates" value={String(stats.projects.length)} note={byStatus.filter((s) => s.n).map((s) => `${s.n} ${s.label.toLowerCase()}`).join(" · ") || "None yet"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <section className="card min-w-0 overflow-x-auto p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold">Recent estimates</h2>
            <Link href="/estimates" className="text-sm font-semibold text-accent hover:underline">See all</Link>
          </div>
          {!stats.projects.length ? (
            <p className="py-6 text-sm text-muted">No estimates yet. <Link href="/estimates" className="font-semibold text-accent underline">Make your first one</Link>.</p>
          ) : (
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr><th className="th">Project</th><th className="th">Owner</th><th className="th">Status</th><th className="th">Changed</th><th className="th text-right">Total</th></tr></thead>
              <tbody>
                {stats.projects.slice(0, 8).map((p) => {
                  const s = statusOf(p.status);
                  return (
                    <tr key={p.id} className="hover:bg-soft/60">
                      <td className="td font-semibold"><Link href={`/estimates/${p.id}`} className="text-accent hover:underline">{p.name}</Link></td>
                      <td className="td">{p.owners?.name ?? ""}</td>
                      <td className="td"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span></td>
                      <td className="td text-muted">{dateText(p.updated_at)}</td>
                      <td className="td num font-semibold">{money(p.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="space-y-3">
          <Shortcut href="/materials" icon={<Boxes size={20} />} label="Material database" value={`${stats.materials} materials`} />
          <Shortcut href="/suppliers" icon={<Truck size={20} />} label="Supplier Database" value={`${stats.suppliers} suppliers`} />
          <Shortcut href="/owners" icon={<Users size={20} />} label="Owners" value={`${stats.owners} owners`} />
        </section>
      </div>
    </Page>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card border-l-4 border-l-accent p-4">
      <span className="block text-xs font-semibold text-muted">{label}</span>
      <b className="block text-[26px] leading-tight tabular-nums [font-stretch:112%]">{value}</b>
      <span className="text-xs text-muted">{note}</span>
    </div>
  );
}

function Shortcut({ href, icon, label, value }: { href: string; icon: React.ReactNode; label: string; value: string }) {
  return (
    <Link href={href} className="card flex items-center gap-3 p-4 hover:border-accent">
      <span className="grid h-10 w-10 place-items-center rounded-md bg-navy-soft text-accent">{icon}</span>
      <span><b className="block text-sm">{label}</b><span className="text-sm text-muted">{value}</span></span>
    </Link>
  );
}
