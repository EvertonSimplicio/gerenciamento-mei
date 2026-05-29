-- Execute este SQL no Supabase Dashboard > SQL Editor

create table notes (
  user_id uuid primary key references public.users(id) on delete cascade,
  content text default ''
);

alter table notes enable row level security;

create policy "Users can view own notes"
  on notes for select using (auth.uid() = user_id);

create policy "Users can insert own notes"
  on notes for insert with check (auth.uid() = user_id);

create policy "Users can update own notes"
  on notes for update using (auth.uid() = user_id);
