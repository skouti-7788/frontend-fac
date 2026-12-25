# Atelier — Facturation de gros

Application responsive de création de factures en français pour la vente en gros.

## Démarrage

```bash
npm install
npm run dev
```

Ouvrez [http://localhost:3000](http://localhost:3000).

## Utilisation

- Saisissez une ou plusieurs lignes au format `quantité référence` (par exemple `50 R676`).
- Si une référence est inconnue, renseignez ses informations et son prix de gros. Le produit est enregistré puis ajouté à la facture.
- Les quantités sont ajustables dans la facture, et les prix enregistrés sont réutilisés automatiquement.
- Utilisez **Imprimer / PDF**, puis choisissez « Enregistrer au format PDF » dans la fenêtre d’impression.

Le catalogue est enregistré uniquement dans le stockage local du navigateur sur cet appareil. Cette version ne se connecte à aucune API ni base de données cloud. Les codes-barres et QR peuvent être enregistrés comme valeurs, mais la lecture par caméra n’est pas encore activée.
