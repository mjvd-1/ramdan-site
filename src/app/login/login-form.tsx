"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isConfigured, supabase } from "@/lib/supabase/client";

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!isConfigured) {
    return (
      <div className="card p-6 text-sm">
        <h1 className="mb-2 text-lg font-bold">Almost ready</h1>
        <p className="text-muted">
          The site is not connected to its database yet. Add your Supabase address and key to the file{" "}
          <code className="rounded bg-soft px-1">.env.local</code> (see <code className="rounded bg-soft px-1">SETUP.md</code>), then restart the site.
        </p>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      setError(/invalid/i.test(error.message) ? "Wrong email or password." : error.message);
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      <div>
        <h1 className="text-lg font-bold">Welcome back</h1>
        <p className="text-sm text-muted">Sign in to your team account.</p>
      </div>
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label htmlFor="password" className="label">Password</label>
        <input id="password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
      <button className="btn btn-primary w-full py-2.5" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <p className="text-xs text-muted">No account? Ask your administrator to add you.</p>
    </form>
  );
}
