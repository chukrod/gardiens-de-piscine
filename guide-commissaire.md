# Guide du commissaire

Ce guide explique comment faire vivre le pool d'une année à l'autre, sans développeur. Tout se fait dans l'onglet **Bettman** (visible seulement pour les commissaires), qui a 6 sous-sections : Ligue, Équipes et joueurs, Échanges, Repêchage et keepers, Saison et données, Guide.

## Ce qui se fait tout seul

- Les points, les blessures, les équipes réelles des joueurs et les échanges de la LNH sont mis à jour par un robot (toutes les 10 minutes en soirée, 30 minutes le reste du temps).
- Le changement de semaine (lundi, 6 h heure de Toronto) : les points de la semaine précédente sont gardés dans l'historique et la nouvelle semaine commence.
- Le verrou des alignements : au premier match du lundi, ou à 19 h (heure de l'Est) s'il n'y a aucun match le lundi.
- Les nouveaux joueurs de la LNH (recrues) sont ajoutés avec un salaire estimé de 0,85 M$ (marqué « ~ »).
- La bascule du robot sur la nouvelle saison de la LNH (à partir du 15 septembre, dès que la LNH a publié les données).

## Fin de saison

Le pool se termine à la date « Fin de la saison régulière » (Bettman > Ligue). Les séries éliminatoires ne comptent pas : le robot ne lit que la saison régulière et le site ignore les points en direct après cette date. Le classement final sert à fixer l'ordre du repêchage (les 3 dernières équipes participent à la loterie).

## Chaque semaine

- Les gérants font leurs alignements (10 attaquants, 4 défenseurs, 1 gardien, sous le plafond salarial) dans l'onglet Alignement avant le verrou. Ils peuvent aussi préparer les semaines suivantes.
- Si le pool se joue encore sur Fantrax pour les alignements, copie-les dans **Saison et données > Importer les alignements (temporaire)** : une ligne par joueur, `équipe ; joueur ; actif` ou `banc`, puis « Analyser » et « Appliquer ».
- Règle des échanges : un échange fait **avant le verrou** de la semaine compte tout de suite pour la nouvelle équipe ; fait **après le verrou**, le joueur garde ses points avec l'ancienne équipe jusqu'au lundi suivant.
- Tu n'as rien d'autre à faire. Si tu vois « ! » sur l'onglet Bettman, va à la section « Si le robot s'arrête ».

## Chaque été, dans cet ordre

1. **Juillet à septembre : les salaires.** Le robot lit les salaires de la prochaine saison sur CapWages chaque matin du 1er juillet au 30 septembre. Rien à faire avant août.
2. **Date limite des keepers (par défaut le 15 août).** Dans **Repêchage et keepers > Keepers : date limite et libération**, vérifie la date. Chaque gérant coche ses 8 keepers dans son alignement. Si une équipe en a moins de 8, complète-les toi-même (le commissaire peut modifier toutes les équipes) : la libération attend que toutes les équipes soient complètes. Après la date limite (23 h 59, heure de Toronto), les joueurs non gardés sont libérés automatiquement la prochaine fois qu'un commissaire ouvre le site connecté. Un bouton permet aussi de les libérer à la main (2 confirmations).
3. **Salaires de la nouvelle saison.** Dans **Saison et données > Importer la saison (CSV)** : clique « Charger le dernier relevé CapWages », vérifie le nombre de joueurs reconnus, écris le nom de la saison (ex. 2027-28), puis « Enregistrer l'import ». Les salaires importés remplacent immédiatement les anciens, sauf ceux que tu as ajustés à la main. Tu peux aussi importer ton propre fichier CSV (gabarit téléchargeable).
4. **Repêchage.** Dans **Repêchage et keepers** : date et heure du repêchage, loterie entre les 3 dernières équipes pour les choix 1 à 3 de la 1re ronde, puis saisie des joueurs choisis (ils vont automatiquement au banc de l'équipe qui repêche).
5. **Paramètres.** Dans **Ligue** : vérifie le plafond salarial, la date limite des échanges (la date de la LNH, annoncée chaque année), le nombre de libérations et le **Pointage** (but, passe, victoire, etc.).
6. **Démarrer la nouvelle saison.** Dans **Saison et données > Nouvelle saison**, quand le robot a chargé les données de la nouvelle saison de la LNH (le bouton se débloque tout seul) : vérifie les 4 dates (début de la saison, fin de la saison régulière, date limite des échanges, date limite des keepers), clique, puis confirme 2 fois. Le site :
   - télécharge d'abord une sauvegarde de toutes les données (garde ce fichier) ;
   - archive le classement final (visible dans le sélecteur de saison, en haut) ;
   - remet à zéro les points et les libérations de chaque équipe (les keepers restent) ;
   - crée les choix de repêchage des deux années suivantes ;
   - applique les nouvelles dates et le nouveau calendrier des semaines.

   Le pointage choisi dans Ligue est repris par le robot au début de chaque saison.

## Si le robot s'arrête

Signe : une alerte rouge dans **Ligue > Robot de mise à jour**, et un « ! » sur l'onglet Bettman. Les points ne bougent plus.

1. Ouvre GitHub, dépôt `chukrod/gardiens-de-piscine`, onglet **Actions**.
2. Si un message dit qu'un workflow est désactivé (GitHub le fait après 60 jours d'inactivité), clique **Enable workflow**.
3. Sinon, ouvre la dernière exécution en rouge de « Mise à jour des points » et lis l'erreur à la fin du journal (une ligne qui commence par `ERREUR`).
4. Clique **Run workflow** pour relancer. Si l'exécution passe au vert, c'est réglé.
5. Si l'erreur revient, c'est probablement que l'API de la LNH ou d'ESPN a changé de format : garde une capture du message et demande de l'aide à un développeur (ou à Claude) en lui donnant le lien du dépôt. Le code est découpé et testé automatiquement (onglet Actions, « Tests du site »).

Pendant une panne, rien n'est perdu : les points se rattrapent tout seuls dès que le robot repart (les points viennent du total de la saison de chaque joueur).

## Sauvegarde et restauration

- **Saison et données > Sauvegarde et restauration > Télécharger une sauvegarde** : un fichier avec les équipes, alignements, échanges, repêchage, réglages et journal. Fais-en une de temps en temps et surtout avant un gros changement (une sauvegarde est faite automatiquement avant « Nouvelle saison »).
- **Restaurer** : choisis le fichier, vérifie la date et la saison affichées, puis confirme 2 fois. Les données actuelles sont remplacées ; une copie de ce qu'il y avait avant est téléchargée au préalable. Le journal est conservé tel quel .

## Commissaires

La liste des commissaires est écrite à deux endroits : `firestore.rules` (fonction `commissaire()`) et `firebase-config.js` (`window.POOL_ADMINS`). Pour ajouter ou retirer quelqu'un, il faut modifier les deux, puis publier les règles à la main dans la console Firebase > Firestore > Règles. Le courriel doit être en minuscules.

## Problèmes fréquents

- **Un gérant ne réussit pas à se connecter** : s'il ouvre le lien dans Messenger ou Facebook, il doit l'ouvrir dans Chrome ou Safari (menu ⋯ > « Ouvrir dans le navigateur »). Si Google est bloqué (ordinateur de travail), il peut se connecter avec courriel + mot de passe, après avoir vérifié son courriel.
- **Une équipe n'est pas réclamée** : le gérant la réclame lui-même à sa première connexion ; sinon, tu peux l'attribuer dans **Équipes et joueurs**.
- **Un joueur manque ou est mal placé** : **Équipes et joueurs > Attribuer un joueur à une équipe** ; pour un salaire différent de celui de la LNH (échange salarial, retenue), utilise les ajustements du commissaire (valables jusqu'à la fin de la saison).
- **Écart de points avec Fantrax** : compare équipe par équipe ; la cause habituelle est un échange ou un alignement fait à des moments différents sur les deux sites.
- **Règles de sécurité Firebase** : le fichier `firestore.rules` du dépôt est la référence. Si un changement est nécessaire, il se publie à la main dans la console Firebase > Firestore > Règles.

## Ce qui demande un développeur

Un changement de format des données de la LNH ou d'ESPN, l'arrivée d'une nouvelle équipe de la LNH (code, logo), une règle qui n'existe pas encore dans les réglages, ou une mise à jour des outils de GitHub (le robot affiche des avertissements quand une version va être retirée).
