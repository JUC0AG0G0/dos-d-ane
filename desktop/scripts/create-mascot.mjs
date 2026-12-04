// Original vector artwork. Regenerate scene.rml, then compile with the Rive CLI.
import { writeFile } from "node:fs/promises";
const ink = "FF244C40",
  coat = "FF86B99D",
  light = "FFDCECDD",
  mane = "FF41675A",
  pink = "FFDDAF9F",
  // Signes d'alerte : contrastés pour rester lisibles dans la vue compacte.
  red = "FFE5484D",
  orange = "FFF29A38",
  blush = "FFEF7C70",
  sweat = "FF5AA9E6";
// Zones en défaut : le pelage passe à l'orange (posture moyenne) puis au
// rouge (mauvaise posture). Les parties sombres (crinière, dos) gardent un
// ton plus foncé pour rester distinctes.
const tints = {
  coat: [coat, "FFF4A54A", "FFEC5F5A"],
  mane: [mane, "FFC97A22", "FFB3302E"],
};
function shape(
  name,
  x,
  y,
  w,
  h,
  color,
  { rect = false, rotation = 0, id = "", radius = 8, paint = "" } = {},
) {
  return `<Shape name="${name}" x="${x}" y="${y}" rotation="${rotation}" ${id ? `id="0:${id}"` : ""}><${rect ? "Rectangle" : "Ellipse"} width="${w}" height="${h}" originX="0.5" originY="0.5" ${rect ? `cornerRadiusTL="${radius}"` : ""}/><Fill><SolidColor ${paint ? `id="0:${paint}"` : ""} colorValue="${color}"/></Fill></Shape>`;
}
function key(id, property, value) {
  return `<KeyedObject objectId="0:${id}"><KeyedProperty propertyKey="${property}"><KeyFrameDouble value="${value}"/></KeyedProperty></KeyedObject>`;
}
// 37 : SolidColor.colorValue, qui demande une KeyFrameColor.
function colorKey(id, value) {
  return `<KeyedObject objectId="0:${id}"><KeyedProperty propertyKey="37"><KeyFrameColor value="${value}"/></KeyedProperty></KeyedObject>`;
}
// Couleur d'une zone : 0 bonne, 50 moyenne, 100 mauvaise.
const regionPaints = {
  head: [
    [600, "coat"],
    [601, "coat"],
    [602, "coat"],
    [603, "coat"],
    [604, "coat"],
  ],
  neck: [
    [610, "coat"],
    [611, "coat"],
    [612, "mane"],
  ],
  shoulders: [
    [620, "coat"],
    [621, "coat"],
  ],
  torso: [
    [630, "coat"],
    [631, "coat"],
    [632, "mane"],
  ],
};
const regionAxis = (region) => [
  `${region}State`,
  [0, 50, 100],
  (v) =>
    regionPaints[region]
      .map(([id, tone]) => colorKey(id, tints[tone][v / 50]))
      .join(""),
];
// Clés de propriété : 13 x, 14 y, 15 rotation, 16 scaleX, 17 scaleY,
// 18 opacité. Une propriété d'un objet n'est animée que par une seule
// couche : sinon les couches s'écrasent. Les effets qui se cumulent passent
// donc par des nœuds parents distincts.
const rad = (degrees) => (degrees * Math.PI) / 180;
// Éclair de douleur : trois traits en zigzag autour d'un pivot.
function zigzag(name, id, x, y, color, rotation = 0) {
  return `<Node name="${name}" id="0:${id}" x="${x}" y="${y}" rotation="${rotation}">
    ${shape(`${name} haut`, -2.5, -8, 3.6, 12, color, { rect: true, rotation: 0.65, radius: 1.8 })}
    ${shape(`${name} milieu`, 1.5, 0, 3.6, 12, color, { rect: true, rotation: -0.65, radius: 1.8 })}
    ${shape(`${name} bas`, -2.5, 8, 3.6, 12, color, { rect: true, rotation: 0.65, radius: 1.8 })}
  </Node>`;
}
// Bouche crispée : un accent circonflexe, visible seulement en alerte.
function frown(name, id, x, y, rotation = 0) {
  return `<Node name="${name}" id="0:${id}" x="${x}" y="${y}" rotation="${rotation}">
    ${shape(`${name} gauche`, -3.5, 0, 9, 3, mane, { rect: true, rotation: -0.45, radius: 1.5 })}
    ${shape(`${name} droite`, 3.5, 0, 9, 3, mane, { rect: true, rotation: 0.45, radius: 1.5 })}
  </Node>`;
}
// An arm has three local pivots: shoulder, elbow, wrist. Both arm segments
// point down at 0 degrees; the palm's fingers point up at wrist 0 degrees.
const armRigs = [
  { side: "left", base: 1000, x: 89, y: 137, thumb: 1, profile: false },
  { side: "right", base: 1100, x: 151, y: 137, thumb: -1, profile: false },
  { side: "left", base: 1200, x: 91, y: 133, thumb: 1, profile: true },
  { side: "right", base: 1300, x: 110, y: 133, thumb: -1, profile: true },
];
const fingers = [
  ["Thumb", 13, 13],
  ["Index", 8, 17],
  ["Middle", 1, 21],
  ["Ring", -6, 18],
  ["Pinky", -12, 14],
];
function arm({ side, base, x, y, thumb, profile }) {
  const color = profile && side === "left" ? "FF729A85" : coat;
  return `<Node name="${side} arm ${profile ? "profile" : "front"}" id="0:${base}" x="${x}" y="${y}">
    <Node name="${side} shoulder" id="0:${base + 1}">
      <Node name="${side} elbow" id="0:${base + 2}" y="24">
        <Node name="${side} wrist" id="0:${base + 3}" y="22">
          <Node name="${side} hand visibility" id="0:${base + 4}">
            ${fingers
              .map(
                (
                  [name, fx, len],
                  i,
                ) => `<Node name="${side} ${name}" id="0:${base + 10 + i}" x="${fx * thumb}" y="${i === 0 ? -7 : -17}" rotation="${i === 0 ? thumb * 0.55 : 0}">
              ${shape(`${name} nail`, 0, -len + 3, 3, 4, light)}
              ${shape(`${name} finger`, 0, -len / 2, 5.3, len + 3, color, { rect: true, radius: 2.6 })}
            </Node>`,
              )
              .join("")}
            ${shape("Palm detail", 0, -10, 13, 10, light)}
            ${shape("Palm", -1, -10, 27, 25, color, { rect: true, radius: 8 })}
            ${shape("Wrist", 0, 0, 10, 13, color, { rect: true, radius: 4 })}
          </Node>
        </Node>
        ${shape("Elbow", 0, 0, 13, 13, color)}
        ${shape("Forearm", 0, 11, 11, 25, color, { rect: true, radius: 5.5 })}
      </Node>
      ${shape("Shoulder", 0, 0, 15, 15, color)}
      ${shape("Upper arm", 0, 12, 14, 27, color, { rect: true, radius: 7 })}
    </Node>
  </Node>`;
}
const axes = [
  // In front view, foreshortening plus separate muzzle/eye movement makes
  // nodding readable. Roll is on a separate parent, so both motions combine.
  [
    "pitch",
    [-45, 0, 70],
    (v) =>
      key(21, 15, (v * Math.PI) / 180) +
      key(92, 14, v * 0.28) +
      key(92, 17, 1 - Math.abs(v) * 0.005) +
      key(93, 14, v * 0.24) +
      key(94, 14, v * 0.34),
  ],
  [
    "forward",
    [0, 140],
    (v) =>
      key(21, 13, v * 0.28) +
      key(29, 15, rad(v * 0.3)) +
      key(29, 17, 1 + v * 0.003) +
      key(90, 16, 1 + v * 0.0012) +
      key(90, 17, 1 + v * 0.0012),
  ],
  ["roll", [-55, 0, 55], (v) => key(90, 15, (v * Math.PI) / 180)],
  ["lateral", [-40, 0, 40], (v) => key(90, 13, v * 0.6)],
  ["yaw", [-60, 0, 60], (v) => key(91, 13, v * 0.23)],
  ["view", [0, 1], (v) => key(80, 18, v) + key(81, 18, 1 - v)],
  // Buste : il pivote autour des hanches et porte la tête. La tête est
  // contre-tournée d'autant, car son orientation est mesurée par rapport à
  // la caméra, pas par rapport au buste.
  [
    "torsoRoll",
    [-35, 0, 35],
    (v) => key(520, 15, rad(v)) + key(525, 15, -rad(v)),
  ],
  // Penché en avant : rotation autour des hanches de profil ; de face, le
  // buste se tasse vers l'écran.
  [
    "torsoLean",
    [-30, 0, 50],
    (v) =>
      key(24, 15, rad(v)) +
      key(28, 15, -rad(v)) +
      key(520, 17, 1 - Math.max(0, v) * 0.0035) +
      key(520, 16, 1 + Math.max(0, v) * 0.0015),
  ],
  // Épaules inclinées par rapport au buste (vue de face seulement).
  [
    "shoulders",
    [-30, 0, 30],
    (v) => key(522, 15, rad(v)) + key(524, 15, rad(v)),
  ],
  regionAxis("head"),
  regionAxis("neck"),
  regionAxis("shoulders"),
  regionAxis("torso"),
  // Mauvaise posture : sourcils froncés, yeux plissés, bouche crispée, joues
  // rouges, sueur et éclairs de douleur.
  [
    "alert",
    [0, 100],
    (v) => {
      const on = v / 100,
        pop = 0.5 + v * 0.007;
      return (
        key(506, 18, on) +
        key(506, 15, rad(v * 0.3)) +
        key(507, 18, on) +
        key(507, 15, -rad(v * 0.3)) +
        key(504, 17, 1 - v * 0.0055) +
        key(505, 17, 1 - v * 0.0055) +
        key(508, 18, 1 - on) +
        key(509, 18, on) +
        key(511, 18, on * 0.85) +
        key(512, 18, on * 0.85) +
        key(513, 18, on) +
        key(513, 14, -24 + v * 0.1) +
        [514, 515, 516, 540, 541]
          .map((id) => key(id, 18, on) + key(id, 16, pop) + key(id, 17, pop))
          .join("") +
        key(534, 18, on) +
        key(534, 15, 0.1 + rad(v * 0.25)) +
        key(25, 17, 1 - v * 0.0055) +
        key(535, 18, 1 - on) +
        key(536, 18, on) +
        key(538, 18, on * 0.85) +
        key(539, 18, on) +
        key(539, 14, -26 + v * 0.1)
      );
    },
  ],
  // Affaissement : tête et épaules qui descendent, dos voûté de profil,
  // oreilles tombantes. Caricature volontaire, réservée aux mauvaises postures.
  [
    "slump",
    [0, 100],
    (v) =>
      key(90, 14, v * 0.15) +
      key(1000, 14, 137 + v * 0.16) +
      key(1100, 14, 137 + v * 0.16) +
      key(517, 14, 133 + v * 0.12) +
      key(517, 17, 1 - v * 0.003) +
      key(518, 17, 1 - v * 0.0012) +
      key(519, 17, 1 - v * 0.0015) +
      key(502, 15, -rad(v * 0.45)) +
      key(503, 15, rad(v * 0.45)) +
      key(20, 15, rad(v * 0.22)) +
      key(20, 14, -49 + v * 0.1) +
      key(1200, 13, 91 + v * 0.12) +
      key(1200, 14, 133 + v * 0.14) +
      key(1300, 13, 110 + v * 0.12) +
      key(1300, 14, 133 + v * 0.14) +
      key(532, 15, -rad(v * 0.45)) +
      key(533, 15, -rad(v * 0.45)),
  ],
  // Tremblement : la phase est calculée par l'application à chaque image.
  [
    "shake",
    [-100, 0, 100],
    (v) =>
      key(501, 13, v * 0.05) +
      key(501, 15, rad(v * 0.09)) +
      key(531, 13, v * 0.04) +
      key(531, 15, rad(v * 0.08)),
  ],
  // Joie après une correction : petit saut, bouche ouverte, oreilles dressées.
  [
    "joy",
    [0, 100],
    (v) =>
      key(500, 14, -v * 0.16) +
      key(510, 18, v / 100) +
      key(502, 17, 1 + v * 0.0018) +
      key(503, 17, 1 + v * 0.0018) +
      key(530, 14, -v * 0.14) +
      key(537, 18, v / 100) +
      key(532, 17, 1 + v * 0.0018) +
      key(533, 17, 1 + v * 0.0018),
  ],
];
for (const side of ["left", "right"]) {
  const rigs = armRigs.filter((r) => r.side === side);
  // Adjacent samples stay below a half-turn to avoid ambiguous rotation
  // interpolation when Rive blends a negative angle into its neutral pose.
  for (const [joint, offset] of [
    ["Upper", 1],
    ["Lower", 2],
    ["Wrist", 3],
  ])
    axes.push([
      `${side}${joint}`,
      [-180, -135, -90, -45, 0, 45, 90, 135, 180],
      (v) =>
        rigs.map((r) => key(r.base + offset, 15, (v * Math.PI) / 180)).join(""),
    ]);
  for (const [i, [name]] of fingers.entries())
    axes.push([
      `${side}${name}`,
      [0, 100],
      (v) =>
        rigs
          .map(
            (r) =>
              key(r.base + 10 + i, 17, 1 - v * 0.0078) +
              key(r.base + 10 + i, 14, (i === 0 ? -7 : -17) + v * 0.025) +
              (i === 0
                ? key(r.base + 10, 15, r.thumb * (0.55 - v * 0.009))
                : ""),
          )
          .join(""),
    ]);
  axes.push([
    `${side}ArmVisible`,
    [0, 1],
    (v) => rigs.map((r) => key(r.base, 18, v)).join(""),
  ]);
  axes.push([
    `${side}HandVisible`,
    [0, 1],
    (v) => rigs.map((r) => key(r.base + 4, 18, v)).join(""),
  ]);
}
const animations = axes
  .map(([name, values, keys], i) =>
    values
      .map(
        (value, j) =>
          `<LinearAnimation name="${name} ${value}" id="0:${10000 + i * 10 + j}" duration="60" loopValue="loop">${keys(value)}</LinearAnimation>`,
      )
      .join(""),
  )
  .join("");
