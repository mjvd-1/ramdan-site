export const STATUSES = [
  { value: "estimate", label: "Estimating", cls: "bg-soft text-ink" },
  { value: "quoted", label: "Quoted", cls: "bg-navy-soft text-navy" },
  { value: "won", label: "Won", cls: "bg-[#e3f1e8] text-good" },
  { value: "lost", label: "Lost", cls: "bg-[#fbe9e2] text-warn" },
  { value: "done", label: "Completed", cls: "bg-[#ececec] text-muted" },
] as const;

export const statusOf = (v: string) => STATUSES.find((s) => s.value === v) ?? STATUSES[0];

export type ProjectRow = {
  id: string;
  name: string;
  owner_id: string | null;
  location: string | null;
  status: string;
  total: number;
  data: unknown;
  created_at: string;
  updated_at: string;
  owners?: { name: string } | null;
};
