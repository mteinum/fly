/* Lydmotorens hendelseslogikk, kjørt mot en liksom-AudioContext der klokka styres av testen.
 * Tester HVA som spilles og NÅR - ikke hvordan det høres ut. */
import { beforeAll, describe, expect, it } from "vitest";
import type { Game } from "./game";
import { skyState } from "./sky";
import { newPlane } from "./plane";
import { loadTestTerrain } from "./testTerrain";

const FT = 3.28084;
let clock = 0;
const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = () => ({ connect: (n: unknown) => n, gain: param(), frequency: param(), Q: param(), playbackRate: param(), type: "", curve: null, loop: false, loopStart: 0, loopEnd: 0, buffer: null, start() {}, stop() {} });
class FakeContext {
  state = "running";
  destination = node();
  get currentTime() { return clock; }
  createGain = node; createBufferSource = node; createOscillator = node; createBiquadFilter = node; createWaveShaper = node;
  decodeAudioData = async () => ({ duration: 1 });
}

const t = loadTestTerrain();
const airport = t.meta.airports[0], [le, he] = airport.runways[0].ends;
// et punkt midt over rullebanen, og et over fjorden
const rwy = { x: (le.x + he.x) / 2, y: (le.y + he.y) / 2 };

async function setup(cam: Game["cam"] = "cockpit") {
  const { GameAudio } = await import("./audio");
  const audio = new GameAudio("/audio", airport);
  await audio.startNow();
  const P = Object.assign(newPlane(), rwy, { spd: 70, thr: 0.3 });
  const game = { P, cam, airport, approach: { count: 1, ident: "03", autopilot: false, platformFt: 1500, elapsedS: 0 }, autopilot: false, flightDirector: true, fd: null, nd: { rangeNm: 10, terrain: true }, flightPathVector: false, figures: true, craft: "plane", gifts: 0, towerZoom: 1, taxiPlan: null, taxiResult: null, parkedS: 0, parkedShort: false, taxiDone: null, taxiCall: { count: 0, turnAround: false }, look: "forward", sys: { seatBelts: true, gpwsTerr: true, tcasStandby: false, sdPage: "auto" }, wind: { fromTrueDeg: 0, kt: 0, gustKt: null, vector: { east: 0, north: 0 }, source: "none", metar: null }, apTarget: null, directTo: null, flyTo() {}, flyToShip() {}, shipReached: null, pointerStick: null, stick() {}, sights: { list: [], found: 0, doneS: null, photos: 0 }, photographed() {}, msg: { text: "", t: 0 }, time: 0, env: { sunAzimuth: 0, sunElevation: 0, sky: skyState(30) }, step() {}, restart() {}, control() {}, replay: null, flightLog: null, ships: [], traffic: [] } as Game;
  const ground = Math.max(0, t.heightAt(P.x, P.y));
  /** Sett radiohøyden (fot) og kjør én ramme. */
  const frame = (raFt: number, dt = 0.05) => { P.alt = ground + raFt / FT; clock += dt; audio.update(game, t); };
  return { audio, game, P, frame, played: () => audio.status.played };
}

beforeAll(() => {
  Object.assign(globalThis, {
    AudioContext: FakeContext,
    addEventListener: () => {},
    fetch: async () => ({ arrayBuffer: async () => new ArrayBuffer(8) }),
  });
});

