/* Nissens slede med ni reinsdyr: et alternativ til flyet (I bytter, se game.ts). Flymodellen er den samme.
 *
 * SYNTETISK alt sammen. Størrelsen er omtrent sann (en rein er 1,9 m lang, hele spannet 19 m), ikke forstørret
 * som morofigurene. Modellen er tegnet som flyet: y opp, forsiden mot -z, og y = 0 er det som står på bakken
 * (meiene og klovene), siden flyets høyde (P.alt) er hjulenes høyde.
 */
import * as THREE from "three";

/** Fra sledens bakkant til Rudolfs nese (m). Kameraet og skyggen retter seg etter disse. */
export const SLEIGH_REAR_M = 2.8, SLEIGH_FRONT_M = 16.9;
/** Nissens øyne: høyde over meiene og avstand bak sledens midtpunkt (m). Kameraet sitter der i nissens utsikt. */
export const SANTA_EYE_M = { up: 2.55, back: 0.4 };
/** Radene med reinsdyr: avstand foran sledens midtpunkt (m). Rudolf går alene forrest. */
const ROWS_M = [4.6, 7.2, 9.8, 12.4], RUDOLF_M = 15.2;

const RED = 0xb8141e, DARK_RED = 0x7c0d15, GOLD = 0xe2b93b, GREEN = 0x1f6b3a, WHITE = 0xf4f4f0, BLACK = 0x18181c, SKIN = 0xf0c8a8;
const FUR = 0x8a6242, FUR_DARK = 0x5a3a22, FUR_LIGHT = 0xd9c8a8, ANTLER = 0xcdbb95, LEATHER = 0x3a2414, SACK = 0x7a5230;

const mats = new Map<number, THREE.MeshLambertMaterial>();
/** Ett materiale per farge. Litt egenglød, så sleden ikke blir svart i mørketida. */
const mat = (c: number): THREE.MeshLambertMaterial => {
  let m = mats.get(c);
  if (!m) mats.set(c, (m = new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.12, side: THREE.DoubleSide })));
  return m;
};
const glow = (c: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: c, fog: false });

type V3 = [number, number, number];

function part(g: THREE.Object3D, geo: THREE.BufferGeometry, c: number | THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, typeof c === "number" ? mat(c) : c);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sph = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz);

const UP = new THREE.Vector3(0, 1, 0);
/** En stang fra a til b (radius ra i a, rb i b): slipper å regne ut dreiningen for hånd. */
function rod(g: THREE.Object3D, a: V3, b: V3, ra: number, c: number | THREE.Material, rb = ra, sides = 8): THREE.Mesh {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, d.length(), sides), typeof c === "number" ? mat(c) : c);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  g.add(m);
  return m;
}
/** Et rør langs en myk kurve gjennom punktene. */
const tube = (g: THREE.Object3D, pts: V3[], r: number, c: number): THREE.Mesh =>
  part(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pts.length * 6, r, 6), c);

/** Beinas utslag (rad, positiv = klova framover) i galopp. `phase` løper 2π per sprang; forbeina og bakbeina
 *  går i hver sin halvdel, og venstre og høyre litt forskjøvet, slik et dyr i galopp setter dem ned. */
export function legSwing(phase: number, front: boolean, left: boolean): number {
  return 0.75 * Math.sin(phase + (front ? 0 : Math.PI * 0.85) + (left ? 0.5 : 0));
}

/** En pakke med bånd i kryss og sløyfe, lagt i gruppa `g` med midten i gruppas origo. */
function giftBox(g: THREE.Group, size: number, paper: number, ribbon: number): THREE.Group {
  part(g, box(size, size, size), paper);
  part(g, box(size * 1.03, size * 1.03, size * 0.16), ribbon);
  part(g, box(size * 0.16, size * 1.03, size * 1.03), ribbon);
  part(g, sph(size * 0.14), ribbon, 0, size * 0.56, 0); // sløyfe
  return g;
}

interface Deer { obj: THREE.Group; legs: { hip: THREE.Group; knee: THREE.Group; front: boolean; left: boolean }[]; offset: number }

