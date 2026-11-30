-- Ramdan Builders: supplier prices for each material
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.

create table if not exists public.material_prices (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  price numeric(12,2) not null check (price >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (material_id, supplier_id)
);

create index if not exists material_prices_material_idx on public.material_prices (material_id);

drop trigger if exists material_prices_touch on public.material_prices;
create trigger material_prices_touch before update on public.material_prices
  for each row execute function public.touch_updated_at();

alter table public.material_prices enable row level security;

drop policy if exists "team can do everything" on public.material_prices;
create policy "team can do everything" on public.material_prices
  for all to authenticated using (true) with check (true);
