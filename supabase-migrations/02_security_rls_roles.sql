-- =============================================================================
-- 02_security_rls_roles.sql
-- Durcissement de la sécurité Cabin Escape Resort
--
-- À exécuter dans Supabase Dashboard → SQL Editor (rôle postgres).
-- Corrige V1 (RLS), V2 (rôles admin), V3/V4 (colonnes de suivi) et V8 (Storage).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Colonnes nécessaires au paiement et au recalcul serveur des prestations
-- -----------------------------------------------------------------------------
alter table public.bookings
  add column if not exists "paymentIntentId" text,
  add column if not exists "babysittingNights" integer not null default 0,
  add column if not exists "transfer" boolean not null default false;

create unique index if not exists bookings_payment_intent_id_key
  on public.bookings ("paymentIntentId")
  where "paymentIntentId" is not null;

-- -----------------------------------------------------------------------------
-- 2. Helper : l'appelant possède-t-il le claim app_metadata.role = 'admin' ?
-- -----------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Activation de la RLS sur toutes les tables métier
-- -----------------------------------------------------------------------------
alter table public.cabins       enable row level security;
alter table public.cabin_images enable row level security;
alter table public.bookings     enable row level security;
alter table public.guests       enable row level security;
alter table public.settings     enable row level security;

-- owner de la table : service_role conserve tous les droits (BYPASSRLS)

-- Suppression des anciennes politiques de cabin_images (migration 01)
drop policy if exists "Public read access" on public.cabin_images;
drop policy if exists "Authenticated insert" on public.cabin_images;
drop policy if exists "Authenticated update" on public.cabin_images;
drop policy if exists "Authenticated delete" on public.cabin_images;

-- Purge éventuelle de politiques antérieures portant nos noms
drop policy if exists "public_read_cabins" on public.cabins;
drop policy if exists "admin_all_cabins" on public.cabins;
drop policy if exists "public_read_cabin_images" on public.cabin_images;
drop policy if exists "admin_all_cabin_images" on public.cabin_images;
drop policy if exists "public_read_settings" on public.settings;
drop policy if exists "admin_all_settings" on public.settings;
drop policy if exists "admin_all_bookings" on public.bookings;
drop policy if exists "admin_all_guests" on public.guests;

-- Lecture publique du catalogue et des paramètres d'affichage
create policy "public_read_cabins" on public.cabins
  for select to anon, authenticated using (true);

create policy "public_read_cabin_images" on public.cabin_images
  for select to anon, authenticated using (true);

create policy "public_read_settings" on public.settings
  for select to anon, authenticated using (true);

-- Administrateur : accès complet sur toutes les tables
create policy "admin_all_cabins" on public.cabins
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_cabin_images" on public.cabin_images
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_settings" on public.settings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_bookings" on public.bookings
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "admin_all_guests" on public.guests
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Aucune politique pour bookings/guests hors admin : les lectures/écritures
-- publiques passent par le serveur Next.js (clé service_role, jamais exposée).

-- Le rôle anon ne peut plus écrire sur les tables métier (défense en profondeur)
revoke insert, update, delete, truncate, references, trigger
  on public.cabins, public.cabin_images, public.bookings, public.guests, public.settings
  from anon;

-- Les administrateurs authentifiés conservent les droits CRUD (filtrés par RLS)
grant select, insert, update, delete
  on public.cabins, public.cabin_images, public.bookings, public.guests, public.settings
  to authenticated;

grant select
  on public.cabins, public.cabin_images, public.settings
  to anon;

-- -----------------------------------------------------------------------------
-- 4. Storage : policies pour les buckets avatars et cabin-images
-- -----------------------------------------------------------------------------
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'avatars');

drop policy if exists "avatars_admin_write" on storage.objects;
create policy "avatars_admin_write" on storage.objects
  for all to authenticated
  using (bucket_id = 'avatars' and public.is_admin())
  with check (bucket_id = 'avatars' and public.is_admin());

drop policy if exists "cabin_images_public_read" on storage.objects;
create policy "cabin_images_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'cabin-images');

drop policy if exists "cabin_images_admin_write" on storage.objects;
create policy "cabin_images_admin_write" on storage.objects
  for all to authenticated
  using (bucket_id = 'cabin-images' and public.is_admin())
  with check (bucket_id = 'cabin-images' and public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. RPC de gestion des employés (réservées aux administrateurs)
-- -----------------------------------------------------------------------------
create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  full_name text,
  role text,
  created_at timestamptz,
  last_sign_in_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    u.id,
    u.email::text,
    coalesce(
      nullif(u.raw_user_meta_data ->> 'fullName', ''),
      nullif(u.raw_user_meta_data ->> 'name', ''),
      ''
    ) as full_name,
    case
      when (u.raw_app_meta_data ->> 'role') = 'admin' then 'admin'
      else 'user'
    end as role,
    u.created_at,
    u.last_sign_in_at
  from auth.users u
  where public.is_admin()
  order by u.created_at;
$$;

revoke all on function public.admin_list_users() from public;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.admin_set_admin_role(
  target_user_id uuid,
  make_admin boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès réservé aux administrateurs' using errcode = '42501';
  end if;

  if target_user_id = auth.uid() and not make_admin then
    raise exception 'Impossible de retirer votre propre rôle administrateur';
  end if;

  update auth.users
  set raw_app_meta_data = case
    when make_admin then
      coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
    else
      coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
  end
  where id = target_user_id;

  if not found then
    raise exception 'Utilisateur introuvable';
  end if;
end;
$$;

revoke all on function public.admin_set_admin_role(uuid, boolean) from public;
grant execute on function public.admin_set_admin_role(uuid, boolean) to authenticated;

-- Rechargement du cache de schéma PostgREST
notify pgrst, 'reload schema';

-- =============================================================================
-- FIN — Vérifications manuelles après exécution :
--   select public.is_admin();  -- false en anon
--   Uploader (dashboard) :
--     - Authentication → Sign In / Providers : désactiver « Allow new users to sign up »
--     - Authentication → Multi-Factor : activer TOTP
--     - promouvoir le compte admin : Authentication → Users → app_metadata
--       { "role": "admin" } (ou via RPC admin_set_admin_role connecté en admin)
-- =============================================================================