/** Ett reinsdyr med klovene i y = 0 og mulen mot -z. Rudolf har lysende rød mule. */
function reindeer(parent: THREE.Object3D, x: number, z: number, rudolf: boolean, offset: number): Deer {
  const g = group(parent, x, 0, z);
  part(g, sph(0.36, 1, 1.05, 2.5), FUR, 0, 1.2, 0); // kropp, 1,8 m lang
  part(g, sph(0.3, 1, 1.1, 1), FUR_LIGHT, 0, 1.08, -0.72); // lys bringe
  part(g, sph(0.33, 1, 0.5, 2.2), FUR_DARK, 0, 1.42, 0.05); // mørkere rygg
  part(g, sph(0.11), WHITE, 0, 1.36, 0.92); // hale
  rod(g, [0, 1.3, -0.72], [0, 1.82, -1.08], 0.21, FUR, 0.14); // hals
  part(g, sph(0.2, 0.9, 1, 1.1), FUR_LIGHT, 0, 1.38, -0.86); // halsskjegg
  part(g, sph(0.17, 1, 1, 1.25), FUR, 0, 1.9, -1.16); // hode
  rod(g, [0, 1.88, -1.24], [0, 1.8, -1.52], 0.12, FUR, 0.085); // snute
  part(g, sph(rudolf ? 0.1 : 0.06), rudolf ? glow(0xff2a1a) : mat(BLACK), 0, 1.8, -1.56); // mule
  for (const s of [-1, 1]) {
    part(g, sph(0.03), BLACK, s * 0.13, 1.96, -1.27); // øyne
    part(g, new THREE.ConeGeometry(0.06, 0.2, 6), FUR, s * 0.2, 1.98, -1.05, 0, 0, s * -1.2); // ører
    // Gevir: en stang som bøyer seg bakover og så fram, med takker
    const a: V3 = [s * 0.08, 2.04, -1.1], b: V3 = [s * 0.3, 2.42, -0.92], c: V3 = [s * 0.42, 2.78, -1.02], d: V3 = [s * 0.4, 3.0, -1.28];
    rod(g, a, b, 0.035, ANTLER, 0.03, 6);
    rod(g, b, c, 0.03, ANTLER, 0.025, 6);
    rod(g, c, d, 0.025, ANTLER, 0.015, 6);
    rod(g, a, [s * 0.14, 2.14, -1.46], 0.025, ANTLER, 0.012, 6); // øyetakk, framover
    rod(g, b, [s * 0.5, 2.5, -0.62], 0.025, ANTLER, 0.012, 6); // baktakk
    rod(g, c, [s * 0.62, 2.96, -0.9], 0.022, ANTLER, 0.01, 6);
    rod(g, c, [s * 0.28, 2.98, -0.86], 0.022, ANTLER, 0.01, 6);
  }
  // Seletøy: rød halsring med bjeller, og en gjord rundt kroppen
  part(g, new THREE.TorusGeometry(0.23, 0.045, 6, 14), RED, 0, 1.42, -0.8, 0.6);
  for (const bx of [-0.14, 0, 0.14]) part(g, sph(0.05), GOLD, bx, 1.2 + Math.abs(bx) * 0.3, -0.92);
  part(g, new THREE.TorusGeometry(0.385, 0.035, 6, 16), RED, 0, 1.2, -0.3);
  part(g, sph(0.05), GOLD, 0, 1.6, -0.3);

  // Bein: hofte og kne er egne ledd, så de kan galoppere (se update)
  const legs: Deer["legs"] = [];
  for (const front of [true, false]) {
    for (const s of [-1, 1]) {
      const hip = group(g, s * 0.2, 1.05, front ? -0.62 : 0.66);
      rod(hip, [0, 0.05, 0], [0, -0.5, 0], 0.1, FUR, 0.06);
      const knee = group(hip, 0, -0.5, 0);
      rod(knee, [0, 0, 0], [0, -0.44, 0], 0.055, FUR_DARK, 0.045);
      part(knee, box(0.12, 0.09, 0.16), BLACK, 0, -0.475, -0.02); // klov
      legs.push({ hip, knee, front, left: s < 0 });
    }
  }
  return { obj: g, legs, offset };
}

