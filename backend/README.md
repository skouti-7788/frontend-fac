# Mobile Wholesale Invoice API

API Laravel 13 pour le projet Mobile Wholesale Invoice. Les routes API sont déclarées dans `routes/api.php`.

## Démarrer l’API

Depuis le dossier `backend` :

```bash
php artisan serve --host=127.0.0.1 --port=8000
```

Vérifiez l’API avec `GET http://127.0.0.1:8000/api/health`. La réponse attendue est :

```json
{
  "success": true,
  "message": "Mobile Wholesale Invoice API is running"
}
```

## Configuration

- En local, `CORS_ALLOWED_ORIGINS` autorise `http://localhost:3000`. Pour un déploiement, remplacez cette valeur par l’origine exacte du frontend; n’utilisez pas `*`.
- Les secrets et paramètres de base de données doivent rester dans `.env`, qui est ignoré par Git. `.env.example` ne contient que des valeurs de développement sans identifiants cloud.
- La connexion MySQL est prise en charge par la configuration Laravel existante, mais aucune base MySQL Cloud n’est configurée.
- Sanctum est déjà installé. La route existante `/api/user` reste protégée par `auth:sanctum`.

## Vérifications

```bash
php artisan route:list --path=api
php artisan test
```
