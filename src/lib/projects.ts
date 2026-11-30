export const STATUSES = [
  { value: "estimate", label: "Estimating", cls: "bg-soft text-ink" },
  { value: "quoted", label: "Quoted", cls: "bg-navy-soft text-accent" },
  { value: "won", label: "Won", cls: "bg-good-soft text-good" },
  { value: "lost", label: "Lost", cls: "bg-warn-soft text-warn" },
  { value: "done", label: "Completed", cls: "bg-done-soft text-muted" },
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
