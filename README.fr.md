# Panneau Équipe pour Claude Code

[English](README.md)

Un mod pour l'onglet Code de l'appli Claude. Il ouvre un panneau « Travail d'équipe » qui montre Claude et ses sous-agents, chacun à son bureau, avec leur modèle, leur effort, leur tâche et ce qu'ils font en ce moment. La fenêtre de la pièce suit l'heure et la météo de ta ville.

> Le code a été écrit par Claude (Claude Code). Les idées, les choix et les tests sont de moi. Je le partage pour ceux que ça intéresse.

![Le panneau à côté d'une conversation (floutée)](docs/app.png)

## Installer

Dans un terminal :

```
claude plugin marketplace add Lilian-Clabecq/claude-team-panel
claude plugin install equipe-agents@claude-team-panel
```

Le panneau apparaît dès ton prochain message, même dans une conversation déjà ouverte.

Mettre à jour :

```
claude plugin marketplace update claude-team-panel
claude plugin update equipe-agents@claude-team-panel
```

## Ce qu'il affiche

- En haut, Claude : modèle, effort, ce qu'il fait, et une jauge du contexte utilisé (« pense à /compact » dès 70 %).
- En dessous, les sous-agents en grille (1 à 3 bureaux par ligne selon la largeur du panneau), y compris ceux des workflows, puis les anciens, qui s'effacent au 5e message après leur lancement.
- Pour chacun : un petit Claude dessiné à son bureau, une scène par action (lit, écrit, code, cherche, teste…), son type, son modèle et son effort, sa tâche, ce qu'il fait et ce qu'il pense, une barre de progression, ses actions et sa durée.
- La taille du dessin suit le modèle, son halo la couleur de l'effort (bleu, jaune, orange, rouge, arc-en-ciel en Max).

## En images

**Six sous-agents au travail, en 3 colonnes** : de Haiku à Fable, chacun dans sa pièce, et Opus en effort Max a un halo arc-en-ciel.

![Six sous-agents au travail en 3 colonnes](docs/three-columns.png)

**En 2 colonnes quand le panneau est plus étroit** : les sous-agents ont fini.

![Des sous-agents qui ont fini, en 2 colonnes](docs/two-columns.png)

**La fenêtre suit l'heure** : nuit, heure bleue, lever, jour, coucher.

![La pièce la nuit, à l'heure bleue, au lever, le jour et au coucher](docs/time-of-day.png)

**Et la météo** : dégagé, nuages, brouillard, pluie, neige, orage.

![La pièce par temps dégagé, nuageux, dans le brouillard, sous la pluie, la neige et l'orage](docs/weather.png)

**Une scène par action** :

![Une scène par action](docs/scenes.png)

## Bon à savoir

- Les textes sont en français ou en anglais : la langue réglée pour Claude (`language` dans tes réglages) s'il y en a une, sinon celle de ton PC.
- Le panneau s'ouvre au début de la conversation, puis se rouvre à chaque nouveau message, même si tu l'as fermé. Tu peux aussi l'ouvrir avec `/equipe`.
- Le code est à toi, modifie-le comme tu veux. Par exemple, pour qu'il ne s'ouvre qu'une fois par conversation, enlève la ligne `void $.ui.open(...)` du hook `turn.start` dans `hooks/register.tsx`. Enlève aussi celle de `session.start` et il ne s'ouvrira plus tout seul (`/equipe` l'ouvre toujours).

## Ce qui sort de ton PC

Le mod envoie ton adresse IP à [ipwho.is](https://ipwho.is) une fois par jour pour trouver ta ville à peu près (celle du serveur derrière un VPN), puis demande la météo à [Open-Meteo](https://open-meteo.com) toutes les 30 min. Aucun compte, aucune clé. Tant qu'aucune ville n'est trouvée, la fenêtre suit Paris.

Pour ne pas envoyer ton IP : mets `FIND_TOWN = false` dans `hooks/register.tsx` et tes coordonnées dans `LAT` / `LON` de `hooks/sky.ts`.

## Licence

MIT
