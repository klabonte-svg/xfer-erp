-- =====================================================================
-- XFer Forge – ERP · Étape 2 : production, inventaire, achats, finances
-- À exécuter une seule fois, après schema.sql
-- =====================================================================

-- ---------- Fournisseurs ----------
create table public.fournisseurs (
  id                     uuid primary key default gen_random_uuid(),
  nom                    text not null,
  personne_contact       text,
  email                  text,
  email_peinture         text,
  telephone              text,
  delai_livraison_jours  numeric,
  modalites              text,
  adresse                text,
  notes                  text,
  created_at             timestamptz not null default now()
);

-- ---------- Inventaire (peinture, consommables, outils) ----------
create table public.inventaire (
  id                     uuid primary key default gen_random_uuid(),
  sku                    text,
  nom_produit            text not null,
  categorie              text not null default 'Gallon',
  unite                  text not null default 'unité',
  conditionnement        text,
  taille_conditionnement numeric,
  stock_actuel           numeric not null default 0,
  seuil_min              numeric not null default 0,
  stock_cible            numeric,
  fournisseur_id         uuid references public.fournisseurs(id) on delete set null,
  prix_unitaire_estime   numeric(12,2),
  delai_livraison_jours  numeric,
  created_at             timestamptz not null default now()
);

-- ---------- Inventaire soudure (métal et épuisables) ----------
create table public.inventaire_metal (
  id                       uuid primary key default gen_random_uuid(),
  categorie_soudure        text not null default 'Métal' check (categorie_soudure in ('Métal','Épuisable soudure')),
  sku                      text,
  nom_produit              text,
  type_metal               text,
  dimension                text,
  epaisseur                text,
  longueur_unitaire_pieds  numeric,
  unite                    text,
  conditionnement          text,
  stock_unites             numeric not null default 0,
  seuil_min_unites         numeric not null default 0,
  stock_cible              numeric,
  fournisseur_id           uuid references public.fournisseurs(id) on delete set null,
  prix_unitaire_estime     numeric(12,2),
  emplacement              text,
  notes                    text,
  created_at               timestamptz not null default now()
);

-- ---------- Peinture par job ----------
create table public.produits_projet (
  id               uuid primary key default gen_random_uuid(),
  projet_id        uuid not null references public.projets(id) on delete cascade,
  sous_element_nom text default 'Fer forgé',
  produit_nom      text not null,
  type_produit     text check (type_produit in ('Primer','Peinture','Acide','Solvant','Autre')),
  nb_gallons       numeric,
  code_couleur     text,
  lustre           text check (lustre in ('Mat','Velours','Satin','Semi-lustre','Lustré')),
  fournisseur_id   uuid references public.fournisseurs(id) on delete set null,
  statut_appro     text not null default 'À commander' check (statut_appro in ('À commander','Prêt','Commandé','Annulé')),
  created_at       timestamptz not null default now()
);
create index produits_projet_projet_idx on public.produits_projet (projet_id);

-- ---------- Outils spéciaux par job ----------
create table public.outils_speciaux (
  id             uuid primary key default gen_random_uuid(),
  projet_id      uuid not null references public.projets(id) on delete cascade,
  outil_nom      text not null,
  type_outil     text check (type_outil in ('Achat','Location','Récupération','Atelier')),
  date_besoin    date,
  responsable    text,
  statut_outil   text not null default 'À planifier' check (statut_outil in ('À récupérer','À commander','À planifier','Prêt')),
  fournisseur_id uuid references public.fournisseurs(id) on delete set null,
  cout_estime    numeric(12,2),
  notes          text,
  created_at     timestamptz not null default now()
);
create index outils_speciaux_projet_idx on public.outils_speciaux (projet_id);

-- ---------- Commandes fournisseurs ----------
create table public.commandes (
  id                     uuid primary key default gen_random_uuid(),
  numero                 text not null unique,
  fournisseur_id         uuid not null references public.fournisseurs(id) on delete restrict,
  type_commande          text not null check (type_commande in ('Peinture','Consommables & Fournitures','Outils')),
  date_commande          date not null default current_date,
  date_reception_prevue  date,
  statut                 text not null default 'À commander' check (statut in ('À commander','Commandé','Reçu')),
  notes                  text,
  created_at             timestamptz not null default now()
);

