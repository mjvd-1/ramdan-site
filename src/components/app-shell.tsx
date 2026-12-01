"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Calculator, Boxes, Truck, Users, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import ThemeSwitch from "@/components/theme-switch";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/estimates", label: "BOQ Estimates", icon: Calculator },
  { href: "/materials", label: "Material database", icon: Boxes },
  { href: "/suppliers", label: "Supplier Database", icon: Truck },
  { href: "/owners", label: "Owners", icon: Users },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
    const { data: sub } = supabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  useEffect(() => setOpen(false), [path]);

  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr] print:block">
      <header className="no-print sticky top-0 z-30 flex items-center gap-3 bg-brand px-4 py-2.5 text-white lg:hidden">
        <button className="rounded p-1 hover:bg-white/10" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close menu" : "Open menu"}>
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
        <img src="/brand/wordmark-light.png" alt="Ramdan Builders Corporation" className="h-6 w-auto" />
      </header>

      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-brand text-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <Link href="/dashboard" className="flex items-center gap-3 px-5 pt-7 pb-9">
          <img src="/brand/mark.png" alt="" className="h-11 w-11 shrink-0" />
          <img src="/brand/wordmark-light.png" alt="Ramdan Builders Corporation" className="h-7 w-auto" />
        </Link>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = path === href || path.startsWith(href + "/");
            return (
              <Link key={href} href={href}
                className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-semibold transition-colors ${on ? "bg-white text-brand" : "text-[#c9d3e8] hover:bg-white/10 hover:text-white"}`}>
                <Icon size={18} /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="px-3 pb-3"><ThemeSwitch /></div>
        <div className="border-t border-white/15 px-5 py-4 text-sm">
          <p className="truncate text-[#9fadc9]" title={email}>{email || "Signed in"}</p>
          <button onClick={signOut} className="mt-2 flex items-center gap-2 font-semibold text-white/90 hover:text-white">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <main className="min-w-0">{children}</main>
    </div>
  );
}
