"""Gera src/main/data/fights.json: adversários possíveis das lutas fixas do modo Clássico.

Uso: python tools/make_fights.py <pasta do repositório pokerogue>
Saída:
  species: { id: [nome, [tipos], [6 atributos base]] }
  trainers: { tipo: [nome, [vaga, ...]] }, vaga = [[espécies possíveis], escudos] ou null quando o jogo sorteia por tipo
  spec: { tipo do treinador: tipo de Pokémon da especialidade }
  waves: { onda: [grupo, [[tipos de treinador da entrada 0], ...]] }; entradas de mesmo índice são da mesma região ou equipe
  rival: { onda: [vaga, ...] }, vaga = [[espécies por entrada], ...]; entradas de mesmo índice são a mesma linha entre as lutas
"""
import json, re, sys
from pathlib import Path

src = Path(sys.argv[1]) / "src"
OUT = Path(__file__).resolve().parent.parent / "src" / "main" / "data" / "fights.json"
TYPES = "NORMAL FIGHTING FLYING POISON GROUND ROCK BUG GHOST STEEL FIRE WATER GRASS ELECTRIC PSYCHIC ICE DRAGON DARK FAIRY".split()


def read(rel):
    return re.sub(r"/\*.*?\*/|//[^\n]*", "", (src / rel).read_text(encoding="utf-8"), flags=re.S)


def enum(rel):
    text, vals, n = read(rel), {}, -1
    for part in text[text.index("{") + 1 : text.rindex("}")].split(","):
        m = re.match(r"\s*([A-Z0-9_]+)\s*(?:=\s*(\d+))?\s*$", part)
        if m:
            n = int(m[2]) if m[2] else n + 1
            vals[m[1]] = n
    return vals


SPECIES, TRAINER, WAVES = enum("enums/species-id.ts"), enum("enums/trainer-type.ts"), enum("enums/fixed-boss-waves.ts")
BY_ID = {v: k for k, v in SPECIES.items()}

dex = {}
for f in (src / "data/balance/species").glob("generation-*.ts"):
    for b in re.split(r"SpeciesData\[SpeciesId\.", re.sub(r"/\*.*?\*/|//[^\n]*", "", f.read_text(encoding="utf-8"), flags=re.S))[1:]:
        if "baseHp" not in b:
            continue
        types = re.search(r"type1: PokemonType\.(\w+),\s*type2: (?:PokemonType\.(\w+)|null)", b)
        stats = [int(re.search(rf"base{s}: (\d+)", b)[1]) for s in ("Hp", "Atk", "Def", "Spatk", "Spdef", "Spd")]
        dex[b[: b.index("]")]] = ([TYPES.index(t) for t in types.groups() if t], stats)

REGION = {"ALOLA": "de Alola", "GALAR": "de Galar", "HISUI": "de Hisui", "PALDEA": "de Paldea"}


def nice(key):
    head, _, tail = key.partition("_")
    if head in REGION:
        return f"{tail.replace('_', ' ').title()} {REGION[head]}"
    return {"HO_OH": "Ho-Oh", "PORYGON_Z": "Porygon-Z", "KOMMO_O": "Kommo-o"}.get(key, key.replace("_", " ").title())


used = set()


def ids(text):
    out = [SPECIES[x] for x in re.findall(r"SpeciesId\.(\w+)", text)]
    used.update(out)
    return out


def balanced(text, i, pair="()"):
    depth = 0
    for j in range(i, len(text)):
        depth += (text[j] == pair[0]) - (text[j] == pair[1])
        if not depth:
            return text[i : j + 1]
    raise SystemExit("parênteses sem par")


def entries(text):
    """Entradas de uma lista: item solto ou sublista, na ordem."""
    return re.findall(r"\[[^\[\]]*\]|\w+Id\.\w+|TrainerType\.\w+", text)