create table public.lignes_commande (
  id                    uuid primary key default gen_random_uuid(),
  commande_id           uuid not null references public.commandes(id) on delete cascade,
  produit_ref           text,
  description           text not null,
  quantite              numeric not null,
  unite                 text,
  prix_unitaire_estime  numeric(12,2),
  produit_projet_id     uuid references public.produits_projet(id) on delete set null,
  outil_special_id      uuid references public.outils_speciaux(id) on delete set null,
  inventaire_id         uuid references public.inventaire(id) on delete set null,
  inventaire_metal_id   uuid references public.inventaire_metal(id) on delete set null,
  created_at            timestamptz not null default now()
);
create index lignes_commande_commande_idx on public.lignes_commande (commande_id);

-- ---------- Retraits de matériel ----------
create table public.retraits (
  id                   uuid primary key default gen_random_uuid(),
  date_retrait         date not null default current_date,
  nom_employe          text not null,
  employe_id           uuid default auth.uid() references auth.users(id) on delete set null,
  inventaire_id        uuid references public.inventaire(id) on delete restrict,
  inventaire_metal_id  uuid references public.inventaire_metal(id) on delete restrict,
  quantite             numeric not null check (quantite > 0),
  unite                text,
  prix_unitaire        numeric(12,2),
  projet_id            uuid references public.projets(id) on delete set null,
  projet_texte         text,
  notes                text,
  created_at           timestamptz not null default now(),
  check ((inventaire_id is null) <> (inventaire_metal_id is null))
);
create index retraits_projet_idx on public.retraits (projet_id);

-- Le stock se met à jour tout seul quand on ajoute, modifie ou supprime un retrait.
create or replace function public.appliquer_retrait()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    if old.inventaire_id is not null then
      update inventaire set stock_actuel = stock_actuel + old.quantite where id = old.inventaire_id;
    else
      update inventaire_metal set stock_unites = stock_unites + old.quantite where id = old.inventaire_metal_id;
    end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if new.inventaire_id is not null then
      update inventaire set stock_actuel = stock_actuel - new.quantite where id = new.inventaire_id;
    else
      update inventaire_metal set stock_unites = stock_unites - new.quantite where id = new.inventaire_metal_id;
    end if;
  end if;
  return coalesce(new, old);
end $$;

-- Prix figé au moment du retrait (pour la rentabilité)
create or replace function public.prix_retrait()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.prix_unitaire is null then
    if new.inventaire_id is not null then
      select prix_unitaire_estime, coalesce(new.unite, unite) into new.prix_unitaire, new.unite
        from inventaire where id = new.inventaire_id;
    else
      select prix_unitaire_estime, coalesce(new.unite, unite) into new.prix_unitaire, new.unite
        from inventaire_metal where id = new.inventaire_metal_id;
    end if;
  end if;
  return new;
end $$;

create trigger retraits_prix before insert on public.retraits
  for each row execute function public.prix_retrait();
create trigger retraits_stock after insert or update or delete on public.retraits
  for each row execute function public.appliquer_retrait();

