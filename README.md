# Hôtel Le Sacré-Cœur

Plateforme web hôtelière en français, construite avec Next.js App Router, TypeScript, Tailwind CSS et Supabase.

## Démarrage

1. Connectez le projet à son intégration Supabase depuis v0. L’application utilise les variables publiques `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` fournies par cette intégration.
2. Installez les dépendances avec le gestionnaire du projet (`pnpm install`).
3. Lancez l’application (`pnpm dev`) et ouvrez le site local.
4. Pour un déploiement, importez le dépôt privé associé dans Vercel et reliez le projet Vercel à la même instance Supabase. Définissez `NEXT_PUBLIC_SITE_URL` dans les environnements de déploiement afin d’activer les URL canoniques du sitemap.

`.env.example` répertorie les variables publiques attendues; ne commitez jamais de secrets. La clé `SUPABASE_SERVICE_ROLE_KEY` n’est pas utilisée par l’application web et ne doit jamais être exposée dans le navigateur.

## Base de données

Le schéma initial et les règles de sécurité ont été appliqués à Supabase via l’intégration du projet. Les scripts correspondants sont conservés dans `supabase/migrations/` : socle hôtelier, demandes de réservation publiques et permissions du personnel. Les catégories et tarifs initiaux sont en brouillon, à valider avant publication. Les demandes publiques sont séparées des réservations confirmées; l’application n’attribue pas de chambre et ne confirme pas automatiquement un séjour.

RLS est activé sur les tables. La soumission publique d’une demande n’accorde aucun accès de lecture aux visiteurs. L’accès au back-office exige une session Supabase et un rôle enregistré côté serveur dans `profiles` / `roles`. Le rôle `customer` est attribué par défaut à la création d’un compte; la promotion en rôle employé doit être effectuée par la direction via une procédure d’administration sécurisée. Aucun compte ni mot de passe administrateur n’est codé en dur.

## Ce qui est livré à ce stade

- Site public responsive avec catalogue indicatif des chambres et salles, informations de paiement manuel et formulaire relié à Supabase.
- Espace de connexion du personnel et tableau de bord protégé par les rôles de base.
- Tables fondatrices pour profils, catégories, chambres, tarifs, réservations, paiements, salles, notifications, journaux et demandes publiques.
- Protection contre les chevauchements pour l’affectation d’une chambre à une plage de dates.
- En-têtes de sécurité, métadonnées SEO, robots.txt et sitemap configurable.

Les demandes en ligne restent des demandes à confirmer par l’équipe. Aucun paiement mobile n’est automatisé. Les modules de gestion CRUD complets, espace client, calendrier opérationnel, comptabilité, rapports, exports et notifications ne sont pas encore livrés et doivent être réalisés avant d’utiliser le projet comme PMS complet en production.
