# Migrations Supabase — Cabin Escape Resort

Ce dossier contient les migrations SQL à exécuter manuellement dans
**Supabase Dashboard → SQL Editor** (rôle `postgres`). Les migrations ne sont
pas appliquées automatiquement par les applications.

## Ordre d'exécution

1. `01_add_cabin_images.sql` — table `cabin_images` et politiques initiales.
2. `02_security_rls_roles.sql` — durcissement complet : colonnes de paiement et
   de prestations, RLS sur toutes les tables métier, rôles administrateur,
   politiques Storage, RPC `admin_list_users` / `admin_set_admin_role`.

> Exécuter les deux scripts dans l'ordre, une seule fois chacun. Le script 02
> est idempotent pour l'essentiel (`if not exists`, `drop policy if exists`,
> `create or replace function`) et peut être rejoué après correction.

## 1. Exécuter les scripts SQL

1. Ouvrir le projet Supabase dans le tableau de bord.
2. Aller dans **SQL Editor → New query**.
3. Coller le contenu de `01_add_cabin_images.sql` puis cliquer sur **Run**.
4. Coller le contenu de `02_security_rls_roles.sql` puis cliquer sur **Run**.
5. Vérifier qu'aucune erreur n'est remontée (les `notify pgrst, 'reload schema'`
   en fin de script 02 rechargent le cache de schéma PostgREST).

### Vérifications SQL utiles

```sql
-- RLS active sur les 5 tables métier
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('cabins', 'cabin_images', 'bookings', 'guests', 'settings');

-- Politiques créées
select tablename, policyname, roles, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- L'appelant n'est pas admin par défaut
select public.is_admin();
```

Résultat attendu : `rowsecurity = true` pour les 5 tables, 3 politiques de
lecture publique (`cabins`, `cabin_images`, `settings`) et 5 politiques
`admin_all_*`. Un appel anonyme à `is_admin()` renvoie `false`.

## 2. Désactiver l'inscription publique

L'application back-office bloque déjà `signup()` et refuse les comptes sans
rôle `admin`, mais la création de comptes doit aussi être fermée côté Supabase :

- **Authentication → Sign In / Providers** (ou **Authentication → Settings**)
  → désactiver **Allow new users to sign up**.
- Les comptes administrateurs sont ensuite créés depuis
  **Authentication → Users → Add user** (e-mail + mot de passe).

## 3. Rôles administrateur

- Un compte est administrateur lorsque son `app_metadata` contient
  `{ "role": "admin" }`.
- Depuis l'application : page **Utilisateurs** (`/users`), bouton
  « Promouvoir admin » / « Retirer admin » (RPC `admin_set_admin_role`).
- Depuis le Dashboard : **Authentication → Users → sélectionner l'utilisateur →
  Edit user → app_metadata** et ajouter `"role": "admin"`.
- Un administrateur ne peut pas retirer son propre rôle (garde-fou SQL).
- **Important :** le rôle est lu dans le JWT (`auth.jwt() → app_metadata → role`).
  Après une promotion ou une rétrogradation, l'utilisateur concerné doit se
  **déconnecter puis se reconnecter** pour obtenir un nouveau jeton.

Comptes existants au moment de la remédiation :

| Compte | Rôle |
|---|---|
| `jemaanassim480@gmail.com` | `admin` |
| `patronnassim@yahoo.fr` | utilisateur (non admin) |
| `vayahe6334@provko.com` | utilisateur (non admin) |

## 4. Activer la MFA (TOTP)

1. **Authentication → Multi-Factor Authentication** : activer **TOTP**.
   (La MFA doit être disponible pour que `enrollTotp` / `challenge` fonctionnent.)
2. L'administrateur se connecte, ouvre **Compte** (`/account`), active la
   double authentification (QR code + code à 6 chiffres).
3. `ProtectedRoute` exige `aal2` : toute session admin sans second facteur est
   redirigée vers `/mfa` pour relever le défi TOTP.

## 5. Réinitialisation de mot de passe

