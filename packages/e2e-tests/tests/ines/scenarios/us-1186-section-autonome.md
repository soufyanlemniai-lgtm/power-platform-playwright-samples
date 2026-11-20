# US 1186 - Type de section Autonome

Source : [US 1186 et criteres approuves](https://dev.azure.com/fwb-devops-d365/Imajines_Next/_workitems/edit/1186).

Script : [section-autonome-1186.test.ts](../mda/section-autonome-1186.test.ts).

Guide : [Creer et executer un test sur INES 2.0](../README.md#creer-et-executer-un-test-sur-ines-20).

## Preconditions

- Application INES 2.0 configuree via `MODEL_DRIVEN_APP_URL` (ou `BASE_APP_URL`).
- Session MDA valide : `npm run auth:mda:headful`.
- Utilisateur en francais (LCID 1036) uniqument, on ne tete pas pas l'application en Anglais.
- Pour le scenario en ecriture : environnement de test explicitement autorise via
  `INES_E2E_WRITE_ORIGIN`, avec droits de creation, modification et suppression des
  sections. Ne pas utiliser un environnement de production.
- La valeur Autonome doit etre publiee dans cet environnement.

## Scenarios et resultats attendus

| Scenario | Actions | Resultat attendu | Criteres |
| --- | --- | --- | --- |
| Choix et traductions | Ouvrir un formulaire Section non enregistre ; lire les metadonnees et ouvrir le choix Type de section. | Une seule nouvelle valeur porte Autonome en FR et Autonomous en EN ; elle utilise un code distinct des anciens. Les anciens codes et libelles sont conserves et les cinq choix sont presents dans le controle. | AC1, AC3 |
| Enregistrement et reouverture | Creer deux sections temporaires ; ouvrir la premiere, initialement Section principale ; selectionner Autonome dans le controle ; enregistrer et rouvrir. | Le nouveau code est persiste dans Dataverse et le libelle selectionne correspond a la langue de l'utilisateur. | AC2 |
| Non-regression des donnees | Comparer la seconde section, initialement Antenne, avant et apres l'enregistrement de la premiere. | Son nom, son type et sa date de modification restent identiques. | AC3 |
| Nettoyage | Supprimer uniquement les sections creees par ce test, meme apres un echec. | Toutes les suppressions reussissent ; sinon le test signale les IDs a nettoyer. | Hygiene des tests |

Les sections temporaires portent un nom unique `US1186-<UUID>` ou
`US1186-control-<UUID>`. Aucune section metier existante n'est modifiee.
Les donnees sont preparees et nettoyees via `Xrm.WebApi` ; la selection du type
se fait dans le controle UI. L'enregistrement utilise la promesse native
`Xrm.Page.data.save()` via `executeInFormContext`, plutot que le helper historique
qui attend un delai fixe : les erreurs de validation serveur sont ainsi remontees.

## Execution

Depuis `packages\e2e-tests`, dans PowerShell :

```powershell
# Verification TypeScript
npm run build

# Choix et traductions seulement ; le scenario en ecriture est marque skipped.
npx playwright test --project=model-driven-app --grep "US 1186"

# Autoriser explicitement les donnees temporaires sur la cible configuree.
# Remplacer cette origine par celle de MODEL_DRIVEN_APP_URL, sans chemin ni slash final.
$env:INES_E2E_WRITE_ORIGIN = 'https://your-test-org.crm.dynamics.com'
npx playwright test --project=model-driven-app --grep "US 1186"
Remove-Item Env:\INES_E2E_WRITE_ORIGIN
```

Le garde-fou refuse toute ecriture si l'origine autorisee ne correspond pas
exactement a celle de l'application et de la page courante. Sans cette variable,
la suite ne couvre pas AC2 : un resultat avec un test ignore n'est pas une
validation complete de l'US.

Les metadonnees verifient toujours les deux traductions. L'UI est verifiee dans la
langue de la session connectee, pas celle du navigateur. Pour valider le parcours
UI dans les deux langues, executer la suite avec une session FR puis une session
EN, en regenerant la session MDA apres le changement d'utilisateur ou de langue.
Le test ne modifie pas les preferences linguistiques de l'utilisateur.

## Reference technique et limites

Les noms logiques, le formulaire et les quatre valeurs historiques proviennent
de `PowerPlatform\Solutions\Unpacked\ETNICAGAJ\customizations.xml` du depot ADO
`Imajines_Next-ETNIC.Crm`, commit `0612e91a34302ed96aa44c6e66bd8edca1b03bf6` :

- Table : `etn_section` ; nom : `etn_name`.
- Choix global et colonne : `etn_type_section`.
- Formulaire principal : `8348873c-fa12-4c1f-bfd4-2cd6bae5c396`.
- Codes historiques : `789910000` Section principale, `789910001` Unite
  decentralisee, `789910002` Antenne, `789910003` Autre.
- Le code d'Autonome est decouvert depuis les metadonnees, jamais deduit.

La sentinelle controle une section isolee, pas l'integralite des donnees
historiques ni une migration. Les controles UI ciblent le `data-id` standard
du choix, avec prise en charge du rendu natif `select` et du rendu liste
d'options. Leur validation sur l'environnement reel reste necessaire.
