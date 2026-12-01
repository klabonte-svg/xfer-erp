# XFer Forge · ERP Production (étape 1)

Tableau des jobs façon Monday, connexion des employés par rôle, mise à jour en temps réel.
Hébergement : GitHub Pages (gratuit) + Supabase (palier gratuit).

Ce qui est inclus dans cette étape :

- Connexion par courriel et mot de passe, invitation des employés, mot de passe oublié
- Trois rôles : **Admin**, **Représentant**, **Peintre** (droits appliqués dans la base de données)
- Tableau des jobs groupé par statut, cellules de statut colorées modifiables en un clic
- Fiche détaillée par job (client, planification, étapes, lien Jobber, notes)
- Page « Équipe et accès » pour gérer les rôles et les équipes
- Mise à jour en direct : quand un peintre change une étape, tout le monde le voit

---

## 1. Créer la base Supabase (10 min)

1. Va sur [supabase.com](https://supabase.com), crée un compte puis **New project**.
   Choisis la région **Canada (Central)**. Note le mot de passe de la base quelque part.
2. Dans le projet : **SQL Editor → New query**. Colle tout le contenu de `supabase/schema.sql` et clique **Run**.
   Tu dois voir « Success ».
3. **Authentication → Sign In / Providers** : laisse **Email** activé et **désactive « Allow new users to sign up »**.
   C'est important : seules les personnes que tu invites pourront entrer.
4. Crée ton propre compte : **Authentication → Users → Add user → Create new user**
   (ton courriel, un mot de passe, coche « Auto Confirm User »).
5. Retourne dans **SQL Editor** et donne-toi le rôle admin :

   ```sql
   update public.profiles set role = 'admin' where email = 'ton-courriel@xferforge.com';
   ```

6. Va dans **Project Settings → API** (ou **API Keys**) et copie :
   - l'**URL du projet** (`https://xxxx.supabase.co`)
   - la clé **anon** (ou **publishable**). Cette clé est faite pour être publique : la sécurité est assurée par les règles d'accès de la base.
   - ⚠️ Ne copie **jamais** la clé `service_role` / `secret` dans l'app.

## 2. Mettre le code sur GitHub (10 min)

1. Sur [github.com](https://github.com), crée un dépôt, par exemple `xfer-erp`.
2. **Add file → Upload files** : glisse tout le contenu du dossier (sauf `node_modules` s'il existe).
   Le dossier `.github` est caché sur Mac : dans le Finder, fais **Cmd + Maj + .** pour l'afficher.
3. **Settings → Secrets and variables → Actions → New repository secret**, crée deux secrets :
   - `VITE_SUPABASE_URL` = l'URL du projet
   - `VITE_SUPABASE_ANON_KEY` = la clé anon / publishable
4. **Settings → Pages → Build and deployment → Source : GitHub Actions**.
5. Onglet **Actions** : relance le workflow « Déployer sur GitHub Pages » s'il a échoué avant l'ajout des secrets.
   Après 1 à 2 minutes, ton app est en ligne à `https://ton-compte.github.io/xfer-erp/`.

> GitHub Pages gratuit exige un dépôt **public**. Ce n'est pas un risque pour tes données
> (elles sont dans Supabase, protégées par les règles d'accès), mais ton code est visible.
> Pour un dépôt privé : GitHub Pro, ou Cloudflare Pages / Netlify (gratuits avec dépôt privé).

## 3. Relier Supabase à l'adresse de l'app

**Supabase → Authentication → URL Configuration** :

- **Site URL** : `https://ton-compte.github.io/xfer-erp/`
- **Redirect URLs** : ajoute la même adresse

Sans ça, les liens d'invitation et de mot de passe oublié ne ramènent pas au bon endroit.

## 4. Inviter tes employés

1. **Supabase → Authentication → Users → Add user → Send invitation**, entre le courriel de l'employé.
2. Il reçoit un courriel, clique sur le lien, choisit son mot de passe et arrive dans l'app.
3. Dans l'app, page **Équipe et accès**, ajuste son rôle et son équipe (par défaut : Peintre).

Le service de courriel intégré de Supabase envoie un nombre limité de courriels par heure.
Si tu invites beaucoup de monde d'un coup, espace les invitations ou configure ton propre
serveur d'envoi plus tard (Authentication → Emails → SMTP).

## Qui peut faire quoi

| | Admin | Représentant | Peintre |
|---|---|---|---|
| Voir les jobs | ✓ | ✓ | ✓ |
| Changer les étapes et les notes | ✓ | ✓ | ✓ |
| Créer et modifier les jobs | ✓ | ✓ | |
| Voir les montants | ✓ | ✓ | |
| Supprimer un job | ✓ | | |
| Gérer les accès et équipes | ✓ | | |

Limite connue : les montants sont masqués aux peintres **dans l'interface**, mais pas encore
au niveau de la base. Ce sera verrouillé lors du module rentabilité.

## Travailler sur ton ordinateur (optionnel)

```bash
npm install
cp .env.example .env   # puis colle l'URL et la clé
npm run dev
```

## Prochaines étapes

2. Synchronisation automatique des jobs Jobber (colonnes `jobber_job_id` et `jobber_url` déjà prêtes)
3. Inventaire, fournisseurs et commandes
4. Rentabilité par job