-- ---------- Coûts par job (main-d'œuvre et épuisables saisis à la main) ----------
create table public.couts_projet (
  id          uuid primary key default gen_random_uuid(),
  projet_id   uuid not null references public.projets(id) on delete cascade,
  type_cout   text not null check (type_cout in ('MO','Épuisable')),
  nom         text not null,
  montant     numeric(12,2) not null default 0,
  created_at  timestamptz not null default now()
);
create index couts_projet_projet_idx on public.couts_projet (projet_id);

-- ---------- État des résultats prévisionnel ----------
create table public.etat_resultats_lignes (
  id               uuid primary key default gen_random_uuid(),
  nom_ligne        text not null,
  type_ligne       text not null check (type_ligne in ('PRODUIT','DEPENSE')),
  categorie        text,
  valeur_peinture  numeric(12,2) not null default 0,
  valeur_soudure   numeric(12,2) not null default 0,
  valeur_limon     numeric(12,2) not null default 0,
  ordre            numeric not null default 0
);

-- ---------- Objectifs de production (une seule ligne) ----------
create table public.objectifs (
  id                      int primary key default 1 check (id = 1),
  ca_vise_forge           numeric not null default 1100000,
  repartition_forge       numeric[] not null default '{10,14,18,14,15,18,12,4}',
  prod_heure_forge        numeric[] not null default '{90,95,100,100,100,100,100,90}',
  heures_semaine_forge    numeric not null default 40,
  ca_vise_soudure         numeric not null default 180000,
  repartition_soudure     numeric[] not null default '{10,10,10,10,10,10,10,10,10,8}',
  heures_semaine_soudure  numeric not null default 38,
  prod_heure_soudure      numeric not null default 135
);
insert into public.objectifs (id) values (1);

-- ---------- Sécurité ----------
alter table public.fournisseurs          enable row level security;
alter table public.inventaire            enable row level security;
alter table public.inventaire_metal      enable row level security;
alter table public.produits_projet       enable row level security;
alter table public.outils_speciaux       enable row level security;
alter table public.commandes             enable row level security;
alter table public.lignes_commande       enable row level security;
alter table public.retraits              enable row level security;
alter table public.couts_projet          enable row level security;
alter table public.etat_resultats_lignes enable row level security;
alter table public.objectifs             enable row level security;

-- Lecture pour toute l'équipe, écriture admin : fournisseurs, inventaires
create policy fournisseurs_lecture on public.fournisseurs for select to authenticated using (public.mon_role() is not null);
create policy fournisseurs_admin   on public.fournisseurs for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy inventaire_lecture   on public.inventaire for select to authenticated using (public.mon_role() is not null);
create policy inventaire_admin     on public.inventaire for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy metal_lecture        on public.inventaire_metal for select to authenticated using (public.mon_role() is not null);
create policy metal_admin          on public.inventaire_metal for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');

-- Peinture et outils par job : lecture équipe, écriture admin + représentant
create policy pp_lecture  on public.produits_projet for select to authenticated using (public.mon_role() is not null);
create policy pp_gestion  on public.produits_projet for all to authenticated using (public.mon_role() in ('admin','representant')) with check (public.mon_role() in ('admin','representant'));
create policy os_lecture  on public.outils_speciaux for select to authenticated using (public.mon_role() is not null);
create policy os_gestion  on public.outils_speciaux for all to authenticated using (public.mon_role() in ('admin','representant')) with check (public.mon_role() in ('admin','representant'));

-- Achats et finances : admin seulement
create policy commandes_admin on public.commandes             for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy lignes_admin    on public.lignes_commande       for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy couts_admin     on public.couts_projet          for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy er_admin        on public.etat_resultats_lignes for all to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy objectifs_lecture on public.objectifs for select to authenticated using (public.mon_role() is not null);
create policy objectifs_admin   on public.objectifs for update to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');

-- Retraits : tout le monde enregistre les siens, l'admin corrige
create policy retraits_lecture  on public.retraits for select to authenticated using (public.mon_role() is not null);
create policy retraits_creation on public.retraits for insert to authenticated with check (public.mon_role() is not null);
create policy retraits_admin_maj on public.retraits for update to authenticated using (public.mon_role() = 'admin') with check (public.mon_role() = 'admin');
create policy retraits_admin_sup on public.retraits for delete to authenticated using (public.mon_role() = 'admin');

-- Accès de l'app aux nouvelles tables
grant select, insert, update, delete on
  public.fournisseurs, public.inventaire, public.inventaire_metal, public.produits_projet,
  public.outils_speciaux, public.commandes, public.lignes_commande, public.retraits,
  public.couts_projet, public.etat_resultats_lignes, public.objectifs
to authenticated;

-- Temps réel
alter publication supabase_realtime add table public.inventaire, public.inventaire_metal, public.retraits;
