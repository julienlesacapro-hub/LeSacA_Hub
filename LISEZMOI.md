# LeSacA Hub

Application d'information patient. Chaque patient ajoute un parcours avec le code (ou le QR code) que vous lui remettez. Aucun compte, aucune donnée patient sur un serveur.

Version 1, 10 décembre 2026.

## Ce que contient le dossier

```
index.html, app.js, styles.css   l'application patient
catalog.json                      la liste des parcours et de leurs contenus (le seul fichier à modifier au quotidien)
sw.js                             le service worker : fonctionnement hors connexion
manifest.webmanifest              nom, couleurs et icônes pour l'installation
atelier.html, atelier.js          votre outil : codes, empreintes, cartes QR à imprimer
confidentialite.html              politique de confidentialité (exigée par Google Play)
content/                          les fichiers des parcours (un dossier par parcours)
icons/                            logo et icônes (Android, maskable, monochrome)
fonts/, vendor/                   polices et bibliothèque QR, servies en local
.well-known/assetlinks.json       lien entre le site et l'application Android (à compléter)
.nojekyll                         indispensable sur GitHub Pages pour publier .well-known
```

Codes de démonstration : le parcours « Physique de la plongée » s'ouvre avec `HIPPO-7K4Q`. Le parcours « Bienvenue » s'affiche sans code.

Le module Ventoline (`content/asthme-ventoline/`) suit la notice officielle (BDPM, mise à jour du 14/10/2026) et le consensus ERS/ISAM 2011 pour la durée d'inspiration. Ses sources figurent en bas du module. Relisez-le avant de le distribuer, et revérifiez la notice à chaque mise à jour.

## 1. Essayer sur votre ordinateur

L'application lit `catalog.json` : elle doit passer par un petit serveur web, pas par un double clic.

```
cd lesaca-hub
python3 -m http.server 8000
```

Puis ouvrez http://localhost:8000 dans Chrome. L'atelier est à http://localhost:8000/atelier.html.

## 2. Ajouter un contenu

Ouvrez `catalog.json` dans un éditeur de texte (VS Code, Notepad++…). Un parcours ressemble à ceci :

```json
{
  "id": "ohb-radique",
  "titre": "Oxygénothérapie hyperbare",
  "sousTitre": "Lésions radio-induites",
  "resume": "Une phrase visible sur la poche d'accueil.",
  "description": "Une phrase sous le titre du parcours.",
  "codes": ["empreinte copiée depuis l'atelier"],
  "contenus": [ ... ]
}
```

`id` : lettres minuscules, chiffres et tirets, sans espace ; il ne change plus une fois des cartes distribuées.

### Onglets, recherche et favoris

Les onglets se déclarent une fois, en haut de `catalog.json` :

```json
"onglets": [
  { "id": "respiratoire", "titre": "Respiratoire", "icone": "poumons", "couleur": "#2A7FB8" },
  { "id": "pediatrie", "titre": "Pédiatrie", "icone": "bebe", "couleur": "#C2571A" }
]
```

Le **premier** onglet d'un parcours est son thème principal : son logo (`icone`) et sa `couleur` s'affichent sur la carte. Logos disponibles : `poumons`, `bebe`, `plongee`, `bulles`, `coeur`, `medicament`, `guide`, `etoile` (par défaut). Choisissez une couleur assez foncée pour que le logo blanc reste lisible.

Chaque parcours reçoit trois champs de plus :

| champ | rôle | exemple |
|---|---|---|
| `onglets` | les onglets où il apparaît (un ou plusieurs) | `["respiratoire", "pediatrie"]` |
| `motsCles` | des mots que le patient pourrait taper dans la recherche, en plus du titre et du résumé | `["asthme", "masque", "nourrisson"]` |
| `ajoute` | sa date d'ajout, au format AAAA-MM-JJ : il porte l'étiquette « Nouveau » pendant 30 jours, tant que le patient ne l'a pas ouvert | `"2026-12-22"` |

