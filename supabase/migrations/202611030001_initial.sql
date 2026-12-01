-- ============================================
-- Schema do Supabase para Gerenciamento MEI
-- Execute este SQL no Supabase Dashboard > SQL Editor
-- ============================================

-- Habilitar extensão para gerar UUIDs (já vem por padrão no Supabase)
-- create extension if exists "uuid-ossp";

-- ============================================
-- Tabela: users
-- ============================================
create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  mei_name text not null default 'Minha MEI Digital',
  cnpj text,
  razao_social text,
  endereco text,
  mei_limit numeric(12,2) default 81000,
  categories jsonb default '{"INCOME":[],"EXPENSE":[]}'::jsonb
);

-- Trigger para criar perfil automaticamente após signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.users (id, name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', 'Empreendedor'),
    new.email
  );
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================
-- Tabela: accounts
-- ============================================
create table accounts (
  id text primary key,
  user_id uuid references public.users(id) on delete cascade not null,
  name text not null,
  balance numeric(12,2) default 0,
  color text default '#3B82F6',
  type text default 'CHECKING'
);

-- ============================================
-- Tabela: transactions
-- ============================================
create table transactions (
  id text primary key,
  user_id uuid references public.users(id) on delete cascade not null,
  account_id text references public.accounts(id) on delete cascade not null,
  date text not null,
  description text not null,
  amount numeric(12,2) not null,
  type text not null,
  category text,
  has_invoice boolean default false
);

-- ============================================
-- Tabela: notes
-- ============================================
create table notes (
  user_id uuid primary key references public.users(id) on delete cascade,
  content text default ''
);

-- ============================================
-- Row Level Security (RLS)
-- ============================================
alter table users enable row level security;
alter table accounts enable row level security;
alter table transactions enable row level security;
alter table notes enable row level security;

-- Users policies
create policy "Users can view own profile"
  on users for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on users for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on users for update
  using (auth.uid() = id);

-- Accounts policies
create policy "Users can view own accounts"
  on accounts for select
  using (auth.uid() = user_id);

create policy "Users can insert own accounts"
  on accounts for insert
  with check (auth.uid() = user_id);

create policy "Users can update own accounts"
  on accounts for update
  using (auth.uid() = user_id);

create policy "Users can delete own accounts"
  on accounts for delete
  using (auth.uid() = user_id);

-- Transactions policies
create policy "Users can view own transactions"
  on transactions for select
  using (auth.uid() = user_id);

create policy "Users can insert own transactions"
  on transactions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own transactions"
  on transactions for update
  using (auth.uid() = user_id);

create policy "Users can delete own transactions"
  on transactions for delete
  using (auth.uid() = user_id);

-- Notes policies
create policy "Users can view own notes"
  on notes for select
  using (auth.uid() = user_id);

create policy "Users can insert own notes"
  on notes for insert
  with check (auth.uid() = user_id);

create policy "Users can update own notes"
  on notes for update
  using (auth.uid() = user_id);

-- ============================================
-- Realtime: habilitar para as tabelas
-- ============================================
alter publication supabase_realtime add table transactions;
alter publication supabase_realtime add table accounts;
