"""Gera src/main/data/movesets.json com tiers de golpes a partir da Smogon.

Uso: python tools/make_movesets.py <pasta sets> <pasta stats>
  pasta sets: gen1..gen9.json de data.pkmn.cc/sets, species-id.ts e move-id.ts do pokerogue, moves.json do Showdown
  pasta stats: arquivos chaos de smogon.com/stats/<mês>/chaos/<formato>-0.json (só formatos singles)
Saída: { s: { speciesId: [[moveId, nota 0-100], ...] }, g: { moveId: tier 0-3 } }
  s: por espécie, nota = % dos times que usam o golpe (uso real); sem dados de uso, vem dos sets de exemplo.
  g: tier geral do golpe (0 S, 1 A, 2 B, 3 C) pela parcela de todos os times que o usam.
  t: força competitiva da espécie 0-100, pelo formato mais alto em que tem pelo menos 4,52% de uso (corte da Smogon).
"""
import json, re, sys
from collections import defaultdict
from pathlib import Path

src = Path(sys.argv[1])
stats_dir = Path(sys.argv[2])
out = Path(__file__).resolve().parent.parent / "src" / "main" / "data" / "movesets.json"

def enum_values(path):
    text = re.sub(r"/\*.*?\*/", "", path.read_text(encoding="utf-8"), flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    body = text[text.index("{") + 1 : text.rindex("}")]
    vals, n = {}, -1
    for part in body.split(","):
        part = part.strip()
        if not part:
            continue
        m = re.match(r"([A-Z0-9_]+)\s*(?:=\s*(\d+))?$", part)
        if not m:
            continue
        n = int(m.group(2)) if m.group(2) else n + 1
        vals[m.group(1)] = n
    return vals

def key(name):
    s = name.upper().replace("É", "E").replace("♀", "_F").replace("♂", "_M")
    s = re.sub(r"[’'.:%]", "", s)
    s = re.sub(r"[^A-Z0-9]+", "_", s).strip("_")
    return s

species = enum_values(src / "species-id.ts")
abilities = enum_values(src / "ability-id.ts")
NATURES = ["HARDY", "LONELY", "BRAVE", "ADAMANT", "NAUGHTY", "BOLD", "DOCILE", "RELAXED", "IMPISH", "LAX", "TIMID", "HASTY", "SERIOUS",
           "JOLLY", "NAIVE", "MODEST", "MILD", "QUIET", "BASHFUL", "RASH", "CALM", "GENTLE", "SASSY", "CAREFUL", "QUIRKY"]
nat_set = defaultdict(lambda: defaultdict(float))
abil_set = defaultdict(lambda: defaultdict(float))
nat_use = defaultdict(lambda: defaultdict(float))
abil_use = defaultdict(lambda: defaultdict(float))
def add_named(acc, names, table, w):
    names = names if isinstance(names, list) else [names]
    for n in names:
        k = key(n)
        if k in table:
            acc[table[k]] += w / len(names)
moves = enum_values(src / "move-id.ts")
REGION = {"Alola": "ALOLA", "Galar": "GALAR", "Hisui": "HISUI", "Paldea": "PALDEA", "Bloodmoon": "BLOODMOON"}

def species_id(name):
    k = key(name)
    if k in species:
        return species[k]
    base, _, form = name.partition("-")
    for suffix, prefix in REGION.items():
        if form.startswith(suffix):
            k2 = f"{prefix}_{key(base)}"
            if k2 in species:
                return species[k2]
            k3 = f"{k2}_{key(form[len(suffix):])}" if form[len(suffix):] else None
            if k3 and k3 in species:
                return species[k3]
    return None

GEN_WEIGHT = {9: 1.0, 8: 0.6, 7: 0.45, 6: 0.35, 5: 0.3, 4: 0.25, 3: 0.2, 2: 0.15, 1: 0.1}
scores = defaultdict(lambda: defaultdict(float))
missing_species, missing_moves = set(), set()
for gen, w in GEN_WEIGHT.items():
    data = json.loads((src / f"gen{gen}.json").read_text(encoding="utf-8"))
    for name, formats in data.items():
        sid = species_id(name)
        if sid is None:
            missing_species.add(name)
            continue
        for sets in formats.values():
            for s in sets.values():
                if s.get("nature"):
                    add_named(nat_set[sid], s["nature"], {n: i for i, n in enumerate(NATURES)}, w)
                if s.get("ability"):
                    add_named(abil_set[sid], s["ability"], abilities, w)
                for slot in s.get("moves", []):
                    opts = slot if isinstance(slot, list) else [slot]
                    for mv in opts:
                        mk = key(re.sub(r"^Hidden Power .*", "Hidden Power", mv))
                        if mk not in moves:
                            missing_moves.add(mv)
                            continue
                        scores[sid][moves[mk]] += w / len(opts)

set_score = {}
for sid, mv in scores.items():
    best = max(mv.values())
    set_score[sid] = {m: v / best for m, v in mv.items()}

# Uso real: fração dos times da espécie que levam o golpe, média ponderada por amostra e geração.
sd_moves = json.loads((src / "moves.json").read_text(encoding="utf-8"))
sd_to_id = {}
for sd_id, info in sd_moves.items():
    mk = key(re.sub(r"^Hidden Power .*", "Hidden Power", info["name"]))
    if mk in moves:
        sd_to_id[sd_id] = moves[mk]
    elif sd_id.startswith("hiddenpower"):
        sd_to_id[sd_id] = moves["HIDDEN_POWER"]
MIN_RAW = 50
use_num = defaultdict(lambda: defaultdict(float))
use_den = defaultdict(float)
# Força da espécie: melhor formato em que passa do corte de uso. Gerações antigas valem menos.
FORMAT_STRENGTH = {"ubers": 100, "nationaldexubers": 100, "ou": 85, "nationaldex": 85, "uu": 70, "nationaldexuu": 70, "ru": 58, "nu": 46, "pu": 36, "zu": 26}
OLD_GEN = {8: 0.9, 7: 0.85, 6: 0.8, 5: 0.75, 4: 0.7, 3: 0.65, 2: 0.6, 1: 0.55}
strength = {}
for f in sorted(stats_dir.glob("*.json")):
    gen = int(re.match(r"gen(\d)", f.name).group(1))
    w = GEN_WEIGHT[gen]
    data = json.loads(f.read_text(encoding="utf-8"))["data"]
    fmt = re.sub(r"^gen\d", "", f.stem)
    for name, d in data.items():
        sid = species_id(name)
        if sid is not None and fmt in FORMAT_STRENGTH and d.get("usage", 0) >= 0.0452:
            v = round(FORMAT_STRENGTH[fmt] * OLD_GEN.get(gen, 1.0))
            strength[sid] = max(strength.get(sid, 0), v)
        raw = d.get("Raw count", 0)
        if sid is None or raw < MIN_RAW:
            continue
        weight = w * min(raw, 20000) ** 0.5
        use_den[sid] += weight
        total = sum(d["Abilities"].values()) or raw
        for ab, n in d["Abilities"].items():
            k = next((a for a in abilities if a.replace("_", "").lower() == ab), None)
            if k:
                abil_use[sid][abilities[k]] += weight * n / total
        spread_total = sum(d["Spreads"].values()) or 1
        for sp, n in d["Spreads"].items():
            nat = sp.split(":")[0].upper()
            if nat in NATURES and gen >= 3:
                nat_use[sid][NATURES.index(nat)] += weight * n / spread_total
        for sd_id, n in d["Moves"].items():
            if sd_id in sd_to_id:
                use_num[sid][sd_to_id[sd_id]] += weight * min(1.0, n / total)

species_out = {}
global_acc = defaultdict(float)
for sid in set(set_score) | set(use_den):
    usage = {m: v / use_den[sid] for m, v in use_num[sid].items()} if sid in use_den else {}
    merged = dict(usage)
    for m, v in set_score.get(sid, {}).items():
        merged[m] = max(merged.get(m, 0.0), 0.7 * v if usage else v)
    row = sorted(((m, round(v * 100)) for m, v in merged.items() if v >= 0.05), key=lambda x: -x[1])
    if row:
        species_out[str(sid)] = [list(x) for x in row]
    for m, v in usage.items():
        global_acc[m] += use_den[sid] * v

# No PokeRogue quem ainda evolui vira o estágio final: a linha usa os sets do final, e os da própria espécie
# entram pela metade (formatos de NFE antigos dão notas estranhas, como Fire Fang S no Charmeleon).
dex_path = src / "pokedex.json"
if dex_path.exists():
    sd_dex = json.loads(dex_path.read_text(encoding="utf-8"))
    by_name = {key(v["name"]): k for k, v in sd_dex.items()}
    def finals(sd_key, seen=()):
        evos = sd_dex.get(sd_key, {}).get("evos") or []
        out = []
        for e in evos:
            k = by_name.get(key(e))
            if k and k not in seen:
                out += finals(k, seen + (k,)) or [k]
        return out
    base_rows = {k: dict(v) for k, v in species_out.items()}
    for sd_key, info in sd_dex.items():
        if info.get("forme") or not info.get("evos"):
            continue
        sid = species_id(info["name"])
        if sid is None:
            continue
        merged = {m: v * 0.5 for m, v in base_rows.get(str(sid), {}).items()}
        found = False
        for fk in finals(sd_key):
            fid = species_id(sd_dex[fk]["name"])
            for m, v in (base_rows.get(str(fid), {}) if fid is not None else {}).items():
                merged[m] = max(merged.get(m, 0), v); found = True
        if found:
            species_out[str(sid)] = [[m, round(v)] for m, v in sorted(merged.items(), key=lambda x: -x[1]) if v >= 5]

# Natureza e habilidade: uso real quando há; senão os sets de exemplo. Pré-evolução herda a natureza do final.
def shares(use, sets_acc, sid):
    if sid in use_den and use[sid]:
        acc = {k: v / use_den[sid] for k, v in use[sid].items()}
    else:
        tot = sum(sets_acc[sid].values())
        acc = {k: v / tot for k, v in sets_acc[sid].items()} if tot else {}
    return [[k, round(v * 100)] for k, v in sorted(acc.items(), key=lambda x: -x[1]) if v >= 0.05]
nat_out, abil_out = {}, {}
for sid in set(nat_set) | set(nat_use) | set(abil_set) | set(abil_use):
    n = shares(nat_use, nat_set, sid)
    a = shares(abil_use, abil_set, sid)
    if n: nat_out[str(sid)] = n
    if a: abil_out[str(sid)] = a
if dex_path.exists():
    for sd_key, info in sd_dex.items():
        if info.get("forme") or not info.get("evos"):
            continue
        sid = species_id(info["name"])
        for fk in finals(sd_key):
            fid = species_id(sd_dex[fk]["name"])
            if sid is not None and fid is not None and str(fid) in nat_out:
                nat_out[str(sid)] = nat_out[str(fid)]
                break

ability_names = [""] * (max(abilities.values()) + 1)
for k, v in abilities.items():
    ability_names[v] = " ".join(w.capitalize() for w in k.split("_"))

# Tier geral: parcela de todos os times (ponderada pela amostra de cada espécie) que leva o golpe; cortes por percentil.
all_weight = sum(use_den.values())
gscore = {m: v / all_weight for m, v in global_acc.items() if v / all_weight >= 0.0005}
ranked = sorted(gscore, key=lambda m: -gscore[m])
cuts = [0.08, 0.25, 0.55]
global_out = {}
for i, m in enumerate(ranked):
    q = i / len(ranked)
    global_out[str(m)] = 0 if q < cuts[0] else 1 if q < cuts[1] else 2 if q < cuts[2] else 3

out.write_text(json.dumps({"s": species_out, "g": global_out, "t": {str(k): v for k, v in strength.items()}, "n": nat_out, "a": abil_out, "an": ability_names}, separators=(",", ":")), encoding="utf-8")
print(f"{len(strength)} espécies com força, {len(species_out)} espécies, {len(global_out)} golpes com tier geral, {out.stat().st_size // 1024} KB")
print("Espécies sem id (sets):", len(missing_species))
print("Golpes sem id:", sorted(missing_moves))