const layers = axes
  .map(
    ([name, values], i) =>
      `<StateMachineLayer name="${name}" id="0:${20000 + i}"><AnyState x="400" y="-100"/><ExitState x="600" y="-100"/><EntryState x="0" y="0"><StateTransition stateToId="0:${20100 + i}"/></EntryState><BlendState1DViewModel x="200" y="0" id="0:${20100 + i}"><BindablePropertyNumber><DataBindContext sourcePathIds="0:40-0:${30000 + i}" propertyKey="636"/></BindablePropertyNumber>${values.map((v, j) => `<BlendAnimation1D animationId="0:${10000 + i * 10 + j}" value="${v}"/>`).join("")}</BlendState1DViewModel></StateMachineLayer>`,
  )
  .join("");
const scene = `<Rive version="1" kind="fragment">
<Artboard name="Ane" id="0:2" width="240" height="240" styleId="0:3" defaultStateMachineId="0:7" viewModelId="0:40" viewModelInstanceId="0:41">
  <LayoutComponentStyle name="Artboard Style" id="0:3"/>
  <Node name="Face" id="0:80">
    ${zigzag("Eclair cou gauche", 514, 70, 132, red, -0.35)}
    ${zigzag("Eclair cou droit", 515, 170, 132, red, 0.35)}
    ${zigzag("Eclair tete", 516, 170, 42, orange, 0.5)}
    <Node name="Joie face" id="0:500">
    <Node name="Buste face" id="0:520" x="120" y="212">
    <Node name="Buste face contenu" id="0:521" x="-120" y="-212">
    <Node name="Bras face" id="0:522" x="120" y="140">
    <Node name="Bras face contenu" id="0:523" x="-120" y="-140">
    ${armRigs
      .filter((r) => !r.profile)
      .map(arm)
      .join("")}
    </Node>
    </Node>
    <Node name="Contre-roulis tete" id="0:525" x="120" y="85">
    <Node name="Tremblement face" id="0:501">
    <Node name="Tete de face" id="0:90">
      ${shape("Goutte face", 38, -24, 10, 14, sweat, { id: 513 })}
      <Node name="Regard vertical" id="0:92">
        <Node name="Rotation du visage" id="0:91">
        ${shape("Sourcil gauche", -16, -17, 15, 4, ink, { rect: true, radius: 2, id: 506 })}
        ${shape("Sourcil droit", 16, -17, 15, 4, ink, { rect: true, radius: 2, id: 507 })}
        <Node name="Inclinaison des yeux" id="0:93">
          ${shape("Oeil gauche", -16, -5, 6, 9, ink, { id: 504 })}
          ${shape("Oeil droit", 16, -5, 6, 9, ink, { id: 505 })}
        </Node>
        <Node name="Inclinaison du museau" id="0:94">
          ${shape("Narine gauche", -9, 20, 4, 4, mane)}
          ${shape("Narine droite", 9, 20, 4, 4, mane)}
          ${shape("Sourire face", 0, 28, 13, 3, mane, { rect: true, radius: 2, id: 508 })}
          ${frown("Bouche crispee face", 509, 0, 29)}
          <Node name="Bouche ouverte face" id="0:510" x="0" y="29">
            ${shape("Langue face", 0, 2, 8, 4, pink)}
            ${shape("Bouche face", 0, 0, 15, 10, mane)}
          </Node>
          ${shape("Museau face", 0, 22, 51, 29, light)}
        </Node>
        ${shape("Joue rouge gauche", -25, 12, 13, 8, blush, { id: 511 })}
        ${shape("Joue rouge droite", 25, 12, 13, 8, blush, { id: 512 })}
        </Node>
        ${shape("Tete face", 0, 0, 67, 80, coat, { paint: 600 })}
        <Node name="Oreille gauche pivot" id="0:502" x="-22" y="-28">
          ${shape("Oreille gauche rose", 0, -27, 8, 35, pink, { rotation: -0.18 })}
          ${shape("Oreille gauche face", 0, -25, 17, 56, coat, { rotation: -0.18, paint: 601 })}
        </Node>
        <Node name="Oreille droite pivot" id="0:503" x="22" y="-28">
          ${shape("Oreille droite rose", 0, -27, 8, 35, pink, { rotation: 0.18 })}
          ${shape("Oreille droite face", 0, -25, 17, 56, coat, { rotation: 0.18, paint: 602 })}
        </Node>
      </Node>
    </Node>
    </Node>
    </Node>
    ${shape("Cou face", 120, 133, 28, 43, coat, { id: 517, paint: 610 })}
    ${shape("Ventre face", 120, 176, 41, 59, light, { id: 519 })}
    <Node name="Epaules face" id="0:524" x="120" y="141">
      ${shape("Epaule gauche face", -27, 2, 32, 25, coat, { rotation: -0.35, paint: 620 })}
      ${shape("Epaule droite face", 27, 2, 32, 25, coat, { rotation: 0.35, paint: 621 })}
    </Node>
    ${shape("Corps face", 120, 171, 80, 92, coat, { id: 518, paint: 630 })}
    </Node>
    </Node>
    ${shape("Sabot gauche face", 97, 218, 27, 15, ink, { rect: true })}
    ${shape("Sabot droit face", 143, 218, 27, 15, ink, { rect: true })}
    </Node>
    ${shape("Ombre face", 120, 233, 125, 8, "1C41675A")}
  </Node>
  <Node name="Profil" id="0:81">
  ${zigzag("Eclair nuque", 540, 62, 104, red, -0.4)}
  ${zigzag("Eclair tete profil", 541, 66, 58, orange, -0.2)}
  <Node name="Joie profil" id="0:530">
  <Node name="Assis" x="96" y="171">
    <Node name="Inclinaison du buste" id="0:24">
    <Node name="Bras profil" id="0:26" x="-96" y="-171">
    ${armRigs
      .filter((r) => r.profile)
      .reverse()
      .map(arm)
      .join("")}
    </Node>
    <Node name="Haut du dos" id="0:20" y="-49">
      <Node name="Contre-inclinaison tete" id="0:28" x="1" y="-36">
      <Node name="Tremblement profil" id="0:531">
      <Node name="Tete" id="0:21">
        ${shape("Goutte profil", -16, -26, 10, 14, sweat, { id: 539 })}
        ${shape("Sourcil profil", 15, -18, 13, 4, ink, { rect: true, radius: 2, rotation: 0.1, id: 534 })}
        ${shape("Reflet", 16, -11, 3, 4, "FFFFFFFF")}
        ${shape("Oeil", 15, -9, 7, 10, ink, { id: 25 })}
        ${shape("Narine", 40, 8, 4, 5, mane, { rotation: -0.3 })}
        ${shape("Sourire", 32, 18, 14, 3, mane, { rect: true, rotation: 0.08, radius: 2, id: 535 })}
        ${frown("Bouche crispee profil", 536, 32, 19, 0.08)}
        <Node name="Bouche ouverte profil" id="0:537" x="33" y="19">
          ${shape("Langue profil", 0, 2, 7, 4, pink)}
          ${shape("Bouche profil", 0, 0, 14, 9, mane)}
        </Node>
        ${shape("Joue rouge", 6, 7, 14, 9, blush, { id: 538 })}
        ${shape("Joue", 6, 7, 10, 7, pink)}
        ${shape("Museau", 28, 11, 43, 29, light, { rotation: -0.15 })}
        ${shape("Visage", 0, 0, 49, 61, coat, { rotation: -0.17, paint: 603 })}
        <Node name="Oreille proche pivot" id="0:532" x="-8" y="-20">
          ${shape("Oreille proche interieur", 3, -23, 7, 31, pink, { rotation: -0.14 })}
          ${shape("Oreille proche", 3, -22, 14, 48, coat, { rotation: -0.14, paint: 604 })}
        </Node>
        <Node name="Oreille loin pivot" id="0:533" x="-18" y="-18">
          ${shape("Oreille loin", -4, -21, 12, 44, mane, { rotation: -0.32 })}
        </Node>
        ${shape("Criniere", -22, -3, 14, 42, mane, { rotation: -0.2, paint: 612 })}
      </Node>
      </Node>
      </Node>
      <Node name="Cou profil pivot" id="0:29" x="-4" y="-8">
        ${shape("Cou profil", 0, -15, 26, 38, coat, { rotation: 0.12, paint: 611 })}
      </Node>
      ${shape("Ventre", 17, 16, 22, 51, light, { rotation: 0.1 })}
      ${shape("Poitrine", 4, 10, 53, 81, coat, { rotation: 0.1, paint: 631 })}
      ${shape("Dos", -18, 7, 13, 60, mane, { rotation: 0.06, paint: 632 })}
    </Node>
    </Node>
    ${shape("Cuisse", 15, 1, 64, 32, coat, { rotation: 0.03 })}
    ${shape("Jambe", 42, 28, 16, 51, coat, { rect: true, rotation: 0.08, radius: 8 })}
    ${shape("Sabot", 51, 51, 33, 14, ink, { rect: true, radius: 6 })}
    ${shape("Queue", -32, 4, 32, 10, mane, { rect: true, rotation: 0.4, radius: 5 })}
    ${shape("Queue bout", -46, -2, 16, 13, ink, { rotation: 0.4 })}
  </Node>
  </Node>
  ${shape("Assise", 106, 188, 95, 9, "FFA9C5B4", { rect: true, radius: 4 })}
  ${shape("Pied chaise", 85, 209, 7, 39, "FFA9C5B4", { rect: true, radius: 3 })}
  ${shape("Pied chaise droit", 138, 208, 7, 37, "FFA9C5B4", { rect: true, radius: 3 })}
  ${shape("Ombre", 118, 231, 141, 9, "1C41675A")}
  </Node>
  <StateMachine name="Posture" id="0:7">${layers}</StateMachine>
  ${animations}
</Artboard>
<ViewModel name="Posture" id="0:40" defaultInstanceId="0:41">${axes.map(([name], i) => `<ViewModelPropertyNumber name="${name}" id="0:${30000 + i}"/>`).join("")}<ViewModelInstance exports="true" name="Default" id="0:41">${axes.map(([name], i) => `<ViewModelInstanceNumber propertyValue="${name === "view" ? 1 : 0}" viewModelPropertyId="0:${30000 + i}"/>`).join("")}</ViewModelInstance></ViewModel>
</Rive>`;
await writeFile(new URL("../mascot-rive/scene.rml", import.meta.url), scene);
