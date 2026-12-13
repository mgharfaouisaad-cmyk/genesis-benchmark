# GENESIS Benchmark

Application web internationale de benchmarking confidentiel, connectée au backend Supabase existant.

## Stack
- Next.js 15 / React 19 / TypeScript
- Supabase Auth avec `@supabase/ssr`
- Déploiement prévu sur Vercel

## Développement
1. Copier `.env.example` vers `.env.local`.
2. Renseigner `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Installer les dépendances : `npm install`.
4. Lancer : `npm run dev`.

## Déploiement Vercel
Importer `mgharfaouisaad-cmyk/genesis-benchmark`, framework Next.js, puis configurer les deux variables d'environnement Supabase pour Production, Preview et Development.
Ajouter ensuite le domaine `genesis.1saz.com` dans les paramètres Domains du projet Vercel. Appliquer uniquement l'enregistrement DNS exact fourni par Vercel, sans modifier les enregistrements du domaine racine `1saz.com`.

## Sécurité
La clé publishable Supabase est destinée au navigateur. Ne jamais exposer une clé `service_role` dans les variables `NEXT_PUBLIC_*` ni dans le code frontend.
