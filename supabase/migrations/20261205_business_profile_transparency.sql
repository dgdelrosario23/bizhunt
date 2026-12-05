begin;

alter table public.businesses add column if not exists identity_changed_at timestamptz;

create table if not exists public.business_identity_history (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  changed_at timestamptz not null,
  previous_name text,
  new_name text,
  previous_category text,
  new_category text
);
create index if not exists business_identity_history_timeline
  on public.business_identity_history (business_id, id desc);
alter table public.business_identity_history enable row level security;
revoke all on table public.business_identity_history from public, anon, authenticated;
grant select on table public.business_identity_history to anon, authenticated;
drop policy if exists "Read history for visible business listings" on public.business_identity_history;
create policy "Read history for visible business listings" on public.business_identity_history
  for select to anon, authenticated
  using (exists (select 1 from public.businesses b where b.id = business_id));

create or replace function public.bizhunt_guard_business_identity()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_now timestamptz;
  v_next timestamptz;
  v_owner boolean;
begin
  if tg_op = 'INSERT' then
    new.identity_changed_at := null;
    if auth.uid() = new.owner_id then
      new.created_at := statement_timestamp();
    end if;
    return new;
  end if;

  v_owner := coalesce(auth.uid() = old.owner_id, false);
  -- Keep these server-managed values even on writes from older clients.
  new.created_at := old.created_at;
  new.identity_changed_at := old.identity_changed_at;
  if v_owner and new.name is distinct from old.name then
    new.name := btrim(new.name);
    if new.name is null or new.name !~ '[^[:space:]]' or char_length(new.name) > 100 then
      raise exception 'Enter a business name of 1–100 characters.' using errcode = '22023';
    end if;
  end if;
  if v_owner and new.category is distinct from old.category then
    new.category := btrim(new.category);
    if new.category is null or new.category !~ '[^[:space:]]' or char_length(new.category) > 80 then
      raise exception 'Choose a valid business category.' using errcode = '22023';
    end if;
  end if;
  if new.name is not distinct from old.name and new.category is not distinct from old.category then
    return new;
  end if;

  -- UPDATE's row lock serializes concurrent edits; both fields share the same clock.
  v_now := clock_timestamp();
  v_next := old.identity_changed_at + interval '720 hours';
  if v_owner and v_next > v_now then
    raise exception 'Business name and category can only be changed once every 30 days.'
      using errcode = 'P0001', detail = 'BUSINESS_IDENTITY_COOLDOWN';
  end if;
  new.identity_changed_at := v_now;
  return new;
end;
$$;
revoke all on function public.bizhunt_guard_business_identity() from public, anon, authenticated;

create or replace function public.bizhunt_record_business_identity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.name is distinct from old.name or new.category is distinct from old.category then
    insert into public.business_identity_history
      (business_id, changed_at, previous_name, new_name, previous_category, new_category)
    values (new.id, new.identity_changed_at,
      case when old.name is distinct from new.name then old.name end,
      case when old.name is distinct from new.name then new.name end,
      case when old.category is distinct from new.category then old.category end,
      case when old.category is distinct from new.category then new.category end);
  end if;
  return null;
end;
$$;
revoke all on function public.bizhunt_record_business_identity() from public, anon, authenticated;

drop trigger if exists bizhunt_guard_business_identity on public.businesses;
create trigger bizhunt_guard_business_identity before insert or update on public.businesses
for each row execute function public.bizhunt_guard_business_identity();

drop trigger if exists bizhunt_record_business_identity on public.businesses;
create trigger bizhunt_record_business_identity after update on public.businesses
for each row execute function public.bizhunt_record_business_identity();

commit;
