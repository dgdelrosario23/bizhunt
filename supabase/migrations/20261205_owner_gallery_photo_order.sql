-- Shared gallery order. Existing photos keep their upload chronology where recorded.
begin;
alter table public.business_gallery
  add column if not exists gallery_position integer,
  add column if not exists gallery_inserted_at timestamptz;

update public.business_gallery g
set gallery_inserted_at = coalesce(nullif(to_jsonb(g)->>'created_at','')::timestamptz, statement_timestamp())
where g.gallery_inserted_at is null;

alter table public.business_gallery
  alter column gallery_inserted_at set default clock_timestamp(),
  alter column gallery_inserted_at set not null;

create index if not exists business_gallery_display_order_idx
  on public.business_gallery (business_id, gallery_position nulls last, gallery_inserted_at, id);

create or replace function public.bizhunt_reorder_business_gallery(
  p_business uuid, p_expected uuid[], p_order uuid[]
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_order uuid[];
begin
  if auth.uid() is null then
    raise exception 'Sign in to reorder photos.' using errcode = '42501';
  end if;

  -- Serialize reorders for this business and verify ownership before reading its gallery.
  perform 1 from public.businesses b
  where b.id = p_business and b.owner_id = auth.uid()
  for update;
  if not found then
    raise exception 'Only the business owner can reorder photos.' using errcode = '42501';
  end if;

  -- Protect the current set against concurrent gallery deletions.
  select coalesce(array_agg(g.id order by g.gallery_position nulls last, g.gallery_inserted_at, g.id), array[]::uuid[])
  into current_order
  from (
    select id, gallery_position, gallery_inserted_at
    from public.business_gallery
    where business_id = p_business
    for update
  ) g;

  if current_order is distinct from p_expected then
    raise exception 'Gallery changed. Reload the photos before reordering.' using errcode = '40001';
  end if;

  if cardinality(current_order) < 2
    or cardinality(current_order) > 1000
    or (select array_agg(x order by x) from unnest(p_order) as x)
       is distinct from (select array_agg(x order by x) from unnest(current_order) as x)
  then
    raise exception 'Provide every current photo exactly once.' using errcode = '22023';
  end if;

  update public.business_gallery g
  set gallery_position = position.ordinality::integer
  from unnest(p_order) with ordinality as position(photo_id, ordinality)
  where g.business_id = p_business and g.id = position.photo_id;
end;
$$;

revoke all on function public.bizhunt_reorder_business_gallery(uuid,uuid[],uuid[]) from public, anon;
grant execute on function public.bizhunt_reorder_business_gallery(uuid,uuid[],uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
