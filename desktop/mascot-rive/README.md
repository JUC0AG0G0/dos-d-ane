# Mascotte Dos d’âne

Illustration vectorielle originale, créée pour cette application. Le projet Rive est éditable dans `scene.rml` ; le générateur est `../scripts/create-mascot.mjs`.

- Artboard : `Ane`
- State machine : `Posture`
- View model : `Posture`, instance `Default`
- Propriétés indépendantes : `pitch` (-45 à 70), `forward` (0 à 140), `roll` (-55 à 55), `lateral` (-40 à 40), `yaw` (-60 à 60), `view` (0 profil, 1 face). Les plages dépassent la mesure pour permettre l'exagération.
- Buste : `torsoRoll` (-35 à 35, penché sur le côté, vue de face), `torsoLean` (-30 à 50, penché en avant ; rotation autour des hanches de profil, buste tassé de face), `shoulders` (-30 à 30, inclinaison des épaules par rapport au buste, vue de face). Le buste porte la tête, contre-tournée d'autant (« Contre-roulis tete », « Contre-inclinaison tete ») puisque son orientation est mesurée par rapport à la caméra.
- Zones colorées : `headState`, `neckState`, `shouldersState`, `torsoState` (0 bonne ou inconnue, 50 moyenne en orange, 100 mauvaise en rouge, mélange progressif entre les deux). Elles animent la couleur des formes de la zone (`SolidColor.colorValue`), une couche par zone. Le cou de profil et les épaules de face sont des formes de la couleur du pelage, invisibles tant que la zone va bien.
- Humeur, de 0 à 100 sauf mention : `alert` (sourcils froncés, yeux plissés, bouche crispée, joues rouges, goutte de sueur, éclairs de douleur), `slump` (tête et épaules qui descendent, dos voûté de profil, oreilles tombantes), `shake` (-100 à 100, décalage et rotation de la tête), `joy` (saut, bouche ouverte, oreilles dressées). Le fichier ne contient que des poses fixes : la montée de l'alerte, l'affaissement progressif, la phase du tremblement et la courbe de joie sont calculés par `src/mascot-mood.js`.
- Une propriété d'un objet n'est animée que par une seule couche, sinon les couches s'écrasent. Les effets cumulés passent par des nœuds parents distincts (« Joie », « Tremblement », pivots d'oreilles).
- Trente-sept couches indépendantes, sans scripts embarqués. Le profil montre la rotation verticale de la tête et son avancée ; la face montre aussi le hochement par un raccourcissement de la tête et un déplacement indépendant des yeux et du museau. L'inclinaison latérale peut se combiner au hochement.
- Dos : `src/mascot-pose.js` lit `torsoTilt` (latéral face caméra, avant/arrière de profil selon le sens du regard) et `shoulderTilt`. Quand les hanches sont hors cadre, le haut du dos accompagne l'avancée de la tête (`torsoLean` = 20 % de `forward`) : c'est une illustration du « dos d'âne », pas une mesure.
- Pour chaque côté `left` / `right` : rotations `Upper`, `Lower`, `Wrist` de -180 à 180 ; flexion individuelle `Thumb`, `Index`, `Middle`, `Ring`, `Pinky` de 0 (tendu) à 100 (replié) ; visibilité `ArmVisible` et `HandVisible` de 0 à 1. Par exemple `leftMiddle` pilote uniquement le majeur gauche de l'image. Aucune catégorie de geste n'est imposée : main ouverte, poing, V et majeur levé utilisent les mêmes cinq valeurs de flexion.
- Convention géométrique : `left` désigne la gauche de l'image, pas le côté anatomique. Les angles sont locaux, positifs dans le sens horaire. Les deux segments du bras pointent vers le bas à 0° ; au poignet, les doigts pointent vers le haut à 0°. La rotation absolue de la main est donc `Upper + Lower + Wrist`. Les épaules de face sont en (89,137) et (151,137), le bras mesure 24 unités, l'avant-bras 22. En profil, les épaules sont en (91,133) et (110,133), avec les mêmes articulations. Les doigts restent dans l'artboard 240×240 même quand les bras sont tendus horizontalement.
- Les rotations des bras utilisent des étapes de 45° pour éviter l'ambiguïté de mélange entre deux angles séparés de 180°. La flexion des doigts se représente par un raccourcissement progressif et le repli du pouce ; ce dessin reste une projection stylisée, pas une main en 3D. Bras et mains sont masqués par défaut tant que le suivi correspondant est absent.
- Les rotations sont en degrés en interne seulement ; l'interface n'affiche pas de degrés. L'avancée est normalisée selon la source (3D MediaPipe ou ratio de profil). La vue frontale illustre cette avancée par un léger changement d'échelle : ce n'est pas une reconstruction 3D.
- Le composant lit la dernière mesure par référence à chaque frame visible, sans attendre les textes React. Filtre visuel exponentiel de 35 ms, sans file de transitions ; la cadence d'inférence reste adaptée aux performances du PC.

## Exagération des mauvaises postures

La mascotte caricature volontairement les mauvaises postures pour qu'elles se voient d'un coup d'œil, y compris en vue compacte. `src/mascot-pose.js` garde la mesure fidèle. `exaggeratePose` (`src/mascot-mood.js`) n'amplifie que les axes des régions en défaut (tête, cou, épaules, buste ; l'inclinaison du dos suit aussi le cou), jusqu'à ×2,2 et avec un plancher caricatural en mauvaise posture, et garde le sens du mouvement réel. `nextMood` lit l'état stabilisé du suivi :

- l'alerte monte en 1,5 s (100 en mauvaise posture, 45 en posture moyenne) et redescend en 0,8 s ;
- l'âne s'affaisse et tremble de plus en plus fort et vite pendant 20 s de mauvaise posture ;
- après au moins 2,5 s de gêne, revenir à une bonne posture déclenche un saut de joie d'environ 1 s ;
- avec `prefers-reduced-motion`, les expressions restent mais il n'y a ni tremblement ni saut.

Un halo autour de la mascotte (`data-mood` : `bad`, `warning`, `joy`, `calm`) complète l'effet.

## Compilation

Pour contrôler un état, forcer des valeurs du view model au moment de la capture :

```powershell
rive desktop/mascot-rive --screenshot --advance=2 --data=view=0 --data=alert=100 --data=slump=100
```

Compilation avec Rive CLI 1.5.1 :

```text
rive desktop/mascot-rive --verify
rive inspect desktop/mascot-rive --summary
rive desktop/mascot-rive --once
```

Copier ensuite `build/mascot-rive.riv` vers `../public/mascot/ane.riv`. Le fichier compilé est livré avec l’application, ainsi que le runtime WASM local. La mascotte illustre les signaux visibles de tête, de nuque, d'épaules et de buste ; sans hanches visibles, le dos n'est qu'illustré (voir plus haut). L’animation se suspend lorsque la fenêtre est masquée, tandis que la détection continue.