/** Sleden: meier, karosseri, sete, lykt, sekk med pakker, og nissen selv. */
function sleighBody(parent: THREE.Object3D): { runners: THREE.Group; santa: THREE.Group } {
  // Meiene henger i en egen gruppe: understellsspaken (G) senker dem ned til bakken
  const runners = group(parent);
  for (const s of [-1, 1]) {
    const x = s * 0.88;
    tube(runners, [[x, 0.36, 2.75], [x, 0.11, 2.4], [x, 0.085, 1], [x, 0.085, -1.7], [x, 0.24, -2.45], [x, 0.75, -2.8], [x, 1.22, -2.55], [x, 1.3, -2.15], [x, 1.08, -2.0]], 0.055, GOLD);
    for (const z of [-1.4, 0.2, 1.8]) rod(runners, [x, 0.06, z], [s * 0.8, 0.62, z], 0.04, GOLD);
  }
  for (const z of [-1.4, 1.8]) rod(runners, [-0.88, 0.3, z], [0.88, 0.3, z], 0.03, GOLD); // tverrstag

  // Sidene: klassisk sledeprofil, lav foran setet og høy rygg. Profilen er [z bakover, y opp].
  const profile: [number, number][] = [[2.25, 0.6], [-1.9, 0.6], [-2.3, 0.95], [-2.42, 1.5], [-2.2, 1.78], [-1.98, 1.5], [-1.7, 1.12], [0.1, 1.05], [0.6, 1.25], [1.15, 1.9], [1.8, 2.25], [2.38, 2.3], [2.32, 1.3]];
  const side = new THREE.ExtrudeGeometry(new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.08, bevelEnabled: false }).rotateY(-Math.PI / 2);
  for (const s of [-1, 1]) {
    part(parent, side, RED, s * 0.85 + 0.04, 0, 0);
    // gullist langs overkanten, og en snirkel på siden
    tube(parent, profile.slice(2).map(([z, y]) => [s * 0.9, y, z] as V3), 0.04, GOLD);
    part(parent, new THREE.TorusGeometry(0.22, 0.03, 6, 16, Math.PI * 1.5), GOLD, s * 0.9, 1.25, 1.55, 0, Math.PI / 2, 0);
    part(parent, new THREE.TorusGeometry(0.14, 0.025, 6, 14, Math.PI * 1.5), GOLD, s * 0.9, 0.95, -1.5, 0, Math.PI / 2, 2);
  }
  part(parent, box(1.7, 0.1, 4.2), DARK_RED, 0, 0.62, 0.15); // gulv
  part(parent, box(1.7, 0.95, 0.08), RED, 0, 1.1, -2.12, -0.3); // front
  part(parent, box(1.7, 1.6, 0.08), RED, 0, 1.45, 2.3); // rygg
  part(parent, box(1.62, 0.5, 0.75), DARK_RED, 0, 0.9, 0.55); // setekasse
  part(parent, box(1.56, 0.14, 0.7), GREEN, 0, 1.2, 0.55); // setepute
  part(parent, box(1.56, 0.75, 0.12), GREEN, 0, 1.6, 0.96, 0.12); // ryggpute

  // Lykt på en stang foran til høyre
  rod(parent, [0.8, 1.5, -2.2], [0.8, 2.25, -2.3], 0.025, GOLD);
  part(parent, box(0.16, 0.04, 0.16), BLACK, 0.8, 2.37, -2.3);
  part(parent, sph(0.09), glow(0xffd070), 0.8, 2.27, -2.3);

  // Sekken bak setet, med pakker som stikker opp
  part(parent, sph(0.72, 1, 1.15, 0.8), SACK, 0, 1.55, 1.65);
  part(parent, new THREE.TorusGeometry(0.4, 0.04, 6, 14), GOLD, 0, 2.2, 1.65, Math.PI / 2);
  const gifts: [number, number, number, number, number, number, number][] = [ // x, y, z, størrelse, papir, bånd, vri
    [-0.25, 2.38, 1.55, 0.42, 0x1f6b3a, GOLD, 0.4], [0.24, 2.42, 1.75, 0.38, 0x2a4fa8, WHITE, -0.3], [0.05, 2.62, 1.5, 0.3, 0xe2b93b, RED, 0.9], [-0.1, 2.3, 1.95, 0.34, 0xc8202a, WHITE, 1.3],
  ];
  for (const [x, y, z, size, paper, ribbon, turn] of gifts) giftBox(group(parent, x, y, z), size, paper, ribbon).rotation.set(turn * 0.3, turn, turn * 0.2);
  // en sukkerstang som stikker opp av sekken
  tube(parent, [[0.42, 2.1, 1.45], [0.46, 2.75, 1.42], [0.4, 2.9, 1.4], [0.28, 2.86, 1.4], [0.26, 2.74, 1.4]], 0.04, WHITE);
  for (const y of [2.2, 2.4, 2.6]) part(parent, new THREE.TorusGeometry(0.042, 0.012, 4, 8), RED, 0.44, y, 1.43, Math.PI / 2);

  // Nissen, sittende
  const santa = group(parent, 0, 0, 0.5);
  part(santa, sph(0.52, 1, 1.05, 0.95), RED, 0, 1.78, 0); // kropp
  part(santa, new THREE.CylinderGeometry(0.515, 0.525, 0.13, 16), BLACK, 0, 1.62, 0); // belte
  part(santa, box(0.2, 0.17, 0.05), GOLD, 0, 1.62, -0.5); // spenne
  part(santa, box(0.13, 0.62, 0.05), WHITE, 0, 1.98, -0.475, 0.22); // pelskant foran
  part(santa, new THREE.TorusGeometry(0.3, 0.07, 6, 14), WHITE, 0, 2.2, -0.02, Math.PI / 2); // krage
  part(santa, sph(0.25), SKIN, 0, 2.46, -0.04); // hode
  part(santa, sph(0.24, 1, 1.15, 0.8), WHITE, 0, 2.3, -0.2); // skjegg
  part(santa, new THREE.ConeGeometry(0.17, 0.34, 8), WHITE, 0, 2.08, -0.26, Math.PI); // skjeggets spiss
  part(santa, sph(0.05), 0xe89a8a, 0, 2.46, -0.3); // nese
  for (const s of [-1, 1]) {
    part(santa, sph(0.09, 1.2, 0.6, 0.6), WHITE, s * 0.09, 2.39, -0.27); // bart
    part(santa, sph(0.028), BLACK, s * 0.09, 2.53, -0.27); // øyne
    part(santa, sph(0.05, 1.3, 0.5, 0.6), WHITE, s * 0.09, 2.585, -0.25); // øyenbryn
    // lår fram fra setet, legg ned, svarte støvler
    rod(santa, [s * 0.22, 1.42, -0.1], [s * 0.24, 1.38, -0.75], 0.17, RED, 0.15);
    rod(santa, [s * 0.24, 1.38, -0.75], [s * 0.24, 0.88, -0.95], 0.14, RED, 0.13);
    part(santa, new THREE.TorusGeometry(0.14, 0.04, 6, 10), WHITE, s * 0.24, 0.96, -0.92, Math.PI / 2);
    part(santa, box(0.24, 0.2, 0.42), BLACK, s * 0.24, 0.77, -1.05);
    // armer: overarm ut fra skuldra, underarm fram mot tømmene, grønn vott
    rod(santa, [s * 0.42, 2.05, -0.05], [s * 0.6, 1.78, -0.4], 0.14, RED, 0.12);
    rod(santa, [s * 0.6, 1.78, -0.4], [s * 0.34, 1.76, -0.92], 0.12, RED, 0.1);
    part(santa, new THREE.TorusGeometry(0.1, 0.04, 6, 10), WHITE, s * 0.36, 1.76, -0.88, 0, 0.45 * s, 0);
    part(santa, sph(0.11), GREEN, s * 0.32, 1.76, -1.0);
  }
  // Lue: bøyd bakover, med hvit kant og dusk
  part(santa, new THREE.TorusGeometry(0.235, 0.065, 6, 14), WHITE, 0, 2.62, -0.02, Math.PI / 2 - 0.15);
  rod(santa, [0, 2.63, -0.02], [0, 2.98, 0.14], 0.22, RED, 0.12);
  rod(santa, [0, 2.98, 0.14], [0.06, 2.96, 0.5], 0.12, RED, 0.05);
  part(santa, sph(0.085), WHITE, 0.07, 2.92, 0.56);
  return { runners, santa };
}

