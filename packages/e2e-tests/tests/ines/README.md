# INES - Guide des tests

## Arborescence

```text
ines\
|-- README.md                         # Arborescence et guide des tests
|-- scenarios\                        # Specifications des scenarios de tests
|   |-- index.md                      # Index des scenarios
|   `-- us-1186-section-autonome.md    # Scenario de l'US 1186
`-- mda\                              # Tests automatises Model-Driven App
    |-- ines-smoke.test.ts
    `-- section-autonome-1186.test.ts
```

## Creer et executer un test sur INES 2.0

### 1. Definir le scenario

Preciser :

- La User Story et ses criteres d'acceptation.
- Les preconditions : utilisateur, droits et donnees.
- Les actions a realiser et les resultats attendus.

### 2. Verifier la configuration

Dans [`.env`](../../.env), verifier :

- `MODEL_DRIVEN_APP_URL` : URL d'INES avec `?appid=...`.
- `MS_AUTH_EMAIL` et les parametres d'authentification.

Utiliser un environnement de test, jamais la production pour les scenarios en
ecriture. Ne pas committer le fichier `.env`.

### 3. Se connecter et verifier l'acces

Depuis la racine du depot, dans PowerShell :

```powershell
Set-Location .\packages\e2e-tests
npm run auth:mda:headful -- --manual
npm run build
npx playwright test --project=model-driven-app --grep "smoke tests" --headed
```

La session enregistree est normalement valable 24 heures. Relancer
`npm run auth:mda:headful` si elle est expiree.

### 4. Creer le test

Ajouter un fichier `*.test.ts` dans [ines/mda](mda), en suivant
[ines-smoke.test.ts](mda/ines-smoke.test.ts).

- Lire les anti-patterns de [CLAUDE.md](../../../../CLAUDE.md) avant d'ecrire
  des selecteurs ou des attentes.
- Reutiliser la [fixture MDA](../../fixtures/mda.fixtures.ts) et les methodes
  du toolkit.
- Capturer les selecteurs reels avec Playwright MCP si necessaire.
- Ajouter les assertions correspondant aux criteres d'acceptation.
- Creer des donnees temporaires et les supprimer apres le test, meme en cas
  d'echec. Ne pas modifier les donnees metier existantes.

### 5. Compiler et executer le scenario

Depuis `packages\e2e-tests`, exemple pour l'US 1186 :

```powershell
npm run build
npx playwright test --project=model-driven-app --grep "US 1186" --headed
```

Apres une modification du toolkit, executer aussi `npm run build:toolkit`
depuis la racine du depot avant de lancer les tests.

Le scenario US 1186 exige `INES_E2E_WRITE_ORIGIN` pour autoriser l'ecriture,
comme decrit dans sa [section Execution](scenarios/us-1186-section-autonome.md#execution). Sans cette variable, le test
de persistance est ignore : l'US n'est donc pas completement validee.

### 6. Consulter les resultats

Depuis `packages\e2e-tests` :

```powershell
npx playwright show-report
```

Verifier les assertions, les captures et la trace en cas d'echec, puis documenter
le scenario et ses limites dans un document dedie du repertoire
[scenarios](scenarios), avec un fichier par User Story, et ajouter son lien
a l'[index des scenarios](scenarios/index.md).

## Executer les tests par clic dans VS Code

Une fois la preparation effectuee, il n'est pas necessaire de saisir une commande
`npx` a chaque execution.

### Installation et preparation initiale

1. Installer Node.js 20+ et ouvrir la racine du depot dans VS Code.
2. Dans Extensions (`Ctrl+Shift+X`), installer
   [Playwright Test for VS Code](https://marketplace.visualstudio.com/items?itemName=ms-playwright.playwright),
   publiee par Microsoft.
3. Pour une premiere installation, executer depuis la racine du depot :

   ```powershell
   npm install
   npm run build
   Set-Location .\packages\e2e-tests
   npx playwright install chromium
   ```

   La [configuration actuelle](../../playwright.config.ts) utilise Chromium.
   Playwright est deja configure dans ce depot : ne pas utiliser
   `Test: Install Playwright` pour regenerer une configuration ou des exemples.
4. Configurer [`.env`](../../.env) et generer la session INES avec
   `npm run auth:mda:headful`, comme explique plus haut.

L'extension de tests et Playwright MCP sont deux outils distincts : l'extension
permet d'executer et de deboguer les tests par clic ; MCP permet a l'assistant
d'inspecter et de piloter une application. MCP n'est pas requis pour lancer
un test existant.

### Choisir la configuration et lancer un test

1. Ouvrir le panneau **Tests / Testing** (icone eprouvette dans la barre laterale).
2. Dans la section Playwright, selectionner
   [playwright.config.ts](../../playwright.config.ts) via l'icone d'engrenage
   si plusieurs configurations sont proposees.
3. Cocher uniquement le projet **model-driven-app** pour les tests INES.
   Dans ce depot, les projets representent des familles d'applications,
   pas necessairement des navigateurs differents.
4. Cliquer sur **Run Test** (triangle de lecture) a cote d'un test dans
   l'explorateur ou dans la marge de l'editeur.

Le bouton d'un fichier lance tous ses tests. Le bouton global lance les tests
des projets selectionnes : preferer un test cible pour eviter des executions
non souhaitees. Le panneau **Test Results** affiche les succes, echecs,
tests ignores et messages d'erreur.

### Tools : outils de la section Playwright

Les libelles peuvent varier selon la version de l'extension.

| Outil | Utilisation | Precaution pour INES |
| --- | --- | --- |
| **Pick locator** | Cliquer sur un element dans le navigateur ouvert pour obtenir un locator, c'est-a-dire son selecteur Playwright. | Reutiliser d'abord les methodes du toolkit ; ne pas copier un selecteur sans verifier sa stabilite. |
| **Record new** | Enregistrer les interactions manuelles et generer un nouveau test. | Le code genere est un brouillon a adapter a la fixture MDA, au toolkit et aux criteres d'acceptation. |
| **Record at cursor** | Inserer des actions enregistrees a la position du curseur dans un test existant. | Relire les actions ajoutees et ajouter les assertions et le nettoyage necessaires. |
| **Debug Test** | Lancer un test avec le debogueur de VS Code. Poser un point d'arret en cliquant a gauche d'un numero de ligne. | Inspecter les variables et avancer pas a pas pour identifier l'action qui echoue. |

Les actions realisees pendant un enregistrement sont reelles : travailler
uniquement sur un environnement de test, sans modifier les donnees metier.
Ne pas enregistrer une connexion manuelle dans un test ; conserver les scripts
d'authentification existants.

### Setup : preparation et nettoyage globaux

La section **Setup** permet de declencher les hooks globaux de la configuration,
avec des commandes telles que **Run global setup** et **Run global teardown**.

Dans ce depot, [global-setup.ts](../../globals/global-setup.ts) et
[global-teardown.ts](../../globals/global-teardown.ts) affichent seulement
des messages de debut et de fin. Ces boutons ne connectent pas l'utilisateur,
ne compilent pas le toolkit et ne suppriment pas les donnees temporaires.

La preparation de chaque test MDA est prise en charge par la
[fixture MDA](../../fixtures/mda.fixtures.ts). Le nettoyage des donnees creees
reste la responsabilite du test.

### Settings : navigateur et traces

| Option | Effet | Usage recommande |
| --- | --- | --- |
| **Show Browser** (parfois **Show Browsers**) | Afficher le navigateur pendant l'execution. Desactiver pour une execution sans fenetre, dite headless. | Activer pour observer le parcours INES. Cela ne met pas le test en pause : utiliser **Debug Test** pour avancer pas a pas. |
| **Show Trace Viewer** | Ouvrir une trace permettant d'inspecter la chronologie, les actions, les instantanes du DOM, le reseau et les logs. | Activer pour comprendre un echec ou un comportement instable. |
| **Selection des projets** | Determiner quels projets executent les tests selectionnes. | Garder **model-driven-app** coche pour INES. |

Ces options pilotent les executions de l'extension. Pour une execution en ligne
de commande, utiliser `--headed` pour afficher le navigateur. La configuration
du depot conserve les captures uniquement en cas d'echec, les videos pour chaque
test et les traces en cas d'echec (`trace: 'retain-on-failure'`).

Afficher le navigateur ne change pas la langue de l'utilisateur INES :
les libelles MDA dependent de la session connectee.

### Preconditions pour les executions par clic

- Une session MDA valide reste obligatoire : la regenerer si elle est expiree.
- Apres une modification du toolkit, lancer `npm run build:toolkit` depuis
  la racine du depot. Le bouton de test ne remplace pas cette compilation.
- Pour le scenario en ecriture de l'US 1186, `INES_E2E_WRITE_ORIGIN` doit etre
  disponible pour le processus de l'extension et correspondre exactement
  a l'origine de l'environnement de test autorise.

Une variable definie avec `$env:INES_E2E_WRITE_ORIGIN` dans le terminal integre
ne modifie pas l'environnement de l'extension VS Code deja demarree.
Pour une execution par clic, ajouter temporairement cette variable dans
[`.env`](../../.env), avec l'origine explicitement autorisee, sans chemin
ni slash final, puis recharger la fenetre via
**Developer: Reload Window**. Retirer la variable apres la validation et
recharger a nouveau. Ne jamais committer `.env`.

Sans cette autorisation, le scenario en ecriture est ignore : un resultat sans
echec mais avec ce test ignore ne valide pas completement l'US 1186.

## Alternative : interface Playwright UI Mode

Depuis `packages\e2e-tests`, ouvrir une fois l'interface :

```powershell
npx playwright test --ui --project=model-driven-app
```

Selectionner ensuite un test et le lancer ou le relancer par clic.
L'interface permet d'inspecter les actions et leurs instantanes.
Elle est distincte du panneau Tests de VS Code ; ses executions utilisent
les memes preconditions d'authentification et d'autorisation d'ecriture.

Reference : [documentation officielle de l'extension VS Code](https://playwright.dev/docs/getting-started-vscode).
