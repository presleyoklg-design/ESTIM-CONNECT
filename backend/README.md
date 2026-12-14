# ESTIM CONNECT — Backend

Ce dossier contient le socle de l'API. Il est séparé du site statique hébergé sur GitHub Pages.

## Architecture

- API : Node.js 20+ et TypeScript avec Fastify
- Base de données : PostgreSQL
- ORM et migrations : Prisma
- Validation des variables d'environnement : Zod
- Protection HTTP : Helmet, CORS explicite et limitation de débit
- Tests : Node.js Test Runner et Fastify injection

## Modèle de données initial

Le schéma Prisma prévoit les comptes, profils étudiants, cours, inscriptions aux cours, séances, annonces, documents pédagogiques et journaux d'audit.

Les rôles prévus sont STUDENT, TEACHER, ADMIN et SUPER_ADMIN. Les comptes commencent en statut PENDING : leur activation devra être contrôlée côté serveur.

## Routes de contrôle

- `GET /api/health` : contrôle de vie (l'API répond, indépendamment de PostgreSQL).
- `GET /api/ready` : contrôle de disponibilité. Retourne 200 uniquement si PostgreSQL répond à une requête de vérification; sinon retourne 503.

La route de disponibilité ne révèle ni identifiants ni détails internes de connexion.

## Démarrage local

Prérequis : Node.js 20 ou supérieur et une instance PostgreSQL.

1. Copier `.env.example` vers `.env`.
2. Renseigner DATABASE_URL avec les identifiants fournis par l'administrateur de la base.
3. Depuis ce dossier, installer les dépendances avec `npm install`.
4. Générer Prisma : `npm run db:generate`.
5. Vérifier le schéma : `npm run db:validate`.
6. Créer la première migration : `npm run db:migrate`.
7. Lancer l'API : `npm run dev`.
8. Tester `GET /api/health` puis `GET /api/ready`.

Sans DATABASE_URL, l'API peut démarrer pour les contrôles de vie, mais `/api/ready` retourne 503. Cela ne signifie pas que le service est prêt à recevoir des données.

## Vérifications automatisées

Depuis le dossier backend :

```bash
npm install
npm run db:generate
npm run db:validate
npm test
```

Les tests couvrent la route de santé, la disponibilité avec et sans base, le traitement d'une erreur PostgreSQL, les erreurs 404 et les en-têtes HTTP de sécurité. La connexion PostgreSQL des tests de disponibilité est simulée; elle ne remplace pas un test d'intégration avec une vraie base.

## Sécurité — état actuel

Ce dépôt ne contient aucun secret ni aucune donnée réelle d'étudiant. Les seules routes métier actives ne sont pas encore implémentées : l'authentification, la vérification des mots de passe, la récupération de compte, les autorisations par rôle, les contrôles d'accès aux fichiers et les migrations validées restent à réaliser avant tout usage réel.

Ne pas utiliser cette version pour enregistrer des données personnelles réelles. La mise en production devra être autorisée et administrée par l'établissement, avec une politique de confidentialité, des sauvegardes et une gestion des accès adaptées.

Les secrets de production doivent être configurés dans le gestionnaire de secrets de l'hébergeur, jamais dans le dépôt Git ni dans les messages.


## ESTIM WORKSPACE — fondation de données

La migration `20261213190000_estim_workspace_collaboration` prépare les entités suivantes :

- **Workspace** : espace de groupe, de mémoire, de cours ou personnel.
- **WorkspaceMember** : membre et niveau d'accès (propriétaire, éditeur, commentateur, lecteur).
- **WorkspaceDocument** : document, tableur, présentation, tableau blanc ou mémoire.
- **WorkspaceInvitation** : invitation nominative, avec empreinte de jeton, rôle et expiration.
- **WorkspaceComment** : commentaires rattachés à un espace ou à un document.
- **WorkspaceRevision** : instantanés de versions pour l'historique.

Les rôles et relations en base ne remplacent pas les contrôles d'autorisation dans l'API. Chaque route devra vérifier une session authentifiée, l'appartenance au groupe et le droit correspondant avant toute lecture ou modification.

## État actuel et étapes obligatoires

Cette migration est une fondation de données, pas encore une collaboration activée. Les routes de groupes/documents, les sessions sécurisées, l'envoi d'invitations, les commentaires API et la synchronisation temps réel restent à implémenter.

Ordre de mise en service recommandé :

1. Authentification serveur et sessions révocables; aucun identifiant fourni librement par le navigateur ne doit être considéré comme fiable.
2. API des groupes avec vérification des rôles côté serveur.
3. API de documents et sauvegarde transactionnelle des révisions.
4. Invitations avec jetons aléatoires à usage unique, stockés uniquement sous forme hachée.
5. Collaboration temps réel (WebSocket ou SSE) avec validation des droits à la connexion et sur chaque événement.
6. Tests d'accès inter-utilisateurs, concurrence, révocation de session et restauration de versions.

Ne pas exécuter la migration en production avant validation de l'environnement PostgreSQL et sauvegarde de la base.
