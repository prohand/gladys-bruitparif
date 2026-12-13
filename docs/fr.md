# Bruitparif

Suivez dans Gladys le bruit ambiant mesuré par les stations de [Bruitparif](https://www.bruitparif.fr/), l'observatoire du bruit en Île-de-France. L'intégration lit les mesures de la plateforme en ligne [Rumeur](https://rumeur.bruitparif.fr/) : elle fonctionne via Internet (cloud) et ne couvre que l'Île-de-France.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Bruitparif** et cliquez sur **Installer**. L'intégration demande l'accès à la position de vos maisons : elle s'en sert pour trouver la station la plus proche.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

- **Jeton d'accès Rumeur** (obligatoire) : le jeton d'accès à l'API de la plateforme Rumeur, fourni par Bruitparif. Il est stocké comme un secret et n'apparaît jamais dans les logs.
- **Stations** : les identifiants des stations à suivre, séparés par des virgules (par exemple `77440-MARY-TANCROU`). Le bouton **Trouver une station** cherche une station par commune, rue ou identifiant. Laissez le champ vide pour suivre la station active la plus proche de chaque maison localisée dans Gladys.
- **Seuil de bruit** (65 dB(A) par défaut) : niveau LAeq 15 minutes au-delà duquel le bruit est jugé élevé (déclencheurs de scène, couleurs du tableau de bord).
- **Intervalle de rafraîchissement** (900 s par défaut, de 300 à 3600 s) : les niveaux sont agrégés par 15 minutes, lire plus souvent n'apporte rien.

Le bouton **Tester la connexion** vérifie le jeton et signale un identifiant de station inconnu.

## Utilisation

Chaque station suivie apparaît dans l'onglet **Découverte** de l'intégration ; ajoutez-la pour créer son appareil. Il porte quatre capteurs de bruit, avec historique :

- **LAeq 15 min** : niveau sonore équivalent pondéré A sur la dernière période de 15 minutes, en dB(A) ;
- **LAmax 15 min** et **LAmin 15 min** : niveaux sur 1 seconde le plus fort et le plus faible de la période ;
- **Indice Harmonica** : indice de bruit de Bruitparif, de 0 (calme) à 10 (très bruyant), calculé par heure.

Les valeurs sont datées de la période mesurée. La plateforme publie avec un léger différé : comptez quelques minutes après la fin d'une période.

## Scènes et tableaux de bord

**Déclencheurs** (filtrables par station) :

- **Bruit au-dessus du seuil** : le LAeq 15 minutes passe au-dessus du seuil configuré. Variables : nom de la station, niveau, seuil.
- **Bruit revenu sous le seuil** : le LAeq repasse sous le seuil. Mêmes variables.
- **Nouvelle mesure de bruit** : une station publie une nouvelle période. Variables : nom de la station, LAeq, LAmax, LAmin, date de la mesure.
- **Station sans données** : une station n'a rien publié depuis 2 heures. Variables : nom de la station, date de la dernière mesure.

Un déclencheur est émis une fois par changement, jamais à chaque lecture. Après un redémarrage, la première mesure sert de référence : elle ne déclenche pas de franchissement de seuil.

**Action** : **Lire le bruit d'une station** récupère tout de suite les derniers niveaux d'une station. Ses résultats (mesure disponible, LAeq, LAmax, LAmin, indice Harmonica, date, au-dessus du seuil) sont utilisables par les actions suivantes de la scène.

**Widget** : **Bruit ambiant** affiche en direct le LAeq des stations suivies, leur courbe sur 24 heures et, pour chacune, le dernier niveau coloré selon le seuil (vert, orange à moins de 5 dB du seuil, rouge au-dessus). Choisissez une station dans ses réglages pour voir son détail (LAeq, LAmax, indice Harmonica). Le bouton **Actualiser** relit les stations.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-bruitparif/issues).
