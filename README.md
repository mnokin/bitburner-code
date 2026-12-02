# Bitburner Automation

Collection de scripts Netscript/JavaScript pour automatiser une partie de la progression dans [Bitburner](https://bitburner-official.github.io/).

Le projet contient des automatismes pour l'exploitation des serveurs, l'achat de machines privées, les contrats de programmation, le Hacknet, le partage de RAM et la gestion des serveurs cloud.

### A propos de l'utilisation de l'IA

C'est principalement codé avec de l'IA.

## Démarrage rapide

Depuis le terminal de Bitburner, lancer le script d'amorçage :

```text
run /js/boot.js
```

`boot.js` lance automatiquement :

- `/js/auto-cloud.js`
- `/js/auto-contracts.js`
- `/js/mcp.js`

Pour arrêter un script permanent, utiliser :

```text
kill <pid>
```

La liste des scripts actifs est accessible avec :

```text
ps
```

## Automatisation principale

### Gestionnaire HWGW

```text
run /js/mcp.js [nombre_cibles]
```

ou
```text
run /js/auto-hwgw.js [nombre_cibles]
```

Le gestionnaire sélectionne jusqu'à `nombre_cibles` serveurs accessibles, prépare leurs niveaux d'argent et de sécurité, puis distribue les actions `hack`, `grow` et `weaken` sur les serveurs possédant suffisamment de RAM. La valeur par défaut est `5`.

Les scripts workers sont situés dans :

- `/js/actions/`
- `/js/hwgw/`

### Obtention du root

```text
run /js/auto-root.js
```

Le script parcourt le réseau, ouvre les ports disponibles avec les fichiers `.exe` présents sur `home`, obtient l'accès root et affiche les commandes nécessaires pour installer les backdoors des serveurs liés aux factions.

### Serveurs privés

```text
run /js/auto-cloud.js
```

Achète automatiquement des serveurs privés de 8 Go jusqu'à atteindre la limite autorisée par Bitburner. Le coût d'un serveur est vérifié avant chaque achat.

Les scripts sous `/cloud/` sont des utilitaires expérimentaux ou spécifiques à une gestion particulière des serveurs cloud :

```text
run /cloud/build.js
run /cloud/clean.js
run /cloud/upgrade.js
run /cloud/info.js
```

### Hacknet

```text
run /js/auto-hacknet.js
```

Achète des nodes Hacknet et améliore le niveau, la RAM et les cœurs. Le budget maximal est limité à 2 % du cash disponible sur `home`.

Plafonds actuels :

- 12 nodes
- Niveau 100
- 16 Go de RAM par node
- 4 cœurs par node

### Partage de RAM

Démarrer :

```text
run /js/auto-share.js
```

Arrêter :

```text
run /js/auto-share.js stop
```

Le mode démarrage utilise la RAM disponible sur les serveurs avec accès root, sauf `home`, tout en conservant une réserve de 32 Go sur `home`. Le mode arrêt tue uniquement les instances de `share.js`.

### Contrats de programmation

```text
run /js/auto-contracts.js
```

Scanne les serveurs toutes les 10 minutes et tente de résoudre les contrats connus avec `/js/contracts/solvers.js`. Les types non pris en charge sont signalés dans le terminal.

### Informations

Afficher les informations monétaires et de sécurité d'un serveur :

```text
run /js/info.js joesguns
```

## Structure du projet

```text
src/
├── js/
│   ├── boot.js             # Point d'entrée automatique
│   ├── mcp.js              # Gestionnaire d'actions HWGW
│   ├── auto-hwgw.js        # Gestionnaire HWGW avec batching
│   ├── auto-root.js        # Obtention automatique du root
│   ├── auto-cloud.js       # Achat de serveurs privés
│   ├── auto-hacknet.js     # Gestion du Hacknet
│   ├── auto-share.js       # Déploiement du partage de RAM
│   ├── auto-contracts.js   # Résolution périodique des contrats
│   ├── info.js             # Informations sur une cible
│   ├── actions/            # Workers weaken, grow et hack
│   ├── hwgw/               # Workers dédiés au batching
│   ├── contracts/          # Résolveurs de contrats
│   └── archives/           # Anciennes expérimentations
└── cloud/                  # Scripts de gestion cloud
```
## Note

Les chemins commençant par `/js/` sont des chemins Netscript absolus ; ils doivent correspondre aux emplacements visibles depuis Bitburner, pas aux chemins locaux du dépôt.


## Développement

### Prérequis

- Bitburner
- [Bitburner VS Code Sync](https://github.com/bitburner-official/bitburner-vscode-sync) ou un autre moyen de copier les fichiers dans le dossier `src/` de Bitburner
- VS Code (recommandé)
- Port de synchronisation : `12525` (au choix)
- Répertoire synchronisé : `src/`

### Installation

1. Installer Bitburner VS Code Sync dans VS Code.
2. Activer la connexion sur le port `12526` dans Bitburner.
3. Synchroniser le contenu du dossier `src/` du dépôt vers Bitburner.
4. Vérifier que les scripts sont disponibles sous les chemins `/js/...` et `/cloud/...`.

Le projet utilise `NetscriptDefinitions.d.ts` et `NetscriptGlobals.d.ts` pour fournir l'autocomplétion et la vérification JavaScript dans VS Code.


VS Code utilise les fichiers `tsconfig.json`, `NetscriptDefinitions.d.ts` et `NetscriptGlobals.d.ts` pour analyser les scripts JavaScript.

Pour vérifier les types, lancer à la racine du projet :

```bash
npx tsc --noEmit
```
