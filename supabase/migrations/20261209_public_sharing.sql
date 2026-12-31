begin;

alter table public.community_profiles
 add column if not exists public_share_enabled boolean not null default false;

-- Return only storefront and public creator fields. Account and loyalty data stay private.
create or replace function public.bizhunt_shared_page(
 p_kind text, p_key text default '', p_search text default '', p_offset integer default 0
) returns jsonb language plpgsql stable security definer set search_path = '' as $share$
declare result jsonb;
begin
 if p_kind = 'member' then
  if p_key !~ '^[a-z0-9_]{3,24}$' then return null; end if;
  select jsonb_build_object(
   'name', coalesce(nullif(p.display_name,''), '@'||p.username),
   'username', p.username, 'description', p.bio,
   'collections', coalesce((
    select jsonb_agg(to_jsonb(c)) from (
     select title, description from public.community_collections
     where owner_id=p.user_id and visibility='public' order by updated_at desc limit 30
    ) c
   ), '[]'::jsonb)
  ) into result from public.community_profiles p where p.username=p_key and p.public_share_enabled;
 elsif p_kind = 'business' then
  if p_key !~ '^(curated-)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return null; end if;
  if p_key like 'curated-%' then
   select jsonb_build_object(
    'id', p_key, 'name', b.name, 'category', b.category, 'location', b.location,
    'city', b.address_city, 'description', b.description, 'cover', b.cover_path,
    'logo', b.logo_path, 'hours', b.opening_hours, 'weekly', b.weekly_hours,
    'phone', b.phone, 'website', b.website, 'gallery', b.gallery_paths,
    'curatedMenu', b.menu_paths
   ) into result from public.bizhunt_curated_businesses b
   where b.id=substring(p_key from 9)::uuid and b.archived_at is null;
  else
   select jsonb_build_object(
    'id', p_key, 'name', b.name, 'category', b.category, 'location', b.location,
    'city', b.address_city, 'description', b.description, 'cover', b.cover_path,
    'logo', b.logo_path, 'hours', b.opening_hours, 'weekly', b.weekly_hours,
    'phone', b.phone, 'website', b.website,
    'gallery', coalesce((select jsonb_agg(g.image_path order by g.gallery_position nulls last,g.gallery_inserted_at,g.id)
     from public.business_gallery g where g.business_id=b.id), '[]'::jsonb),
    'menu', coalesce((select jsonb_agg(to_jsonb(m) order by m.sort_order)
     from (select file_path, file_type, title, sort_order from public.business_menu_files where business_id=b.id) m), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r)) from (
     select rating, review_text, merchant_reply from public.business_reviews
     where business_id=b.id order by created_at desc limit 50
    ) r), '[]'::jsonb),
    'deals', coalesce((select jsonb_agg(to_jsonb(d)) from (
     select id, title, description, terms, ends_at from public.business_promos
     where business_id=b.id and active and starts_at<=now() and ends_at>now()
     order by ends_at,id limit 30
    ) d), '[]'::jsonb)
   ) into result from public.businesses b where b.id=p_key::uuid;
  end if;
 elsif p_kind = 'discover' then
  select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into result from (
   select id, name, category, location, cover, logo from (
    select b.id::text, name, category, location, cover_path as cover, logo_path as logo from public.businesses b
    union all
    select 'curated-'||b.id, name, category, location, cover_path, logo_path
    from public.bizhunt_curated_businesses b where archived_at is null
   ) places
   where concat_ws(' ',name,category,location) ilike '%'||left(coalesce(p_search,''),100)||'%'
   order by lower(name),id limit 25 offset greatest(0,least(p_offset,5000))
  ) d;
 elsif p_kind = 'deals' then
  select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into result from (
   select p.id, p.title, p.description, p.terms, p.ends_at, b.name, b.id::text as business
   from public.business_promos p join public.businesses b on b.id=p.business_id
   where p.active and p.starts_at<=now() and p.ends_at>now()
   order by p.ends_at,p.id limit 25 offset greatest(0,least(p_offset,5000))
  ) d;
 end if;
 return result;
end
$share$;
revoke all on function public.bizhunt_shared_page(text,text,text,integer) from public;
grant execute on function public.bizhunt_shared_page(text,text,text,integer) to anon,authenticated;

commit;
