const PESO = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
export const money = (n: number | null | undefined) => PESO.format(n || 0);
export const fx = (n: number | null | undefined, d = 2) => (n || 0).toLocaleString("en-PH", { maximumFractionDigits: d });
export const dateText = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" }) : "";
export const longDate = (d = new Date()) => d.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
export const cleanFileName = (s: string, fallback = "BOQ") => s.replace(/[^\w\- ]+/g, "").trim() || fallback;

/** Supabase errors as plain sentences. */
export function errorText(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/Failed to fetch|NetworkError/i.test(msg)) return "Could not reach the database. Check your internet connection.";
  if (/JWT|not authenticated|permission denied|row-level security/i.test(msg)) return "Your login has expired. Sign in again.";
  if (/duplicate key.*code/i.test(msg)) return "That code is already used by another material.";
  const col = msg.match(/Could not find the '(\w+)' column of '(\w+)'/);
  if (col) return `The database is missing the "${col[1]}" column on ${col[2]}. Run the latest update file from the supabase folder in Supabase → SQL Editor.`;
  return msg;
}
