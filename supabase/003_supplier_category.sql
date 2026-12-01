-- Ramdan Builders: what each supplier supplies
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.
alter table public.suppliers add column if not exists category text;
