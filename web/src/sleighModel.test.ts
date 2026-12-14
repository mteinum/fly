import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildSleigh, legSwing, onArc, SLEIGH_FRONT_M, SLEIGH_REAR_M } from "./sleighModel";

/** Omrisset av det som synes i modellen (glitteret ligger utenfor, i verden). */
const bounds = (obj: THREE.Object3D): THREE.Box3 => { obj.updateMatrixWorld(true); return new THREE.Box3().setFromObject(obj); };

describe("nissens slede", () => {
  it("er i omtrent sann størrelse og peker mot -z, som flyet", () => {
    const s = buildSleigh();
    s.update({ now: 0, spd: 0, gear: 1, flying: false });
    const b = bounds(s.obj);
    expect(b.max.z).toBeCloseTo(SLEIGH_REAR_M, 0);
    expect(-b.min.z).toBeCloseTo(SLEIGH_FRONT_M, 0);
    expect(b.max.x - b.min.x).toBeLessThan(2.6); // smalere enn en taksebane, bredere enn en rein
    expect(b.max.y).toBeGreaterThan(2.9); // lua og geviret
    expect(b.max.y).toBeLessThan(3.4);
  });

  it("står på bakken med meiene nede: ingenting stikker under høyden flyet har", () => {
    const s = buildSleigh();
    s.update({ now: 0, spd: 0, gear: 1, flying: false });
    const b = bounds(s.obj);
    expect(b.min.y).toBeGreaterThan(-0.02);
    expect(b.min.y).toBeLessThan(0.05);
  });

  it("har ni reinsdyr, og bare det forreste har lysende mule", () => {
    const s = buildSleigh();
    const hooves: THREE.Mesh[] = [], red: THREE.Mesh[] = [];
    s.obj.traverse((o) => {
      const m = o as THREE.Mesh, material = m.material as THREE.MeshBasicMaterial | undefined;
      if (m.isMesh && m.geometry.type === "BoxGeometry" && Math.abs(m.position.y + 0.475) < 1e-6) hooves.push(m);
      if (m.isMesh && material?.type === "MeshBasicMaterial" && material.color.getHex() === 0xff2a1a) red.push(m);
    });
    expect(hooves.length).toBe(9 * 4);
    expect(red.length).toBe(1);
    const nose = red[0].getWorldPosition(new THREE.Vector3());
    expect(nose.x).toBe(0);
    expect(-nose.z).toBeGreaterThan(SLEIGH_FRONT_M - 0.5); // forrest i spannet
  });

  it("løper bare når den har fart, og beina går også med meiene oppe", () => {
    const hipAngles = (gear: number, spd: number, seconds = 0.07): number[] => {
      const s = buildSleigh(), out: number[] = [];
      s.update({ now: 0, spd, gear, flying: true });
      for (let now = 0.07; now <= seconds + 1e-9; now += 0.07) s.update({ now, spd, gear, flying: true });
      s.obj.traverse((o) => { if (o.type === "Group" && o.children.length === 2 && o.children[1].type === "Group") out.push(o.rotation.x); });
      return out;
    };
    expect(hipAngles(1, 0).every((a) => a === 0)).toBe(true); // står stille
    expect(new Set(hipAngles(1, 70).map((a) => a.toFixed(2))).size).toBeGreaterThan(8); // galopp, ikke i takt
    // meiene oppe: lengre sprang, forbeina mest framover og bakbeina mest bakover, og de står ikke stille
    const a = hipAngles(0, 70), b = hipAngles(0, 70, 0.21);
    expect(a.length).toBe(36);
    expect(a.filter((x, i) => Math.abs(x - b[i]) > 0.1).length).toBeGreaterThan(24);
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    // hofteleddene kommer dyr for dyr: to forbein, så to bakbein
    expect(mean(a.filter((_, i) => i % 4 < 2))).toBeGreaterThan(0.3);
    expect(mean(a.filter((_, i) => i % 4 >= 2))).toBeLessThan(-0.3);
  });

  it("bøyer spannet inn i svingen, mest forrest, mens sleden ligger rett", () => {
    const noseAt = (turn: number): THREE.Vector3 => {
      const s = buildSleigh();
      s.update({ now: 0, spd: 70, gear: 0, flying: true, turn, roll: Math.sign(turn) * 0.5 });
      s.obj.updateMatrixWorld(true);
      let nose = new THREE.Vector3();
      s.obj.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m?.type === "MeshBasicMaterial" && m.color.getHex() === 0xff2a1a) nose = o.getWorldPosition(new THREE.Vector3()); });
      return nose;
    };
    const right = noseAt(0.08), left = noseAt(-0.08);
    expect(right.x).toBeGreaterThan(2.5); // høyresving: Rudolf er til høyre for sledens akse
    expect(right.x).toBeLessThan(7);
    expect(left.x).toBeCloseTo(-right.x, 5);
    expect(noseAt(5).x).toBeLessThan(8); // buen har et tak, også når kursen snur brått
    // buen selv: lengden langs den er bevart, og rett fram er rett fram
    expect(onArc(10, 0)).toEqual([0, -10, 0]);
    const [x, z, a] = onArc(10, 0.04);
    expect(a).toBeCloseTo(0.4);
    expect(Math.hypot(x, z)).toBeCloseTo((2 / 0.04) * Math.sin(0.2), 6); // korden til en bue på 10 m
    expect(x).toBeGreaterThan(0);
  });

  it("galopperer med forbein og bakbein i hver sin del av spranget", () => {
    for (const phase of [0, 1, 2.5, 4]) expect(Math.abs(legSwing(phase, true, true))).toBeLessThanOrEqual(0.75);
    expect(legSwing(Math.PI / 2, true, false)).toBeCloseTo(0.75);
    expect(legSwing(Math.PI / 2, false, false)).toBeLessThan(0);
  });

  it("kaster pakker som følger med sleden, faller og blir liggende på bakken", () => {
    const s = buildSleigh();
    s.obj.position.set(1000, 300, 2000); // 300 m oppe, på vei nordover (-z) i 70 m/s
    const frame = (now: number) => s.update({ now, spd: 70, gear: 0, flying: true, groundAt: (x) => (x > 0 ? 40 : 0) });
    frame(0);
    expect(s.gifts.children.filter((g) => g.visible).length).toBe(0);
    s.throwGift([0, 0, -70]);
    s.throwGift([0, 0, -70]);
    const [a, b] = s.gifts.children;
    expect(s.gifts.children.filter((g) => g.visible).length).toBe(2);
    expect(a.position.y).toBeGreaterThan(300);
    expect(a.position.x).toBeLessThan(1000); // annenhver til hver side
    expect(b.position.x).toBeGreaterThan(1000);
    for (let now = 0.05; now < 2; now += 0.05) frame(now);
    expect(a.position.z).toBeLessThan(2000 - 40); // har sledens fart med seg
    expect(a.position.y).toBeLessThan(300); // og faller
    expect(a.scale.x).toBeGreaterThan(2); // vokser så den synes
    for (let now = 2; now < 20; now += 0.05) frame(now);
    expect(a.position.y).toBeCloseTo(40 + (0.45 * 3) / 2, 5); // ligger på bakken (40 m her), ikke under
    expect(a.position.z).toBeGreaterThan(2000 - 400); // lufta har bremset den: ikke 70 m/s hele veien ned
    const rest = a.position.clone();
    for (let now = 20; now < 40; now += 0.05) frame(now);
    expect(a.position.equals(rest)).toBe(true);
    expect(a.visible).toBe(true);
    for (let now = 40; now < 60; now += 0.05) frame(now);
    expect(a.visible).toBe(false); // ryddes bort etter et halvt minutt
  });

  it("legger ut glitter bare i lufta", () => {
    const lit = (flying: boolean): number => {
      const s = buildSleigh();
      s.obj.position.set(1000, 300, 2000);
      s.update({ now: 10, spd: 70, gear: 0, flying });
      s.update({ now: 10.1, spd: 70, gear: 0, flying });
      const col = s.trail.geometry.getAttribute("color").array as Float32Array;
      return col.filter((_, i) => i % 4 === 3 && col[i] > 0).length;
    };
    expect(lit(false)).toBe(0);
    expect(lit(true)).toBeGreaterThan(3);
  });
});
