-- Ramdan Builders: labor percentage on each material
-- Used when an estimate prices labor as a percentage of materials.
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.
alter table public.materials add column if not exists labor_pct numeric(6,2) check (labor_pct >= 0);