/** Det sleden trenger å vite for hvert bilde. */
export interface SleighFrame {
  /** Sekunder, løpende. */
  now: number;
  /** Fart (m/s). */
  spd: number;
  /** Understellets stilling: 0 = oppe, 1 = nede. Styrer meiene og om reinsdyra løper eller strekker ut. */
  gear: number;
  /** Om sleden er i lufta: da legges det ut glitter bak den. */
  flying: boolean;
  /** Krengning (rad, positiv = høyre side ned). Sleden og hvert reinsdyr krenger hver for seg, om sin egen akse. */
  roll?: number;
  /** Hvor fort kursen dreier (rad/s, positiv = mot høyre). Spannet bøyer seg inn i svingen. */
  turn?: number;
  /** Kameraet sitter der nissen sitter (C): da tegnes han ikke, så lua og skjegget ikke står i veien. */
  pov?: boolean;
  /** Bakkens høyde (m) under et punkt i verden (x øst, z sør): der blir pakkene som kastes liggende. Uten den: 0. */
  groundAt?: (x: number, z: number) => number;
}

export interface Sleigh {
  /** Selve modellen: plasseres som flyet og dreies med kurs og nese opp/ned. Krengningen gis til `update`. */
  obj: THREE.Group;
  /** Glitteret bak sleden. Ligger i verdenskoordinater, så det skal rett inn i scenen, ikke i `obj`. */
  trail: THREE.Points;
  /** Pakkene nissen har kastet (mellomrom). Også i verdenskoordinater, rett inn i scenen. */
  gifts: THREE.Group;
  /** Kast en pakke ut over siden. `velocity` er sledens fart i verden (m/s: øst, opp, sør); pakken får den med seg. */
  throwGift(velocity: V3): void;
  update(f: SleighFrame): void;
}

