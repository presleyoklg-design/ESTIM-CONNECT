# ESTIM CONNECT — Backend

Ce dossier contient le premier socle de l'API. Il est séparé du site statique hébergé sur GitHub Pages.

## Architecture initiale

- API : Node.js + TypeScript + Fastify
- Base de données : PostgreSQL
- ORM et migrations : Prisma
- Validation des variables d'environnement : Zod
- Protection HTTP : Helmet, CORS explicite et limitation de débit

## Modèle de données initial

Le schéma Prisma prévoit les comptes, profils étudiants, cours, inscriptions aux cours, séances, annonces, documents pédagogiques et journaux d'audit.

Les rôles prévus sont STUDENT, TEACHER, ADMIN et SUPER_ADMIN. Les comptes commencent en statut PENDING : leur activation devra être contrôlée côté serveur.

## Démarrage local

Prérequis : Node.js 20 ou supérieur et une instance PostgreSQL.

1. Copier `.env.example` vers `.env`.
2. Renseigner DATABASE_URL avec les identifiants fournis par l'administrateur de la base.
3. Depuis ce dossier, installer les dépendances avec `npm install`.
4. Générer Prisma : `npm run db:generate`.
5. Vérifier le schéma : `npm run db:validate`.
6. Créer la première migration : `npm run db:migrate`.
7. Lancer l'API : `npm run dev`.
8. Tester `GET /api/health`.

## Sécurité — état actuel

Ce dépôt ne contient aucun secret ni aucune donnée réelle d'étudiant. La route de santé est la seule route API active pour le moment.

L'authentification, la vérification des mots de passe, la récupération de compte, les autorisations par rôle, les contrôles d'accès aux fichiers, les migrations validées et les tests doivent être implémentés avant tout usage réel.

Ne pas utiliser cette version pour enregistrer des données personnelles réelles. La mise en production devra être autorisée et administrée par l'établissement, avec une politique de confidentialité, des sauvegardes et une gestion des accès adaptées.