Un onglet n'apparaît que s'il contient au moins un parcours visible sur ce téléphone (ouvert à tous ou débloqué par un code). La recherche ignore les accents et les majuscules. Les favoris (l'étoile) restent sur le téléphone du patient et s'affichent en premier ; les contenus sont ensuite classés par ordre alphabétique.

Pour un contenu visible par tous, sans code : `"ouvert": true` à la place de `codes`.

Les sept types de contenu :

| type | champs | exemple de fichier |
|---|---|---|
| `texte` | `titre`, `texte`, `duree` (facultatif) | — |
| `image` | `titre`, `fichier`, `alt`, `legende` | `content/ohb-radique/caisson.jpg` |
| `animation` (GIF) | comme `image` | `content/ohb-radique/compensation.gif` |
| `video` | `titre`, `fichier`, `affiche` (image d'attente), `legende`, `duree` | `content/ohb-radique/seance.mp4` |
| `module` (page HTML interactive) | `titre`, `fichier`, `duree`, `ressources` (fichiers dont la page a besoin hors connexion) | `content/plongee-n1/hippocampy-physique-plongee.html` |
| `lien` (site ou autre application) | `titre`, `url`, `description`, `bouton` | `https://www.monespacesante.fr`, `tel:+33...` |
| `document` (PDF) | `titre`, `url` ou `fichier`, `description`, `bouton` | `content/ohb-radique/consignes.pdf` |

Dans un `texte` : une ligne vide sépare deux paragraphes, `## ` crée un intertitre, `- ` une liste, `**mot**` met en gras. Dans le fichier JSON, un retour à la ligne s'écrit `\n`.

Vidéos : MP4 (H.264), 720 p suffisent, `-movflags +faststart` pour une lecture immédiate. Elles ne sont pas gardées hors connexion.

Un module HTML doit fonctionner seul : pas de police ni de script chargés depuis un autre site, sinon il ne s'affiche pas hors connexion et il signale chaque ouverture à ce site. Le module Hippocampy fourni charge maintenant sa police Nunito depuis `fonts/` au lieu de Google Fonts ; le reste du fichier est inchangé. Sa voix enregistrée se range dans `content/plongee-n1/audio/` (voir le bouton Voix du module).

Après chaque modification, collez `catalog.json` dans un validateur JSON (par exemple https://jsonlint.com) : une virgule de trop bloque toute l'application.

## 3. Créer un code et imprimer les cartes

Facultatif. Depuis le 22 décembre 2026, tous les contenus du catalogue sont ouverts (`"ouvert": true`) : ils s'affichent sans code. Pour réserver un contenu à certains patients, retirez `"ouvert": true` de ce parcours et donnez-lui des `codes`. La tuile « Ajouter un parcours » réapparaît alors d'elle-même sur l'accueil.

1. Ouvrez `atelier.html` (en local ou en ligne).
2. Choisissez le parcours, gardez le code généré (12 caractères sans I, L, O, 0 ni 1) ou tapez le vôtre.
3. Copiez l'empreinte dans la liste `codes` du parcours, puis publiez `catalog.json`.
4. Vérifiez l'adresse de l'application, puis imprimez la planche de 10 cartes (format carte bancaire, impression à 100 %).

Un parcours peut avoir plusieurs codes : ajoutez-en un nouveau pour changer de carte, retirez l'ancien pour le désactiver. Retirer un code n'enlève pas le parcours des téléphones qui l'ont déjà.

Le QR code contient l'adresse de l'application suivie de `#code-…`. Le navigateur n'envoie jamais la partie après `#` au serveur : l'hébergeur ne voit pas les codes. Un patient sans l'application qui scanne la carte ouvre la version web, qui fonctionne aussi.

## 4. Mettre en ligne

Option conseillée : GitHub Pages, gratuit.

1. Créez un compte GitHub, puis un dépôt nommé exactement `votre-identifiant.github.io`. L'application sera à `https://votre-identifiant.github.io/`. Ce nom de dépôt place l'application à la racine du domaine, condition pour publier `.well-known/assetlinks.json`.
2. Déposez tout le contenu du dossier `lesaca-hub` à la racine du dépôt, `.nojekyll` et `.well-known` compris.
3. Dans Settings > Pages, choisissez la branche `main`.

Points à connaître :
- Avec un compte GitHub gratuit, Pages ne fonctionne qu'avec un dépôt public : vos contenus et `catalog.json` seront lisibles par tous. Ils le sont de toute façon sur le site : les codes filtrent l'affichage, ils ne protègent pas les fichiers. Ne publiez donc rien de confidentiel.
- GitHub enregistre les adresses IP des visiteurs pour la sécurité. Indiquez « GitHub Pages (GitHub, Inc.) » comme hébergeur dans `confidentialite.html`, et complétez votre adresse de contact.
- Avant toute publication sous le nom de votre établissement, faites valider le projet par votre DPO et votre service communication.

## 5. Créer l'application Android (Bubblewrap)

Bubblewrap transforme le site en application Android (Trusted Web Activity). Il demande Node.js 14.15 ou plus et le JDK 17 ; au premier lancement il propose d'installer lui-même le JDK et les outils Android.

```
npm install -g @bubblewrap/cli
mkdir lesaca-hub-android && cd lesaca-hub-android
bubblewrap init --manifest=https://votre-identifiant.github.io/manifest.webmanifest
```

Réponses conseillées :
- Application ID : `fr.lesaca.hub` (ou un autre nom à vous ; définitif une fois publié). Reportez le même nom dans `.well-known/assetlinks.json`.
- Orientation : `any` (Hippocampy s'utilise aussi à l'horizontale).
- Notifications : non.
- Clé de signature : laissez Bubblewrap la créer. Sauvegardez le fichier `.keystore` et ses deux mots de passe hors de l'ordinateur : ils servent à chaque mise à jour.

```
bubblewrap build
```

Vous obtenez `app-release-bundle.aab` (pour Google Play) et `app-release-signed.apk` (pour tester sur votre téléphone).

Lier le site et l'application, sans quoi l'application affiche une barre d'adresse :
1. Après le premier envoi sur Play Console, ouvrez la page « App integrity » (Intégrité de l'application ; menu Releases > Setup dans l'interface anglaise) et copiez la valeur « SHA-256 certificate fingerprint » du certificat de la clé de signature de l'application.
2. `bubblewrap fingerprint add EMPREINTE` puis `bubblewrap fingerprint generateAssetLinks --output=assetlinks.json`
3. Remplacez `.well-known/assetlinks.json` du site par ce fichier et publiez. Il doit s'ouvrir à `https://votre-identifiant.github.io/.well-known/assetlinks.json`.

## 6. Publier sur Google Play (compte personnel)

1. Créez le compte développeur personnel (frais d'inscription uniques) et validez votre identité. Ce compte vous enregistre aussi comme développeur vérifié, ce que Google exigera dès 2027 pour toute application installée sur un téléphone Android certifié, même hors Play Store.
2. Créez l'application, renseignez l'URL de `confidentialite.html` comme politique de confidentialité, remplissez la section Sécurité des données (aucune donnée collectée ni partagée).
3. Test fermé obligatoire : au moins 12 testeurs inscrits sans interruption pendant 14 jours avant de demander l'accès à la production. Prévoyez 15 à 20 personnes (collègues, famille) : si le nombre tombe sous 12, le délai repart.
4. Demandez l'accès à la production, puis publiez.

## 7. Mettre à jour

- Nouveau contenu ou nouveau code : modifiez `catalog.json` et les fichiers de `content/`, publiez. Les téléphones récupèrent le catalogue à la prochaine ouverture. Pas besoin de nouvelle version sur Google Play.
- Contenu corrigé sous le même nom de fichier : un téléphone garde l'ancienne copie hors connexion jusqu'à ce que le patient touche le bouton **Mettre à jour** (flèches circulaires, en haut de l'accueil), ou jusqu'au prochain changement de `VERSION` dans `sw.js`. Pour une correction importante, donnez un nouveau nom au fichier.
- Modification de `app.js`, `styles.css`, `index.html` ou `sw.js` : changez aussi `VERSION` en haut de `sw.js` (par exemple `lesaca-hub-v5`) pour que les téléphones remplacent l'ancienne version.
- Nouvelle version Android : seulement si vous changez le nom, les icônes ou l'adresse du site.

## 8. Limites connues

- Les codes filtrent, ils ne protègent pas : un fichier publié reste lisible par qui connaît son adresse.
- Les vidéos demandent une connexion.
- Le scanner intégré n'apparaît que sur les navigateurs qui savent lire les QR codes (Chrome sur Android). Ailleurs, l'appareil photo du téléphone ou la saisie du code suffisent.
- iPhone : pas d'application App Store ; les patients ouvrent la version web dans Safari et peuvent l'ajouter à l'écran d'accueil.
- Le parcours « Bienvenue » contient une vidéo et une carte d'exemple ; remplacez-les par vos propres contenus quand vous voulez.

## Sources

- Chrome for Developers, Android Concepts for Web Developers (Digital Asset Links) : https://developer.chrome.com/docs/android/trusted-web-activity/android-for-web-devs
- Google Codelab, Adding your PWA to Google Play : https://developers.google.com/codelabs/pwa-in-play
- Bubblewrap CLI : https://github.com/GoogleChromeLabs/bubblewrap/blob/main/packages/cli/README.md
- Aide Play Console, test des nouveaux comptes personnels : https://support.google.com/googleplay/android-developer/answer/14151465
- Règles Google Play sur les données utilisateur (politique de confidentialité) : https://support.google.com/googleplay/android-developer/answer/10144311
- Android, vérification des développeurs : https://developer.android.com/developer-verification/guides
- GitHub Docs, What is GitHub Pages : https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- Chrome for Developers, Barcode Detection API : https://developer.chrome.com/docs/capabilities/shape-detection