describe("lydmotoren", () => {
  it("leser alle lydene og starter de fire sløyfene", async () => {
    const { audio } = await setup();
    expect(audio.status).toMatchObject({ state: "running", loaded: 88, loops: 4 });
  });

  it("har bjeller i stedet for motor på nissens slede, og nissen ler ved bytte og etter landing", async () => {
    const { driveMix } = await import("./audio");
    expect(driveMix(false, true, 0.5, 70, false, 1)).toMatchObject({ bells: 0 });
    expect(driveMix(false, true, 0.5, 70, false, 1).engine).toBeGreaterThan(0.5);
    expect(driveMix(true, true, 0.5, 70, false, 1)).toMatchObject({ engine: 0 }); // ingen jetmotor på sleden
    expect(driveMix(true, true, 0.5, 70, false, 1).bells).toBeGreaterThan(0.3);
    expect(driveMix(true, true, 0.5, 0, false, 1).bells).toBe(0); // står stille: bjellene tier
    expect(driveMix(true, false, 0.5, 70, false, 1)).toEqual({ engine: 0, bells: 0 }); // etter en krasj

    const { frame, played, game, P } = await setup("external");
    for (let i = 0; i < 60; i++) frame(1500); // landingsklareringen først
    const before = played().length;
    game.craft = "sleigh";
    frame(1500);
    // pakker: nissen roper for den første, ikke for den som kommer rett etter, og igjen etter en pause
    game.gifts = 1; frame(1500);
    game.gifts = 2; frame(1500);
    for (let i = 0; i < 100; i++) frame(1500);
    game.gifts = 3; frame(1500);
    expect(played().slice(before)).toEqual(["hohoho", "santa_merry_1", "santa_merry_2"]);
    played().length = before;
    for (let i = 0; i < 100; i++) frame(1500);
    game.craft = "plane"; frame(1500);
    game.craft = "sleigh"; frame(1500);
    P.gearDown = false; // meiene opp: ingen hydraulikk
    frame(1500);
    P.state = "landed";
    for (let i = 0; i < 40; i++) frame(0);
    expect(played().slice(before, before + 3)).toEqual(["hohoho", "sleigh_land", "hohoho"]);
    expect(played()).not.toContain("touchdown");
    expect(played()).not.toContain("gear");
  });

  it("gir landingsklarering 2,5 s etter at innflygingen starter, over radio i cockpit", async () => {
    const { frame, played } = await setup();
    for (let i = 0; i < 40; i++) frame(1500);
    expect(played()).toEqual([]);
    for (let i = 0; i < 20; i++) frame(1500);
    expect(played()).toEqual(["radio", "cleared_ENCN_03"]);
  });

  it("spiller Jingle Bells i sleden, i takt, og ikke i flyet", async () => {
    const { JINGLE_BELLS } = await import("./audio");
    // 32 takter i 4/4, og hver takt går opp: ingen note henger over en taktstrek
    expect(JINGLE_BELLS.reduce((s, [, beats]) => s + beats, 0)).toBe(32 * 4);
    let beat = 0;
    for (const [midi, beats] of JINGLE_BELLS) {
      expect(Math.floor(beat / 4)).toBe(Math.floor((beat + beats - 0.01) / 4));
      expect(midi).toBeGreaterThanOrEqual(55); // G3 til A4: melodiens omfang
      expect(midi).toBeLessThanOrEqual(69);
      beat += beats;
    }
    expect(JINGLE_BELLS.slice(-1)[0]).toEqual([60, 4]); // slutter på grunntonen

    const { audio, frame, game } = await setup("external");
    for (let i = 0; i < 100; i++) frame(1500); // 5 s i flyet
    expect(audio.status.musicNotes).toBe(0);
    game.craft = "sleigh";
    for (let i = 0; i < 200; i++) frame(1500); // 10 s i sleden: 0,3 s per fjerdedel, så rundt 32 fjerdedeler
    const notes = audio.status.musicNotes;
    expect(notes).toBeGreaterThan(20);
    expect(notes).toBeLessThan(34);
    game.craft = "plane";
    for (let i = 0; i < 100; i++) frame(1500);
    expect(audio.status.musicNotes).toBe(notes); // stille igjen i flyet
  });

  it("leser opp vinden i klareringen når det blåser, med kast", async () => {
    const { frame, played, game } = await setup();
    Object.assign(game.wind, { fromTrueDeg: 243, kt: 15, gustKt: 27 });
    for (let i = 0; i < 60; i++) frame(1500);
    expect(played()).toEqual(["radio", "tower_ENCN", "atc_wind", "atc_2", "atc_4", "atc_0", "atc_degrees", "atc_1", "atc_5", "atc_knots", "atc_gusting", "atc_2", "atc_7", "cleared_rwy_03"]);
  });

  it("leser opp takseklareringen når tårnet gir den", async () => {
    const { frame, played, game } = await setup();
    for (let i = 0; i < 60; i++) frame(1500); // landingsklareringen først
    const before = played().length;
    game.P.state = "landed";
    game.taxiPlan = { stand: { ref: "16", at: [0, 0] }, route: [], via: ["B", "A5"], distanceM: 900 };
    game.taxiCall = { count: 1, turnAround: true };
    frame(0);
    expect(played().slice(before).filter((n) => n.startsWith("atc_") || n === "radio")).toEqual(["radio", "atc_callsign", "atc_backtrack", "atc_taxi_stand", "atc_1", "atc_6", "atc_via", "atc_letter_B", "atc_letter_A", "atc_5"]);
  });

  it("roper ut høydene i rekkefølge på vei ned, og «retard» til slutt", async () => {
    const { frame, played } = await setup();
    for (let i = 0; i < 80; i++) frame(1200); // la klareringen bli ferdig
    for (let ft = 1200; ft > 2; ft -= 2) frame(ft, 0.2);
    const calls = played().filter((n) => n.startsWith("alt_") || n === "retard");
    expect(calls).toEqual(["alt_1000", "alt_500", "alt_400", "alt_300", "alt_200", "alt_100", "alt_50", "alt_40", "alt_30", "alt_20", "alt_10", "retard"]);
  });

  it("varsler om understellet: tårnet én gang, flyet gjentatte ganger", async () => {
    const { frame, played, P } = await setup();
    Object.assign(P, { gearDown: false, gear: 0 });
    for (let i = 0; i < 80; i++) frame(900);
    expect(played()).not.toContain("go_around");
    for (let i = 0; i < 200; i++) frame(450);
    expect(played().filter((n) => n === "go_around")).toHaveLength(1);
    expect(played().filter((n) => n === "too_low_gear").length).toBeGreaterThanOrEqual(3);
  });

it("luftbremsene høres når de settes ut og inn, men ikke i tårnet", async () => {
    const { frame, played, P } = await setup();
    frame(2000);
    P.speedBrake = true; frame(2000);
    P.speedBrake = false; frame(2000);
    expect(played().filter((n) => n === "speedbrake")).toHaveLength(2);
    const tower = await setup("tower");
    tower.frame(2000);
    tower.P.speedBrake = true; tower.frame(2000);
    expect(tower.played()).not.toContain("speedbrake");
  });

  it("spiller understell og klaff når spakene flyttes, men ikke ved ny innflyging", async () => {
    const { frame, played, P, game } = await setup();
    for (let i = 0; i < 80; i++) frame(2000);
    P.gearDown = false; frame(2000);
    P.flapCfg = 3; frame(2000);
    expect(played().slice(-2)).toEqual(["gear", "flaps"]);
    // ny innflyging stiller spakene tilbake: det skal ikke lage lyd
    const before = played().length;
    Object.assign(P, { gearDown: true, flapCfg: 2 }); game.approach.count++;
    frame(2000);
    expect(played().length).toBe(before);
  });

  it("spiller landing og velkomst fra tårnet, og plask i vann", async () => {
    const a = await setup();
    for (let i = 0; i < 80; i++) a.frame(300);
    a.P.state = "landed";
    for (let i = 0; i < 80; i++) a.frame(0);
    expect(a.played()).toContain("touchdown");
    expect(a.played().slice(-2)).toEqual(["radio", "welcome_ENCN"]);

    const b = await setup();
    [b.P.x, b.P.y] = t.utmToGrid(92000, 6469000); // Topdalsfjorden
    for (let i = 0; i < 80; i++) b.frame(300);
    b.P.state = "crash";
    b.frame(0);
    expect(b.played()).toContain("splash");
    expect(b.played()).not.toContain("crash");
  });

  it("i tårnet: ingen utrop fra flyet, og flygelederen høres uten radio", async () => {
    const { frame, played } = await setup("tower");
    for (let i = 0; i < 80; i++) frame(1200);
    for (let ft = 1200; ft > 2; ft -= 2) frame(ft, 0.2);
    expect(played()).toContain("cleared_ENCN_03");
    expect(played()).not.toContain("radio");
    expect(played().some((n) => n.startsWith("alt_"))).toBe(false);
  });
});