- **Authentication → URL Configuration → Redirect URLs** : ajouter
  `http://localhost:3000/account` en développement et
  `https://<domaine-admin>/account` en production (le back-office appelle
  `resetPasswordForEmail` avec `redirectTo: ${window.location.origin}/account`).
- **Authentication → Email Templates** : vérifier le template de récupération
  de mot de passe.

## 6. Stripe — webhook et devise

1. Configurer l'endpoint webhook vers
   `https://<domaine-site>/api/webhooks/stripe` avec les événements
   `payment_intent.succeeded` et `payment_intent.payment_failed`.
2. Récupérer le secret de signature (`whsec_…`) et le placer dans
   `STRIPE_WEBHOOK_SECRET` du site public.
3. En développement :
   ```bash
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   ```
4. La devise est lue dans `STRIPE_CURRENCY` (défaut `usd`). Pour passer en
   dinars tunisiens, définir `STRIPE_CURRENCY=tnd` côté serveur **et** adapter
   l'affichage `$` du site si nécessaire.

## 7. Variables d'environnement

### Site public (`cabin-escape-resor-web-site/.env`)

Copier `.env.example` puis renseigner au minimum :

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (serveur uniquement, **jamais** préfixée `NEXT_PUBLIC_`)
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- `GOOGLE_API_KEY`, `GOOGLE_MODEL`
- `NEXT_PUBLIC_STRIPE_PUBLIC_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- `STRIPE_CURRENCY` (optionnel, `usd` par défaut)
- `NEXT_PUBLIC_SITE_URL`

> Le client Supabase du site public utilise la clé `service_role` côté serveur
> uniquement (`app/_lib/supabase.js` refuse son import dans le navigateur). Les
> lectures/écritures publiques et clients passent par les Server Components,
> Server Actions et routes API ; la RLS protège l'accès direct avec la clé
> publiable (back-office et anon).

### Back-office (`Cabin-Escape-Resor-App-main/.env`)

- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`

## 8. En-têtes de sécurité du back-office en production

`vite preview` sert une CSP et des en-têtes de sécurité (voir
`vite.config.js`). En déploiement statique (Netlify, Vercel, Nginx, etc.),
reporter les mêmes en-têtes :

- `Content-Security-Policy` (script-src `'self'`, connect-src Supabase,
  Open-Meteo, Nager.at)
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- HTTPS / HSTS.

## 9. Tests de non-régression après migration

| Test | Attendu |
|---|---|
| `GET /rest/v1/guests` avec la clé publiable (anon) | 401/403 ou 0 ligne |
| `POST /rest/v1/bookings` avec la clé publiable (anon) | 401/403 (RLS) |
| `DELETE /rest/v1/cabins?id=gt.0` avec la clé publiable (anon) | 401/403 (RLS) |
| Lecture `cabins`, `cabin_images`, `settings` avec la clé publiable | 200 (lecture publique) |
| Connexion back-office avec un compte non admin | Refus « Accès réservé aux administrateurs » |
| Back-office avec un admin sans TOTP | Redirection vers `/mfa` |
| `POST /api/create-payment-intent` sans session | 401 |
| Rafale sur `POST /api/chat` (> 20/min) | 429 avec `Retry-After` |
| Paiement Stripe test + webhook | `isPaid = true`, `status = confirmed` |

## 10. Limites connues après migration

- La limitation de débit de `/api/chat` est en mémoire : prévoir Redis/Upstash
  en cas de déploiement multi-instances.
- Le JWT Supabase du back-office reste dans `localStorage` (CSP et absence de
  cache PWA des données Supabase atténuent le risque ; un BFF à cookies
  `httpOnly` reste recommandé).
- La création des comptes employés se fait dans le Dashboard Supabase
  (l'inscription publique étant désactivée) ; `/users` gère la liste et les
  rôles.
- La devise par défaut reste `usd` tant que `STRIPE_CURRENCY` et l'affichage
  ne sont pas adaptés.