cfg = read("data/trainers/trainer-config.ts")
fixed = read("data/trainers/fixed-battle-configs.ts")
waves, trainers, spec = {}, {}, {}
for m in re.finditer(r"\[ClassicFixedBossWaves\.(\w+)\]: ", fixed):
    name = m[1]
    if not name.startswith(("EVIL_", "ELITE_FOUR", "CHAMPION")):
        continue
    at = fixed.index("getRandomTrainerFunc(", m.end())
    body = balanced(fixed, fixed.index("(", at))
    pool = [[TRAINER[t] for t in re.findall(r"TrainerType\.(\w+)", e)] for e in entries(balanced(body, body.index("["), "[]")[1:-1])]
    if len(pool) != 10:
        raise SystemExit(f"{name}: {len(pool)} entradas, esperava 10")
    waves[WAVES[name]] = ["evil" if name.startswith("EVIL") else "e4", pool]

NAMES = {v: k for k, v in TRAINER.items()}
for wave, (group, pool) in waves.items():
    grunt = any("GRUNT" in NAMES[t] for e in pool for t in e)
    for t in (t for e in pool for t in e):
        key = NAMES[t]
        blk = re.search(rf"\n  \[TrainerType\.{key}\]:(.*?)(?=\n  \[TrainerType\.|\n\}};)", cfg, re.S)
        if not blk:
            raise SystemExit(f"{key} sem configuração")
        blk = blk[1]
        slots = {}
        for p in re.finditer(r"\.setPartyMemberFunc\(", blk):
            call = balanced(blk, p.end() - 1)
            n = int(re.match(r"\(\s*(-?\d+)", call)[1])
            inner = call[call.index("getRandomPartyMemberFunc(") + 24 :]
            boss = re.search(r"setBoss\(true, (\d)\)", inner)
            slots[n] = [ids(balanced(inner, inner.index("["), "[]")), int(boss[1]) if boss else 0]
        named = re.search(r'\.setName\("([^"]+)"\)', blk)
        label = named[1] if named else re.sub(r" (Elite|Champion|\d)$", "", key.replace("_", " ").title())
        full = not grunt and wave not in (66, 114, 164)
        if full and 5 not in slots and group == "evil":
            raise SystemExit(f"{key}: time incompleto")
        trainers[t] = [label, [slots.get(i) for i in range(6)] if full else []]
        s = re.search(r"initForEliteFour\([^;]*?PokemonType\.(\w+), \d\)", blk)
        if s:
            spec[t] = TYPES.index(s[1])

pools = read("data/trainers/rival-party-config.ts")
arrays = {m[1]: [ids(e) for e in entries(balanced(pools, m.end() - 1, "[]")[1:-1])] for m in re.finditer(r"const (SLOT_\w+) = \[", pools)}
rival = {}
for n in range(1, 7):
    at = pools.index(f"RIVAL_{n}_POOL: RivalPoolConfig = [")
    body = balanced(pools, pools.index("= [", at) + 2, "[]")
    rival[WAVES[f"RIVAL_{n}"]] = [arrays[x] for x in re.findall(r"pool: (\w+)", body)]
last = rival[195]
for wave, slots in rival.items():
    for i, slot in enumerate(slots):
        if len(slot) != len(last[i]):
            raise SystemExit(f"Rival onda {wave}, vaga {i + 1}: {len(slot)} linhas, esperava {len(last[i])}")

species = {i: [nice(BY_ID[i]), *dex[BY_ID[i]]] for i in sorted(used)}
OUT.write_text(json.dumps({"species": species, "trainers": trainers, "spec": spec, "waves": waves, "rival": rival}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(len(species), "espécies,", len(trainers), "treinadores,", OUT.stat().st_size, "bytes")
for t in ("LORELEI", "LANCE", "CYNTHIA", "GUZMA_2", "MAXIE", "RIKA"):
    x = trainers[TRAINER[t]]
    print(x[0], spec.get(TRAINER[t]), [s and ("/".join(species[i][0] for i in s[0]), s[1]) for s in x[1]])