const TRAIL_N = 160, TRAIL_LIFE_S = 2.2;
/** Pakkene som kastes. SYNTETISK: de vokser til tre ganger størrelsen på vei ned (en pakke på 45 cm synes ikke
 *  fra 300 m), bremses av lufta så de blir hengende etter sleden, og ligger et halvt minutt der de lander. */
const GIFT_N = 24, GIFT_SIZE_M = 0.45, GIFT_GROW = 3, GIFT_REST_S = 30, GIFT_FALL_MS = 26, GIFT_DRAG_S = 2.5;
const GIFT_PAPER: [number, number][] = [[0x1f6b3a, GOLD], [0x2a4fa8, WHITE], [0xe2b93b, RED], [0xc8202a, WHITE], [0x7a2a8a, GOLD], [WHITE, RED]];
/** Spannets bue i en sving. SYNTETISK og sterkt overdrevet: i 140 kt og 30° krengning er den ekte buen over 19 m
 *  bare én grad. Krumningen (rad per m framover) er kursendringen ganger dette, høyst BEND_MAX (38° ved Rudolf). */
const BEND_PER_TURN = 0.4, BEND_MAX = 0.044, BEND_LAG_S = 0.45;

/** Plass og dreining for noe som går `d` m foran sleden når spannet følger en sirkelbue med krumning `k`
 *  (positiv = mot høyre, +x): [x, z, vinkel]. Rett fram (k = 0) er [0, -d, 0]. */
export function onArc(d: number, k: number): [number, number, number] {
  const a = k * d;
  return Math.abs(k) < 1e-6 ? [0, -d, 0] : [(1 - Math.cos(a)) / k, -Math.sin(a) / k, a];
}

