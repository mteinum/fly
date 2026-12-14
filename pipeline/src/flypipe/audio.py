"""Lyd til spillet, generert med ElevenLabs: lydeffekter, tale og musikk.

Kjøres som `uv run flypipe audio`. Krever ELEVENLABS_API_KEY i miljøet. Nøkkelen
brukes bare her og skrives aldri til fil; spillet får ferdige mp3-filer.

Tjenester (verifisert 2026-11-20; musikken mot https://api.elevenlabs.io/openapi.json 2026-12-14):
  POST https://api.elevenlabs.io/v1/music?output_format=mp3_44100_96   {"prompt", "music_length_ms", "force_instrumental"}
  POST https://api.elevenlabs.io/v1/sound-generation        {"text", "duration_seconds", "prompt_influence", "loop"}
  POST https://api.elevenlabs.io/v1/text-to-speech/{voice}  {"text", "model_id"}

Generert lyd er IKKE reproduserbar: samme tekst gir ny lyd hver gang. Filer som
finnes fra før hentes derfor ikke på nytt (slett fila for å lage en ny), og
manifest.json sier hvilken tekst og stemme hver fil kom fra.

Alt her er syntetisk. Ingen av lydene er opptak av et fly eller av Kjevik tårn.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import requests

API = "https://api.elevenlabs.io/v1"
TTS_MODEL = "eleven_multilingual_v2"
VOICE_CALLOUT = ("onwK4e9ZLuTAKqWW03F9", "Daniel")  # flyets automatiske utrop
VOICE_TOWER = ("cjVigY5qzO86Huf0OWal", "Eric")  # flygeleder
VOICE_SANTA = ("pqHfZKP75CvOlQylNhV4", "Bill")  # nissen i sleden (eldre stemme; valgt fra kontoens stemmeliste 2026-12-14)

# navn -> (beskrivelse, sekunder, sløyfe)
EFFECTS: dict[str, tuple[str, float, bool]] = {
    "engine": ("Steady continuous hum and whine of twin turbofan jet engines heard from inside an airliner cockpit, constant pitch, no voices, no music", 6, True),
    "wind": ("Steady continuous airflow wind noise around an airliner cockpit in flight, constant hiss, no voices", 5, True),
    "tower_room": ("Quiet air traffic control tower room tone: soft ventilation and faint electronic equipment hum, no voices", 6, True),
    "gear": ("Aircraft landing gear extending: hydraulic whine, then a heavy mechanical clunk as it locks", 4, False),
    "flaps": ("Electric motor whirring as aircraft wing flaps move, short, mechanical", 3, False),
    "speedbrake": ("Short hydraulic actuator whine as airliner wing spoiler panels move, followed by a brief rush of buffeting air, heard from the cabin, no voices", 2, False),
    "touchdown": ("Airliner main wheels touching down on a runway: brief tyre screech and a low thump with rumble", 3, False),
    "crash": ("Heavy aircraft crash impact: metal crunching and debris, short", 3, False),
    "splash": ("Very large object hitting water at speed: huge splash", 3, False),
    "warning": ("Aircraft cockpit master warning: urgent repetitive electronic chime, three beeps", 2, False),
    # Nissens slede (I i spillet): bjellene går i stedet for motoren
    "sleigh_bells": ("Steady continuous jingling of many small sleigh bells on a reindeer harness at a brisk even trot, bright and rhythmic, constant tempo, no voices, no music, no melody", 6, True),
    "hohoho": ("A jolly old man with a deep warm voice laughing: ho ho ho, hearty and cheerful, no music", 3, False),
    "sleigh_land": ("A heavy wooden sleigh landing on hard ground: metal runners scraping, many hooves clattering, sleigh bells jangling, then slowing", 3, False),
    "radio": ("Short burst of aviation radio static and a click as a transmission starts", 1, False),
}

# Musikk: navn -> (beskrivelse, lengde i ms). Spilles i sløyfe i nissens slede.
MUSIC: dict[str, tuple[str, int]] = {
    "sleigh_music": (
        "Cheerful instrumental arrangement of the traditional Christmas carol Jingle Bells (James Lord Pierpont, 1857, public domain): "
        "glockenspiel and celesta carry the melody, with sleigh bells, pizzicato strings and light brass. Brisk, bright and festive, "
        "steady tempo throughout, no vocals, ends cleanly so it can repeat.",
        45000,
    ),
}

# Flyplassene spillet har, med navnet flygelederen bruker på tårnet og på stedet.
# Banene hentes fra OurAirports når lyden genereres, så de følger dataene.
AIRPORTS = {"ENCN": ("Kjevik", "Kjevik"), "ENZV": ("Sola", "Sola"), "ENBR": ("Flesland", "Bergen"), "ENGM": ("Gardermoen", "Oslo"), "ENMH": ("Mehamn", "Mehamn"), "ENTC": ("Tromsø", "Tromsø"), "ENAL": ("Vigra", "Ålesund"), "ENKJ": ("Kjeller", "Kjeller"), "ENBO": ("Bodø", "Bodø")}
NATO = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India", "Juliett", "Kilo", "Lima", "Mike", "November", "Oscar", "Papa",
        "Quebec", "Romeo", "Sierra", "Tango", "Uniform", "Victor", "Whiskey", "X-ray", "Yankee", "Zulu"]
DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]
SIDES = {"L": " left", "R": " right", "C": " center"}

# navn -> (stemme, tekst). Kallesignalet «Teinum 320» er oppdiktet.
SPEECH: dict[str, tuple[tuple[str, str], str]] = {
    **{f"alt_{n}": (VOICE_CALLOUT, t) for n, t in [
        (1000, "One thousand"), (500, "Five hundred"), (400, "Four hundred"), (300, "Three hundred"), (200, "Two hundred"),
        (100, "One hundred"), (50, "Fifty"), (40, "Forty"), (30, "Thirty"), (20, "Twenty"), (10, "Ten"),
    ]},
    # Nissen når han kaster pakker fra sleden (mellomrom): tre utgaver som går på omgang
    "santa_merry_1": (VOICE_SANTA, "Merry Christmas!"),
    "santa_merry_2": (VOICE_SANTA, "Ho, ho, ho! Merry Christmas!"),
    "santa_merry_3": (VOICE_SANTA, "Merry Christmas to all!"),
    "retard": (VOICE_CALLOUT, "Retard. Retard."),
    "too_low_gear": (VOICE_CALLOUT, "Too low, gear."),
    "stall": (VOICE_CALLOUT, "Stall! Stall!"),
    "terrain_ahead": (VOICE_CALLOUT, "Terrain ahead."),
    "pull_up": (VOICE_CALLOUT, "Terrain ahead. Pull up!"),
    "traffic": (VOICE_CALLOUT, "Traffic. Traffic."),
    "go_around": (VOICE_TOWER, "Teinum three two zero, check gear down."),
    # Ordene tårnet leser vinden med, ett klipp per ord og siffer (settes sammen i web/src/audio.ts)
    "atc_wind": (VOICE_TOWER, "Wind"),
    "atc_degrees": (VOICE_TOWER, "degrees,"),
    "atc_knots": (VOICE_TOWER, "knots."),
    "atc_gusting": (VOICE_TOWER, "gusting"),
    **{f"atc_{i}": (VOICE_TOWER, w) for i, w in enumerate(["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "niner"])},
    # Takseklareringen: «Teinum 320, taxi to stand one six via Bravo, Yankee». Taksebanene leses med bokstavalfabetet.
    "atc_callsign": (VOICE_TOWER, "Teinum three two zero,"),
    "atc_backtrack": (VOICE_TOWER, "turn around on the runway,"),
    "atc_taxi_stand": (VOICE_TOWER, "taxi to stand"),
    "atc_taxi_apron": (VOICE_TOWER, "taxi to the apron"),
    "atc_via": (VOICE_TOWER, "via"),
    "atc_left": (VOICE_TOWER, "left"),
    "atc_right": (VOICE_TOWER, "right"),
    **{f"atc_letter_{w[0]}": (VOICE_TOWER, f"{w},") for w in NATO},
}


def spoken_runway(ident: str) -> str:
    """«01L» -> «zero one left», slik baner leses over radio."""
    return " ".join(DIGITS[int(c)] for c in ident if c.isdigit()) + SIDES.get(ident[-1], "")


def tower_speech(raw_dir: Path) -> dict[str, tuple[tuple[str, str], str]]:
    """Landingsklarering for hver baneende og en velkomst, per flyplass."""
    from .airports import load_airport

    out = {}
    for icao, (tower, place) in AIRPORTS.items():
        for rw in load_airport(icao, raw_dir)["runways"]:
            for end in rw["ends"]:
                out[f"cleared_{icao}_{end['ident']}"] = (
                    VOICE_TOWER,
                    f"Teinum three two zero, {tower} tower. Runway {spoken_runway(end['ident'])}, cleared to land. Wind calm.",
                )
        # delene klareringen settes sammen av når vinden skal leses opp imellom
        out[f"tower_{icao}"] = (VOICE_TOWER, f"Teinum three two zero, {tower} tower.")
        for rw in load_airport(icao, raw_dir)["runways"]:
            for end in rw["ends"]:
                out[f"cleared_rwy_{end['ident']}"] = (VOICE_TOWER, f"Runway {spoken_runway(end['ident'])}, cleared to land.")
        out[f"welcome_{icao}"] = (VOICE_TOWER, f"Teinum three two zero, welcome to {place}. Vacate when able.")
    return out


def _post(path: str, body: dict, key: str) -> bytes:
    r = requests.post(f"{API}/{path}", json=body, headers={"xi-api-key": key}, timeout=180)
    if r.status_code != 200 or "audio" not in r.headers.get("content-type", ""):
        raise RuntimeError(f"ElevenLabs {path}: {r.status_code} {r.text[:300]}")
    return r.content


def generate(out: Path, raw_dir: Path) -> None:
    key = os.environ.get("ELEVENLABS_API_KEY")
    if not key:
        raise SystemExit("ELEVENLABS_API_KEY er ikke satt")
    out.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict] = {}
    for name, (prompt, seconds, loop) in EFFECTS.items():
        path = out / f"{name}.mp3"
        if not path.exists():
            print(f"  lydeffekt: {name}")
            path.write_bytes(_post("sound-generation", {"text": prompt, "duration_seconds": seconds, "prompt_influence": 0.5, "loop": loop}, key))
        manifest[name] = {"file": path.name, "kind": "effect", "loop": loop, "prompt": prompt}
    for name, (prompt, ms) in MUSIC.items():
        path = out / f"{name}.mp3"
        if not path.exists():
            print(f"  musikk: {name}")
            path.write_bytes(_post("music?output_format=mp3_44100_96", {"prompt": prompt, "music_length_ms": ms, "force_instrumental": True}, key))
        manifest[name] = {"file": path.name, "kind": "music", "loop": True, "prompt": prompt}
    for name, ((voice_id, voice), text) in {**SPEECH, **tower_speech(raw_dir)}.items():
        path = out / f"{name}.mp3"
        if not path.exists():
            print(f"  tale: {name}")
            path.write_bytes(_post(f"text-to-speech/{voice_id}", {"text": text, "model_id": TTS_MODEL}, key))
        manifest[name] = {"file": path.name, "kind": "speech", "voice": voice, "text": text}
    (out / "manifest.json").write_text(json.dumps({"source": "ElevenLabs (generert, syntetisk)", "sounds": manifest}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"skrev {len(manifest)} lyder til {out}")
