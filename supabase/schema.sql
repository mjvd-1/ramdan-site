-- Ramdan Builders Corporation: database setup
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a new, empty project.

create extension if not exists pgcrypto;

-- Keeps updated_at current on every change
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Suppliers -------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text,
  phone text,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Owners (clients) ------------------------------------------------------
create table public.owners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Materials (the price list the BOQ estimator uses) ---------------------
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,            -- short key the estimator uses, e.g. "cement"
  name text not null,
  unit text not null,
  price numeric(12,2) not null default 0 check (price >= 0),
  category text,
  supplier_id uuid references public.suppliers(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Estimates (BOQ projects) ----------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Untitled project',
  owner_id uuid references public.owners(id) on delete set null,
  location text,
  status text not null default 'estimate'
    check (status in ('estimate', 'quoted', 'won', 'lost', 'done')),
  total numeric(14,2) not null default 0,
  data jsonb not null default '{}'::jsonb,  -- measurements, rates, crew, quotation terms
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index materials_category_idx on public.materials (category);
create index projects_updated_idx on public.projects (updated_at desc);
create index projects_owner_idx on public.projects (owner_id);

create trigger suppliers_touch before update on public.suppliers for each row execute function public.touch_updated_at();
create trigger owners_touch    before update on public.owners    for each row execute function public.touch_updated_at();
create trigger materials_touch before update on public.materials for each row execute function public.touch_updated_at();
create trigger projects_touch  before update on public.projects  for each row execute function public.touch_updated_at();

-- Security: only signed-in team members can read or change data.
-- Turn OFF public sign-ups in Authentication → Sign In / Providers, and add
-- team members yourself in Authentication → Users.
alter table public.suppliers enable row level security;
alter table public.owners    enable row level security;
alter table public.materials enable row level security;
alter table public.projects  enable row level security;

create policy "team can do everything" on public.suppliers for all to authenticated using (true) with check (true);
create policy "team can do everything" on public.owners    for all to authenticated using (true) with check (true);
create policy "team can do everything" on public.materials for all to authenticated using (true) with check (true);
create policy "team can do everything" on public.projects  for all to authenticated using (true) with check (true);

-- Starter price list (sample figures; edit them in the Material database page).
-- The codes are what the BOQ estimator's work items use, so keep them as they are.
insert into public.materials (code, name, unit, price, category) values
  ('cement',     'Portland cement, 40 kg',              'bag',   265,  'Concrete and masonry'),
  ('sand',       'Washed sand',                         'm³',    1450, 'Aggregates'),
  ('gravel',     'Gravel, 3/4"',                        'm³',    1650, 'Aggregates'),
  ('fill',       'Filling material',                    'm³',    650,  'Aggregates'),
  ('rsb10',      'Rebar 10 mm × 6 m',                   'pc',    215,  'Steel'),
  ('rsb12',      'Rebar 12 mm × 6 m',                   'pc',    315,  'Steel'),
  ('rsb16',      'Rebar 16 mm × 6 m',                   'pc',    560,  'Steel'),
  ('wire',       'Tie wire #16',                        'kg',    95,   'Steel'),
  ('chb4',       'Concrete hollow block 4"',            'pc',    16,   'Concrete and masonry'),
  ('chb6',       'Concrete hollow block 6"',            'pc',    22,   'Concrete and masonry'),
  ('ply',        'Marine plywood 1/2" 4×8',             'pc',    820,  'Lumber and formworks'),
  ('lumber',     'Coco lumber',                         'bd.ft', 32,   'Lumber and formworks'),
  ('nails',      'CW nails, assorted',                  'kg',    90,   'Lumber and formworks'),
  ('tile60',     'Floor tile 60×60',                    'pc',    110,  'Finishes'),
  ('tile30',     'Wall tile 30×30',                     'pc',    28,   'Finishes'),
  ('adhesive',   'Tile adhesive, 25 kg',                'bag',   330,  'Finishes'),
  ('grout',      'Tile grout',                          'kg',    65,   'Finishes'),
  ('skim',       'Skimcoat, 20 kg',                     'bag',   420,  'Finishes'),
  ('primer',     'Concrete primer',                     'gal',   680,  'Paint'),
  ('paint',      'Latex paint',                         'gal',   780,  'Paint'),
  ('enamel',     'Enamel paint (wood/metal)',           'gal',   850,  'Paint'),
  ('gypsum',     'Gypsum board 1/2" 4×8',               'pc',    540,  'Ceiling'),
  ('furring',    'Metal furring',                       'pc',    165,  'Ceiling'),
  ('screw',      'Screws, assorted (box of 100)',       'box',   280,  'Hardware'),
  ('purlin',     'C-purlin 2×4 × 6 m',                  'pc',    1150, 'Roofing'),
  ('roofsheet',  'Long-span roofing, pre-painted',      'm²',    520,  'Roofing'),
  ('gutter',     'Gutter and flashing, pre-painted',    'lm',    380,  'Roofing'),
  ('door',       'Panel door with jamb and lockset',    'set',   6500, 'Doors and windows'),
  ('window',     'Aluminum sliding window',             'm²',    3900, 'Doors and windows'),
  ('ppr',        'PPR pipe 1/2" × 4 m',                 'pc',    330,  'Plumbing'),
  ('pvc4',       'PVC sanitary pipe 4" × 3 m',          'pc',    680,  'Plumbing'),
  ('fittings',   'Pipe fittings, assorted',             'lot',   450,  'Plumbing'),
  ('wc',         'Water closet set',                    'set',   6800, 'Plumbing'),
  ('lav',        'Lavatory set with faucet',            'set',   3600, 'Plumbing'),
  ('shower',     'Shower set',                          'set',   2400, 'Plumbing'),
  ('outlet',     'Convenience outlet set',              'set',   210,  'Electrical'),
  ('switch',     'Switch set',                          'set',   190,  'Electrical'),
  ('light',      'LED light fixture',                   'set',   420,  'Electrical'),
  ('thhn',       'THHN wire 3.5 mm², 150 m',            'roll',  3400, 'Electrical'),
  ('conduit',    'PVC conduit 1/2" × 3 m',              'pc',    75,   'Electrical'),
  ('panel',      'Panel board with breakers',           'set',   4800, 'Electrical'),
  ('waterproof', 'Waterproofing compound',              'gal',   950,  'Finishes');

-- Supplier prices for each material (also in 002_supplier_prices.sql)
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

-- What each supplier supplies (also in 003_supplier_category.sql)
alter table public.suppliers add column if not exists category text;

-- Labor percentage on each material (also in 004_material_labor_pct.sql)
alter table public.materials add column if not exists labor_pct numeric(6,2) check (labor_pct >= 0);
