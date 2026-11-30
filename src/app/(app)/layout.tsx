import { Suspense } from "react";
import AppShell from "@/components/app-shell";

function ShellFallback() {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <div className="hidden bg-brand lg:block" />
      <p className="py-10 text-center text-sm text-muted">Loading…</p>
    </div>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
