-- =====================================================================
-- XFer Forge – ERP Production · Étape 1
-- À exécuter une seule fois dans Supabase : SQL Editor → New query → Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Rôles ----------
create type public.role_app as enum ('admin', 'representant', 'peintre');

-- ---------- Équipes ----------
create table public.equipes (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null unique,
  created_at  timestamptz not null default now()
);

-- ---------- Profils (un par compte employé) ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  nom         text,
  role        public.role_app not null default 'peintre',
  equipe_id   uuid references public.equipes(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Rôle de la personne connectée (utilisé par toutes les règles d'accès)
create or replace function public.mon_role()
returns public.role_app
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Crée automatiquement le profil quand un employé est invité ou créé.
-- Par défaut : rôle « peintre » (le moins de droits). L'admin ajuste ensuite.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, nom)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'nom', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Projets (un par job Jobber) ----------
create sequence public.projets_numero_seq;

create table public.projets (
  id                 uuid primary key default gen_random_uuid(),
  numero             text not null unique
                     default ('JOB-' || lpad(nextval('public.projets_numero_seq')::text, 4, '0')),

  -- Lien Jobber (rempli automatiquement à l'étape 2)
  jobber_job_id      text unique,
  jobber_url         text,

  -- Client et chantier
  client_nom         text not null,
  client_telephone   text,
  client_email       text,
  adresse_travaux    text,
  valeur_travaux     numeric(12,2) check (valeur_travaux >= 0),

  -- Planification
  statut             text not null default 'À planifier'
                     check (statut in ('À planifier','Prêt','En production','Pause','Terminé','Facturé')),
  equipe_id          uuid references public.equipes(id) on delete set null,
  chef_equipe        text,
  date_visite        date,
  statut_visite      text not null default 'À faire' check (statut_visite in ('À faire','Faite')),
  date_debut_prevue  date,
  date_fin_prevue    date,

  -- Étapes de production
  etp_lavage         text not null default 'Non commencé' check (etp_lavage   in ('Non commencé','En cours','Terminé')),
  etp_soudure        text not null default 'Non commencé' check (etp_soudure  in ('Non commencé','En cours','Terminé')),
  etp_peinture       text not null default 'À commander'  check (etp_peinture in ('À commander','En cours','Terminé')),
  etp_outils         text not null default 'À planifier'  check (etp_outils   in ('À planifier','En cours','Terminé')),

  notes              text,
  created_by         uuid default auth.uid() references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index projets_statut_idx on public.projets (statut);
create index projets_equipe_idx on public.projets (equipe_id);

-- Date de modification automatique
create or replace function public.maj_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger projets_updated_at
  before update on public.projets
  for each row execute function public.maj_updated_at();

-- Un peintre peut seulement changer les étapes et les notes
create or replace function public.verifier_modif_peintre()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  champs_permis text[] := array['etp_lavage','etp_soudure','etp_peinture','etp_outils','notes','updated_at'];
begin
  if public.mon_role() = 'peintre'
     and (to_jsonb(new) - champs_permis) is distinct from (to_jsonb(old) - champs_permis) then
    raise exception 'Un peintre peut seulement modifier les étapes et les notes.';
  end if;
  return new;
end $$;

create trigger projets_verif_peintre
  before update on public.projets
  for each row execute function public.verifier_modif_peintre();

-- ---------- Sécurité (Row Level Security) ----------
alter table public.equipes  enable row level security;
alter table public.profiles enable row level security;
alter table public.projets  enable row level security;

-- Équipes : tout le monde lit, l'admin gère
create policy equipes_lecture on public.equipes
  for select to authenticated using (public.mon_role() is not null);
create policy equipes_admin on public.equipes
  for all to authenticated
  using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');

-- Profils : chacun voit le sien, l'admin voit et modifie tout
create policy profiles_lecture on public.profiles
  for select to authenticated using (id = auth.uid() or public.mon_role() = 'admin');
create policy profiles_admin_maj on public.profiles
  for update to authenticated
  using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');

-- Projets
create policy projets_lecture on public.projets
  for select to authenticated using (public.mon_role() is not null);
create policy projets_creation on public.projets
  for insert to authenticated with check (public.mon_role() in ('admin','representant'));
create policy projets_modification on public.projets
  for update to authenticated
  using (public.mon_role() is not null) with check (public.mon_role() is not null);
create policy projets_suppression on public.projets
  for delete to authenticated using (public.mon_role() = 'admin');

-- ---------- Accès de l'app aux tables (via la Data API) ----------
-- Nécessaire si « Grant API access to new tables automatically » est décoché.
-- Les règles RLS ci-dessus décident ensuite QUI voit et modifie QUOI.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.equipes, public.profiles, public.projets to authenticated;
grant usage, select on sequence public.projets_numero_seq to authenticated;
grant execute on function public.mon_role() to authenticated;

-- ---------- Temps réel (le tableau se met à jour pour toute l'équipe) ----------
alter publication supabase_realtime add table public.projets;

-- =====================================================================
-- APRÈS avoir créé TON compte (voir README), donne-toi le rôle admin :
--   update public.profiles set role = 'admin' where email = 'ton-courriel@xferforge.com';
-- =====================================================================
