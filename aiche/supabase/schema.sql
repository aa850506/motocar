-- 愛車入庫 資料庫結構
-- 在 Supabase 後台 → SQL Editor 貼上整份，按 Run 執行一次即可。

create extension if not exists pgcrypto;

-- 車行
create table if not exists public.shops (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  area        text,                       -- 例：板橋、中和
  address     text,
  brands      text[] not null default '{}',
  phone       text,
  owner_id    uuid references auth.users on delete set null,  -- 開通的老闆
  views       integer not null default 0,
  waiting     integer not null default 0,  -- 尚未開通時，留下需求的客人數
  created_at  timestamptz not null default now()
);
create index if not exists shops_owner_idx on public.shops(owner_id);

-- 客人預約（只有已開通的店能收）
create table if not exists public.bookings (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops on delete cascade,
  service     text,
  want_date   date,
  phone       text not null,
  status      text not null default '新預約',
  created_at  timestamptz not null default now()
);

-- 客人在「尚未開通」的店留下的需求
create table if not exists public.requests (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops on delete cascade,
  phone       text,
  created_at  timestamptz not null default now()
);

-- AI 估價紀錄（只由後台函式寫入）
create table if not exists public.valuations (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references auth.users on delete set null,
  device_id     text,
  result        jsonb not null,
  actual_price  integer,               -- 老闆回填的實際成交價，用來讓 AI 越估越準
  created_at    timestamptz not null default now()
);
create index if not exists valuations_device_idx on public.valuations(device_id);

-- ===== 權限 =====
alter table public.shops      enable row level security;
alter table public.bookings   enable row level security;
alter table public.requests   enable row level security;
alter table public.valuations enable row level security;

drop policy if exists "shops: 所有人可看" on public.shops;
create policy "shops: 所有人可看" on public.shops for select using (true);
drop policy if exists "shops: 老闆新增自己的店" on public.shops;
create policy "shops: 老闆新增自己的店" on public.shops for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "shops: 老闆修改自己的店" on public.shops;
create policy "shops: 老闆修改自己的店" on public.shops for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "bookings: 客人預約已開通的店" on public.bookings;
create policy "bookings: 客人預約已開通的店" on public.bookings for insert
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id is not null));
drop policy if exists "bookings: 老闆看自己的預約" on public.bookings;
create policy "bookings: 老闆看自己的預約" on public.bookings for select to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));
drop policy if exists "bookings: 老闆更新狀態" on public.bookings;
create policy "bookings: 老闆更新狀態" on public.bookings for update to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));

drop policy if exists "requests: 客人留下需求" on public.requests;
create policy "requests: 客人留下需求" on public.requests for insert
  with check (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id is null));
drop policy if exists "requests: 老闆看自己的需求" on public.requests;
create policy "requests: 老闆看自己的需求" on public.requests for select to authenticated
  using (exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = auth.uid()));

drop policy if exists "valuations: 看自己的估價" on public.valuations;
create policy "valuations: 看自己的估價" on public.valuations for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "valuations: 回填成交價" on public.valuations;
create policy "valuations: 回填成交價" on public.valuations for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ===== 函式 =====
-- 留下需求時，自動把店家的等待人數 +1
create or replace function public.bump_waiting() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.shops set waiting = waiting + 1 where id = new.shop_id;
  return new;
end $$;
drop trigger if exists requests_bump on public.requests;
create trigger requests_bump after insert on public.requests
  for each row execute function public.bump_waiting();

-- 客人打開店家頁面時，瀏覽數 +1
create or replace function public.view_shop(p_shop uuid) returns void
language sql security definer set search_path = public as $$
  update public.shops set views = views + 1 where id = p_shop;
$$;

-- 老闆開通（認領）一間尚未開通的店；每個帳號只能有一間
create or replace function public.claim_shop(p_shop uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception '請先登入'; end if;
  if exists (select 1 from public.shops where owner_id = auth.uid()) then
    raise exception '這個帳號已經開通過一間店';
  end if;
  update public.shops set owner_id = auth.uid() where id = p_shop and owner_id is null;
  return found;
end $$;

revoke all on function public.view_shop(uuid) from public;
revoke all on function public.claim_shop(uuid) from public;
grant execute on function public.view_shop(uuid) to anon, authenticated;
grant execute on function public.claim_shop(uuid) to authenticated;
