import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildSleigh, legSwing, SLEIGH_FRONT_M, SLEIGH_REAR_M } from "./sleighModel";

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

  it("løper bare når den har fart, og strekker ut beina når meiene er oppe", () => {
    const hipAngles = (gear: number, spd: number): number[] => {
      const s = buildSleigh(), out: number[] = [];
      s.update({ now: 0, spd, gear, flying: true });
      s.update({ now: 0.07, spd, gear, flying: true });
      s.obj.traverse((o) => { if (o.type === "Group" && o.children.length === 2 && o.children[1].type === "Group") out.push(o.rotation.x); });
      return out;
    };
    expect(hipAngles(1, 0).every((a) => a === 0)).toBe(true); // står stille
    expect(new Set(hipAngles(1, 70).map((a) => a.toFixed(2))).size).toBeGreaterThan(8); // galopp, ikke i takt
    const stretched = hipAngles(0, 70);
    expect(stretched.length).toBe(36);
    expect(stretched.filter((a) => a > 1).length).toBe(18); // forbeina framover
    expect(stretched.filter((a) => a < -1).length).toBe(18); // bakbeina bakover
  });

  it("galopperer med forbein og bakbein i hver sin del av spranget", () => {
    for (const phase of [0, 1, 2.5, 4]) expect(Math.abs(legSwing(phase, true, true))).toBeLessThanOrEqual(0.75);
    expect(legSwing(Math.PI / 2, true, false)).toBeCloseTo(0.75);
    expect(legSwing(Math.PI / 2, false, false)).toBeLessThan(0);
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
