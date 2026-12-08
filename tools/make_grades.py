"""Gera src/main/data/grades.json com notas do PokeRogue, a partir do código do jogo.

Uso: python tools/make_grades.py <pasta do repositório pokerogue>
Lê src/data/balance/species (atributos, habilidades, passivas, golpes por nível e TMs), src/data/balance/moves/egg-moves.ts
e src/data/moves/move.ts. Saída:
  t: { speciesId: nota 0-100 } força da espécie no PokeRogue (percentil entre todas as espécies)
  s: { speciesId: [[moveId, nota 0-100], ...] } melhores golpes que ela aprende (nível, TM, ovo)
  g: { moveId: tier 0-3 } tier geral do golpe pelo valor bruto
  egg: { speciesId: [moveId, ...] } golpes de ovo da raiz (o último é o raro)
"""
import json, re, sys
from pathlib import Path

repo = Path(sys.argv[1])
src = repo / "src"
OUT = Path(__file__).resolve().parent.parent / "src" / "main" / "data" / "grades.json"


def enum_values(path):
    text = re.sub(r"/\*.*?\*/", "", path.read_text(encoding="utf-8"), flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    body = text[text.index("{") + 1 : text.index("}")]
    vals, n = {}, -1
    for part in body.split(","):
        m = re.match(r"\s*([A-Z0-9_]+)\s*(?:=\s*(-?\d+))?\s*$", part)
        if not m:
            continue
        n = int(m.group(2)) if m.group(2) else n + 1
        vals[m.group(1)] = n
    return vals


SPECIES = enum_values(src / "enums" / "species-id.ts")
MOVES = enum_values(src / "enums" / "move-id.ts")
ABIL = enum_values(src / "enums" / "ability-id.ts")
TYPES = enum_values(src / "enums" / "pokemon-type.ts")

# Tabela de tipos (atacante x defensor), na ordem do PokemonType.
CHART = [
    "1 1 1 1 1 h 1 0 h 1 1 1 1 1 1 1 1 1",
    "2 1 h h 1 2 h 0 2 1 1 1 1 h 2 1 2 h",
    "1 2 1 1 1 h 2 1 h 1 1 2 h 1 1 1 1 1",
    "1 1 1 h h h 1 h 0 1 1 2 1 1 1 1 1 2",
    "1 1 0 2 1 2 h 1 2 2 1 h 2 1 1 1 1 1",
    "1 h 2 1 h 1 2 1 h 2 1 1 1 1 2 1 1 1",
    "1 h h h 1 1 1 h h h 1 2 1 2 1 1 2 h",
    "0 1 1 1 1 1 1 2 1 1 1 1 1 2 1 1 h 1",
    "1 1 1 1 1 2 1 1 h h h 1 h 1 2 1 1 2",
    "1 1 1 1 1 h 2 1 2 h h 2 1 1 2 h 1 1",
    "1 1 1 1 2 2 1 1 1 2 h h 1 1 1 h 1 1",
    "1 1 h h 2 2 h 1 h h 2 h 1 1 1 h 1 1",
    "1 1 2 1 0 1 1 1 1 1 2 h h 1 1 h 1 1",
    "1 2 1 2 1 1 1 1 h 1 1 1 1 h 1 1 0 1",
    "1 1 2 1 2 1 1 1 h h h 2 1 1 h 2 1 1",
    "1 1 1 1 1 1 1 1 h 1 1 1 1 1 1 2 1 0",
    "1 h 1 1 1 1 1 2 1 1 1 1 1 2 1 1 h h",
    "1 2 1 h 1 1 1 1 h h 1 1 1 1 1 2 2 1",
]
CHART = [[0.5 if c == "h" else float(c) for c in r.split()] for r in CHART]

# Habilidades: quanto ajudam numa run do PokeRogue (0 a 1). O resto vale 0,15; as ruins ficam negativas.
ABILITY_VALUE = {
    "HUGE_POWER": 1, "PURE_POWER": 1, "WONDER_GUARD": 0.9, "SPEED_BOOST": 0.9, "PROTEAN": 0.85, "LIBERO": 0.85,
    "MAGIC_GUARD": 0.8, "ADAPTABILITY": 0.8, "BEAST_BOOST": 0.8, "MOXIE": 0.75, "SHADOW_SHIELD": 0.75, "MULTISCALE": 0.7,
    "GORILLA_TACTICS": 0.7, "AERILATE": 0.7, "PIXILATE": 0.7, "REFRIGERATE": 0.7, "GALVANIZE": 0.7, "SIMPLE": 0.7,
    "FUR_COAT": 0.7, "ORICHALCUM_PULSE": 0.7, "HADRON_ENGINE": 0.7, "SHADOW_TAG": 0.7, "SHEER_FORCE": 0.65, "TOUGH_CLAWS": 0.65,
    "SHARPNESS": 0.65, "TECHNICIAN": 0.6, "UNAWARE": 0.6, "REGENERATOR": 0.6, "INTIMIDATE": 0.6, "CONTRARY": 0.6,
    "SERENE_GRACE": 0.6, "PRANKSTER": 0.6, "TINTED_LENS": 0.6, "POISON_HEAL": 0.6, "GUTS": 0.6, "MAGIC_BOUNCE": 0.6,
    "ICE_SCALES": 0.6, "GOOD_AS_GOLD": 0.6, "PURIFYING_SALT": 0.6, "SUPREME_OVERLORD": 0.6, "INTREPID_SWORD": 0.65,
    "DISGUISE": 0.6, "IMPOSTER": 0.6, "SKILL_LINK": 0.6, "SWORD_OF_RUIN": 0.6, "BEADS_OF_RUIN": 0.6, "TABLETS_OF_RUIN": 0.55,
    "VESSEL_OF_RUIN": 0.55, "DROUGHT": 0.6, "DRIZZLE": 0.6, "SNOW_WARNING": 0.45, "SAND_STREAM": 0.45, "ELECTRIC_SURGE": 0.5,
    "PSYCHIC_SURGE": 0.5, "GRASSY_SURGE": 0.5, "MISTY_SURGE": 0.45, "STURDY": 0.5, "LEVITATE": 0.5, "THICK_FAT": 0.45,
    "FLUFFY": 0.5, "FILTER": 0.5, "SOLID_ROCK": 0.5, "PRISM_ARMOR": 0.5, "WELL_BAKED_BODY": 0.5, "EARTH_EATER": 0.5,
    "ARMOR_TAIL": 0.45, "QUEENLY_MAJESTY": 0.45, "DAZZLING": 0.45, "PROTOSYNTHESIS": 0.5, "QUARK_DRIVE": 0.5,
    "IRON_FIST": 0.5, "STRONG_JAW": 0.5, "MEGA_LAUNCHER": 0.5, "PUNK_ROCK": 0.5, "TRANSISTOR": 0.55, "DRAGONS_MAW": 0.55,
    "STEELWORKER": 0.5, "ROCKY_PAYLOAD": 0.5, "WATER_BUBBLE": 0.7, "UNBURDEN": 0.45, "DOWNLOAD": 0.5, "ANALYTIC": 0.4,
    "HUSTLE": 0.35, "RECKLESS": 0.45, "SNIPER": 0.35, "SUPER_LUCK": 0.35, "SWIFT_SWIM": 0.45, "CHLOROPHYLL": 0.45,
    "SAND_RUSH": 0.4, "SLUSH_RUSH": 0.4, "SURGE_SURFER": 0.4, "QUICK_FEET": 0.4, "MARVEL_SCALE": 0.4, "NATURAL_CURE": 0.4,
    "SHED_SKIN": 0.4, "WATER_ABSORB": 0.4, "VOLT_ABSORB": 0.4, "FLASH_FIRE": 0.4, "SAP_SIPPER": 0.4, "STORM_DRAIN": 0.4,
    "LIGHTNING_ROD": 0.4, "MOTOR_DRIVE": 0.4, "DRY_SKIN": 0.35, "MOLD_BREAKER": 0.4, "TERAVOLT": 0.4, "TURBOBLAZE": 0.4,
    "ARENA_TRAP": 0.45, "NO_GUARD": 0.4, "COMPOUND_EYES": 0.35, "SPEED_BOOST_": 0, "CURSED_BODY": 0.3, "ROUGH_SKIN": 0.35,
    "IRON_BARBS": 0.35, "DAUNTLESS_SHIELD": 0.5, "FULL_METAL_BODY": 0.35, "CLEAR_BODY": 0.3, "WHITE_SMOKE": 0.3,
    "BLAZE": 0.25, "TORRENT": 0.25, "OVERGROW": 0.25, "SWARM": 0.25, "BERSERK": 0.4, "STAMINA": 0.45, "WIND_RIDER": 0.4,
    "TOXIC_DEBRIS": 0.35, "ZERO_TO_HERO": 0.6, "COSTAR": 0.3, "OPPORTUNIST": 0.35, "CUD_CHEW": 0.3, "SEED_SOWER": 0.35,
    "MIRROR_ARMOR": 0.35, "NEUROFORCE": 0.55, "LONG_REACH": 0.3, "LIQUID_VOICE": 0.4, "TRIAGE": 0.45, "COMATOSE": 0.5,
    "TRUANT": -0.6, "SLOW_START": -0.5, "DEFEATIST": -0.3, "KLUTZ": -0.2, "STALL": -0.2, "HONEY_GATHER": 0, "RUN_AWAY": 0,
}

SETUP = {"SWORDS_DANCE", "DRAGON_DANCE", "NASTY_PLOT", "CALM_MIND", "QUIVER_DANCE", "SHELL_SMASH", "VICTORY_DANCE", "TAIL_GLOW",
         "BULK_UP", "COIL", "SHIFT_GEAR", "GEOMANCY", "CLANGOROUS_SOUL", "NO_RETREAT", "FILLET_AWAY", "BELLY_DRUM", "TIDY_UP",
         "AGILITY", "ROCK_POLISH", "AUTOTOMIZE", "GROWTH", "WORK_UP", "HONE_CLAWS", "CURSE", "COSMIC_POWER", "IRON_DEFENSE", "AMNESIA"}
TOP_SETUP = {"SHELL_SMASH", "QUIVER_DANCE", "DRAGON_DANCE", "VICTORY_DANCE", "TAIL_GLOW", "GEOMANCY", "CLANGOROUS_SOUL",
             "NO_RETREAT", "FILLET_AWAY", "BELLY_DRUM", "TIDY_UP", "SWORDS_DANCE", "NASTY_PLOT", "CALM_MIND", "SHIFT_GEAR"}
RECOVERY = {"RECOVER", "ROOST", "SOFT_BOILED", "MILK_DRINK", "SLACK_OFF", "SHORE_UP", "MOONLIGHT", "MORNING_SUN", "SYNTHESIS",
            "HEAL_ORDER", "STRENGTH_SAP", "WISH", "REST", "JUNGLE_HEALING", "LUNAR_BLESSING", "LIFE_DEW"}
STATUS_GOOD = {"SPORE": 75, "SLEEP_POWDER": 55, "HYPNOSIS": 35, "YAWN": 40, "THUNDER_WAVE": 55, "GLARE": 60, "STUN_SPORE": 45,
               "WILL_O_WISP": 50, "TOXIC": 45, "LEECH_SEED": 40, "SUBSTITUTE": 35, "PROTECT": 25, "STEALTH_ROCK": 30,
               "TAUNT": 30, "ENCORE": 35, "TRICK_ROOM": 35, "TAILWIND": 40, "REFLECT": 35, "LIGHT_SCREEN": 35, "AURORA_VEIL": 45}

# Golpes
move_src = (src / "data" / "moves" / "move.ts").read_text(encoding="utf-8")
starts = [m.start() for m in re.finditer(r"new (?:AttackMove|ChargingAttackMove|StatusMove|SelfStatusMove|ChargingSelfStatusMove)\(MoveId\.", move_src)]
moves = {}
for i, a in enumerate(starts):
    chunk = move_src[a : starts[i + 1] if i + 1 < len(starts) else a + 3000]
    m = re.match(r"new (\w+)\(MoveId\.(\w+), PokemonType\.(\w+), (?:MoveCategory\.(\w+), )?(-?\d+), (-?\d+), (-?\d+), (-?\d+), (-?\d+)", chunk)
    if not m:
        continue
    cls, name, typ, cat, *nums = m.groups()
    if cat is None:
        acc, pp, chance, prio = map(int, nums[:4])
        power = 0
    else:
        power, acc, pp, chance, prio = map(int, nums[:5])
    hits = 1
    if "MultiHitAttr" in chunk:
        hits = 2 if "MultiHitType._2)" in chunk else 3 if "MultiHitType._3)" in chunk else 10 if "_10)" in chunk else 3.1
    draw = 1.0
    if cls.startswith("Charging") or "ChargeAttr" in chunk:
        draw = 0.55
    if "RechargeAttr" in chunk:
        draw = 0.6
    if "SacrificialAttr" in chunk:
        draw = 0.4
    if "RecoilAttr" in chunk:
        draw = min(draw, 0.9)
    if re.search(r"StatStageChangeAttr, \[[^\]]*\], -\d, true", chunk):
        draw = min(draw, 0.85)
    moves[name] = {
        "id": MOVES.get(name), "type": TYPES.get(typ, 0), "cat": {"PHYSICAL": 0, "SPECIAL": 1}.get(cat, 2),
        "power": power, "acc": acc, "prio": prio, "hits": hits, "draw": draw,
        "status": "StatusEffectAttr" in chunk and cat is not None and chance > 0,
    }

# Golpes de ovo
egg_src = (src / "data" / "balance" / "moves" / "egg-moves.ts").read_text(encoding="utf-8")
egg = {}
for m in re.finditer(r"\[SpeciesId\.(\w+)\]: \[([^\]]*)\]", egg_src):
    egg[m.group(1)] = re.findall(r"MoveId\.(\w+)", m.group(2))

# Espécies
species = {}
for f in sorted((src / "data" / "balance" / "species").glob("generation-*.ts")):
    text = f.read_text(encoding="utf-8")
    heads = list(re.finditer(r"SpeciesData\[SpeciesId\.(\w+)\] = \{", text))
    for i, h in enumerate(heads):
        block = text[h.end() : heads[i + 1].start() if i + 1 < len(heads) else len(text)]
        get = lambda k: (re.search(rf"\b{k}: (-?[\d.]+)", block) or [None, None])[1]
        name = h.group(1)
        stats = [get(k) for k in ("baseHp", "baseAtk", "baseDef", "baseSpatk", "baseSpdef", "baseSpd")]
        if None in stats:
            continue
        types = re.findall(r"type[12]: PokemonType\.(\w+)", block)
        abil = re.findall(r"ability(?:1|2|Hidden): AbilityId\.(\w+)", block)
        pm = re.search(r"passives: (?:AbilityId\.(\w+)|\{\s*0: AbilityId\.(\w+))", block)
        lv = re.search(r"levelMoves: \[(.*?)\n    \],", block, re.S)
        tm = re.search(r"tms: \[(.*?)\]", block, re.S)
        evo = re.findall(r"SpeciesEvolution\(\{\s*speciesId: SpeciesId\.(\w+)", block)
        root = re.search(r"starter: SpeciesId\.(\w+)", block)
        species[name] = {
            "stats": [int(float(x)) for x in stats],
            "types": [TYPES[t] for t in types if t in TYPES and TYPES[t] >= 0],
            "abil": [a for a in abil if a != "NONE"],
            "passive": (pm.group(1) or pm.group(2)) if pm else None,
            "moves": set(re.findall(r"MoveId\.(\w+)", lv.group(1))) if lv else set(),
            "tms": set(re.findall(r"MoveId\.(\w+)", tm.group(1))) if tm else set(),
            "evo": evo, "root": root.group(1) if root else None,
        }

# Raiz de cada espécie (pela cadeia de evoluções) para herdar os golpes de ovo.
parent = {}
for n, s in species.items():
    for e in s["evo"]:
        parent.setdefault(e, n)
def root_of(n):
    seen = set()
    while n in parent and n not in seen:
        seen.add(n)
        n = parent[n]
    return n


def eff(t, defs):
    v = 1.0
    for d in defs:
        v *= CHART[t][d]
    return v


def attack_value(sp, mv):
    st = sp["stats"]
    have = set(sp["abil"]) | ({sp["passive"]} if sp["passive"] else set())
    atk = (st[1] * (2 if have & {"HUGE_POWER", "PURE_POWER"} else 1)) if mv["cat"] == 0 else st[3]
    power = mv["power"] if mv["power"] > 0 else 60
    acc = 1 if mv["acc"] < 0 else mv["acc"] / 100
    stab = 1.5 if mv["type"] in sp["types"] else 1
    prio = 1.15 if mv["prio"] > 0 else 1
    return power * mv["hits"] * acc * stab * mv["draw"] * prio * (atk / 100) * (1.08 if mv["status"] else 1)


def pct_rank(values):
    order = sorted(values)
    n = len(order)
    import bisect
    return lambda v: bisect.bisect_left(order, v) / max(1, n - 1)


rows = {}
for name, sp in species.items():
    sid = SPECIES.get(name)
    if sid is None:
        continue
    r = root_of(name)
    pool = sp["moves"] | sp["tms"] | set(egg.get(r, []))
    known = [m for m in pool if m in moves]
    attacks = [(m, attack_value(sp, moves[m])) for m in known if moves[m]["cat"] != 2]
    stab = max([v for m, v in attacks if moves[m]["type"] in sp["types"]] or [0])
    best = max([v for _, v in attacks] or [0])
    # Cobertura: tipos que golpes fortes (≥ 70% do melhor) acertam super efetivo.
    strong = [m for m, v in attacks if v >= 0.7 * best]
    cover = sum(1 for d in range(18) if any(CHART[moves[m]["type"]][d] >= 2 for m in strong))
    setup = 1 if any(m in TOP_SETUP for m in known) else 0.5 if any(m in SETUP for m in known) else 0
    recov = 1 if any(m in RECOVERY for m in known) else 0
    ab = max([ABILITY_VALUE.get(a, 0.15) for a in sp["abil"]] or [0.15])
    pas = ABILITY_VALUE.get(sp["passive"], 0.15) if sp["passive"] else 0.15
    st = list(sp["stats"])
    have = set(sp["abil"]) | ({sp["passive"]} if sp["passive"] else set())
    # Habilidades que mudam os atributos de fato: Huge/Pure Power dobram o Atk; Wonder Guard só cai com super efetivo.
    if have & {"HUGE_POWER", "PURE_POWER"}:
        st[1] *= 2
    off = max(st[1], st[3])
    bulk = 1e6 if "WONDER_GUARD" in have else st[0] * (st[2] + st[4]) / 2
    rows[name] = {"sid": sid, "off": off, "spe": st[5], "bulk": bulk, "stab": stab, "best": best, "cover": cover,
                  "setup": setup, "recov": recov, "ab": ab, "pas": pas, "attacks": attacks, "known": known}

R = {k: pct_rank([r[k] for r in rows.values()]) for k in ("off", "spe", "bulk", "stab", "best", "cover")}
score = {}
for name, r in rows.items():
    stats = 0.45 * R["off"](r["off"]) + 0.3 * R["spe"](r["spe"]) + 0.25 * R["bulk"](r["bulk"])
    movesv = 0.45 * R["stab"](r["stab"]) + 0.2 * R["best"](r["best"]) + 0.15 * R["cover"](r["cover"]) + 0.12 * r["setup"] + 0.08 * r["recov"]
    abil = max(0, min(1, 0.45 * r["ab"] + 0.55 * r["pas"] + 0.2))
    score[name] = 0.45 * stats + 0.33 * movesv + 0.22 * abil
rank = pct_rank(list(score.values()))
t = {str(r["sid"]): round(100 * rank(score[n])) for n, r in rows.items()}

# Golpes por espécie: nota 0-100 relativa ao melhor golpe dela; status pelo papel.
s = {}
for name, r in rows.items():
    best = r["best"] or 1
    sp = species[name]
    offensive = max(sp["stats"][1], sp["stats"][3]) >= 90
    out = []
    for m in r["known"]:
        mv = moves[m]
        if mv["id"] is None:
            continue
        if mv["cat"] != 2:
            v = 100 * attack_value(sp, mv) / best
        elif m in TOP_SETUP:
            v = 90 if offensive else 45
        elif m in SETUP:
            v = 60 if offensive else 30
        elif m in RECOVERY:
            v = 65
        else:
            v = STATUS_GOOD.get(m, 8)
        if v >= 20:
            out.append([mv["id"], round(min(100, v))])
    out.sort(key=lambda x: -x[1])
    s[str(r["sid"])] = out[:24]

# Tier geral do golpe pelo valor bruto (poder × acertos × precisão × custo).
def raw(mv):
    if mv["cat"] == 2:
        return 0
    return (mv["power"] if mv["power"] > 0 else 60) * mv["hits"] * (1 if mv["acc"] < 0 else mv["acc"] / 100) * mv["draw"]
g = {}
for name, mv in moves.items():
    if mv["id"] is None:
        continue
    v = raw(mv)
    if mv["cat"] == 2:
        g[str(mv["id"])] = 1 if name in TOP_SETUP or name in RECOVERY else 2 if name in STATUS_GOOD or name in SETUP else 3
    else:
        g[str(mv["id"])] = 0 if v >= 100 else 1 if v >= 80 else 2 if v >= 60 else 3

eggs = {str(SPECIES[k]): [MOVES[m] for m in v if m in MOVES] for k, v in egg.items() if k in SPECIES}
OUT.write_text(json.dumps({"t": t, "s": s, "g": g, "egg": eggs}, separators=(",", ":")), encoding="utf-8")
print(f"{len(t)} espécies, {len(moves)} golpes, {len(eggs)} raízes com golpes de ovo -> {OUT}")
