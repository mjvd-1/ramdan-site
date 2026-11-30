import type { Metadata } from "next";
import { Suspense } from "react";
import LoginForm from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <img src="/brand/wordmark-dark.png" alt="Ramdan Builders Corporation" className="on-light mx-auto mb-3 h-auto w-56" />
        <img src="/brand/wordmark-light.png" alt="Ramdan Builders Corporation" className="on-dark mx-auto mb-3 h-auto w-56" />
        <p className="mb-8 text-center text-sm italic tracking-[0.08em] text-accent">Building Stories. Creating Legacies.</p>
        <Suspense fallback={<div className="card h-72" />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