export function buildSleigh(): Sleigh {
  const obj = new THREE.Group();
  obj.rotation.order = "YXZ";
  const body = group(obj); // sleden med nissen: krenger om sin egen akse
  const { runners, santa } = sleighBody(body);

  // Spannet: fire par og Rudolf forrest. Hver rad er et eget ledd med sine dyr, sitt åk og sin bit av dragstanga
  // og tømmene (bakover til leddet bak), så spannet kan bøye seg i en bue i svingene (se update).
  const deer: Deer[] = [], stations: { d: number; obj: THREE.Group }[] = [];
  ROWS_M.forEach((d, i) => {
    const st = group(obj, 0, 0, -d), back = i ? d - ROWS_M[i - 1] : d - 2.2; // m bakover til forrige ledd, eller til sleden
    st.rotation.order = "YXZ";
    stations.push({ d, obj: st });
    for (const s of [-1, 1]) deer.push(reindeer(st, s * 0.62, 0, false, i * 1.1 + (s > 0 ? 0.6 : 0)));
    rod(st, [0, 1.0, -0.3], [0, i ? 1.0 : 0.7, back - (i ? 0.3 : 0)], 0.04, LEATHER); // dragstanga
    rod(st, [-0.62, 1.52, -0.3], [0.62, 1.52, -0.3], 0.03, LEATHER); // åk over ryggene
    rod(st, [0, 1.52, -0.3], [0, 1.0, -0.3], 0.025, LEATHER);
    for (const s of [-1, 1]) {
      part(st, sph(0.055), GOLD, s * 0.3, 1.47, -0.3); // bjeller på åket
      // tømmene: bakover til åket bak, og fra første rad til nissens votter
      if (i) rod(st, [s * 0.2, 1.58, -0.3], [s * 0.2, 1.58, back - 0.3], 0.014, LEATHER);
      else tube(st, [[s * 0.2, 1.58, -0.3], [s * 0.3, 1.66, d - 2.6], [s * 0.32, 1.76, d - 0.5]], 0.014, LEATHER);
    }
  });
  const lead = group(obj, 0, 0, -RUDOLF_M), last = ROWS_M[ROWS_M.length - 1], gap = RUDOLF_M - last;
  lead.rotation.order = "YXZ";
  stations.push({ d: RUDOLF_M, obj: lead });
  deer.push(reindeer(lead, 0, 0, true, 4.4));
  rod(lead, [0, 1.2, 0.2], [0, 1.0, gap - 0.3], 0.025, LEATHER); // line fram til Rudolf
  for (const s of [-1, 1]) rod(lead, [s * 0.12, 1.5, 0.7], [s * 0.2, 1.58, gap - 0.3], 0.014, LEATHER);

  // Glitter: en ring av punkter som slippes bak sleden og dør ut. Fargen har alfa (fjerde tall): 0 = usynlig.
  const pos = new Float32Array(TRAIL_N * 3), col = new Float32Array(TRAIL_N * 4), born = new Float32Array(TRAIL_N).fill(-1e9);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  // rundt korn med myk kant, tegnet som tall så det også kan lages uten nettleser (testene)
  const S = 16, dot = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const r = Math.hypot((i % S) - 7.5, Math.floor(i / S) - 7.5) / 7.5;
    dot.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - r * r))], i * 4);
  }
  const sprite = new THREE.DataTexture(dot, S, S);
  sprite.needsUpdate = true;
  const trail = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.42, map: sprite, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
  trail.frustumCulled = false; // punktene flytter seg; three.js regner ikke omrisset på nytt
  let next = 0, emitted = 0, lastNow = -1, phase = 0, bend = 0;

  // Pakkene: et fast antall som brukes om igjen, den eldste først
  const gifts = new THREE.Group();
  const pool = Array.from({ length: GIFT_N }, (_, i) => {
    const mesh = giftBox(group(gifts), GIFT_SIZE_M, ...GIFT_PAPER[i % GIFT_PAPER.length]);
    mesh.visible = false;
    return { mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), age: 0, restS: -1 }; // restS >= 0: ligger på bakken
  });
  let thrown = 0;
  const throwGift = (velocity: V3): void => {
    const g = pool[thrown % GIFT_N], side = thrown % 2 ? 1 : -1; // annenhver til hver side
    thrown++;
    obj.updateMatrixWorld(true);
    g.mesh.position.set(side * 1.1, 2.0, 1.2).applyMatrix4(obj.matrixWorld);
    // sledens fart, pluss et kast ut til siden og litt opp
    g.vel.set(side * 5, 3.5, 0).applyQuaternion(obj.quaternion).add(new THREE.Vector3(...velocity));
    g.spin.set(2 + (thrown % 3), 1.5 * side, 3 - (thrown % 4));
    g.mesh.scale.setScalar(1);
    g.mesh.visible = true;
    g.age = 0;
    g.restS = -1;
  };
  const moveGifts = (dt: number, groundAt: (x: number, z: number) => number): void => {
    for (const g of pool) {
      if (!g.mesh.visible) continue;
      if (g.restS >= 0) { // ligger på bakken til tida er ute
        if ((g.restS += dt) > GIFT_REST_S) g.mesh.visible = false;
        continue;
      }
      g.age += dt;
      const slow = Math.exp(-dt / GIFT_DRAG_S); // lufta bremser farten framover og setter et tak på fallet
      g.vel.x *= slow;
      g.vel.z *= slow;
      g.vel.y = Math.max(-GIFT_FALL_MS, g.vel.y - 9.81 * dt);
      g.mesh.position.addScaledVector(g.vel, dt);
      g.mesh.rotation.x += g.spin.x * dt; g.mesh.rotation.y += g.spin.y * dt; g.mesh.rotation.z += g.spin.z * dt;
      const scale = 1 + (GIFT_GROW - 1) * Math.min(1, g.age / 1.2);
      g.mesh.scale.setScalar(scale);
      const floor = groundAt(g.mesh.position.x, g.mesh.position.z) + (GIFT_SIZE_M * scale) / 2;
      if (g.mesh.position.y <= floor) { // framme: blir liggende rett vei
        g.mesh.position.y = floor;
        g.mesh.rotation.set(0, g.mesh.rotation.y, 0);
        g.restS = 0;
      }
    }
  };
  const rear = new THREE.Vector3();

  const update = (f: SleighFrame): void => {
    const first = lastNow < 0, dt = first ? 0 : Math.min(0.1, Math.max(0, f.now - lastNow));
    lastNow = f.now;
    // Buen: spannet går foran inn i svingen og sleden følger etter. Krumningen glir mot målet, så buen ikke rykker.
    const roll = f.roll ?? 0, want = Math.max(-BEND_MAX, Math.min(BEND_MAX, (f.turn ?? 0) * BEND_PER_TURN));
    bend = first ? want : bend + (want - bend) * (1 - Math.exp(-dt / BEND_LAG_S));
    body.rotation.z = -roll;
    santa.visible = !f.pov;
    for (const st of stations) {
      const [ax, az, a] = onArc(st.d, bend);
      st.obj.position.set(ax, 0, az);
      st.obj.rotation.set(0, -a, -roll);
    }
    runners.position.y = (1 - f.gear) * 0.32; // meiene trukket opp under karosseriet
    // Galopp: tre sprang i sekundet i fart, saktere under taksing, stille når sleden står. Med meiene oppe løper
    // dyra videre, men med lange, strakte sprang (to i sekundet).
    phase += dt * 2 * Math.PI * Math.min(2 + f.gear, f.spd / 6);
    const run = Math.min(1, f.spd / 2); // 0 = står stille, 1 = løper
    for (const d of deer) {
      const p = phase + d.offset;
      d.obj.position.y = run * 0.07 * Math.sin(p * 2) + (1 - f.gear) * 0.12;
      d.obj.rotation.x = run * 0.04 * Math.sin(p);
      for (const leg of d.legs) {
        // meiene oppe: beina svinger rundt en strukket stilling (forbeina fram, bakbeina bak), som reinsdyr som flyr.
        // Nede: galopp rett under kroppen. Kneet bøyes når beinet føres fram.
        const stretch = (leg.front ? 0.6 : -0.55) * (1 - f.gear) * run, swing = legSwing(p, leg.front, leg.left);
        leg.hip.rotation.x = stretch + run * swing;
        leg.knee.rotation.x = -run * Math.max(0, Math.cos(p + (leg.front ? 0 : Math.PI * 0.85) + (leg.left ? 0.5 : 0))) * (0.9 - 0.3 * (1 - f.gear));
      }
    }
    // Glitter: ett korn per 1,5 hundredels sekund mens sleden flyr
    if (f.flying && obj.visible && dt > 0) {
      emitted += dt / 0.015;
      rear.set(0, 1.2, SLEIGH_REAR_M).applyQuaternion(obj.quaternion).add(obj.position);
      for (; emitted >= 1; emitted--) {
        pos[next * 3] = rear.x + (Math.random() - 0.5) * 2.4;
        pos[next * 3 + 1] = rear.y + (Math.random() - 0.5) * 1.8;
        pos[next * 3 + 2] = rear.z + (Math.random() - 0.5) * 2.4;
        born[next] = f.now - Math.random() * 0.015;
        next = (next + 1) % TRAIL_N;
      }
    }
    for (let i = 0; i < TRAIL_N; i++) {
      const age = (f.now - born[i]) / TRAIL_LIFE_S, k = age < 1 ? (1 - age) ** 2 * (0.6 + 0.4 * Math.sin(f.now * 30 + i * 2.4)) : 0; // blinker
      pos[i * 3 + 1] -= dt * 0.8; // daler sakte
      col[i * 4] = 1;
      col[i * 4 + 1] = i % 3 ? 0.8 : 0.97;
      col[i * 4 + 2] = i % 3 ? 0.25 : 0.88; // hvert tredje korn er hvitt, resten gull
      col[i * 4 + 3] = k;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    moveGifts(dt, f.groundAt ?? (() => 0));
  };
  return { obj, trail, gifts, throwGift, update };
}
