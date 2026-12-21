"""Gera src/main/data/guide.json: tiers de starters dos guias da DexBattler (atualizados em dezembro de 2026).

Uso: python tools/make_guide.py <pasta do repositório pokerogue>
Entrada por starter: tier, papel (carry, sup = suporte, eco = dinheiro e itens) e o que precisa estar liberado para o tier valer:
golpes de ovo, passiva e o bit da habilidade (1, 2 ou 4, a oculta). O script para se um golpe de ovo ou espécie não existir no jogo.
Saída: { speciesId: [tier 0-4 (SSS a B), papel 0-2, [golpes de ovo], passiva 0/1, bit da habilidade (0 = qualquer), motivo] }
"""
import json, re, sys
from pathlib import Path

src = Path(sys.argv[1]) / "src"
OUT = Path(__file__).resolve().parent.parent / "src" / "main" / "data" / "guide.json"


def enum(path):
    text = re.sub(r"/\*.*?\*/|//[^\n]*", "", path.read_text(encoding="utf-8"), flags=re.S)
    vals, n = {}, -1
    for part in text[text.index("{") + 1 : text.rindex("}")].split(","):
        m = re.match(r"\s*([A-Z0-9_]+)\s*(?:=\s*(\d+))?\s*$", part)
        if m:
            n = int(m[2]) if m[2] else n + 1
            vals[m[1]] = n
    return vals


SPECIES, MOVES = enum(src / "enums" / "species-id.ts"), enum(src / "enums" / "move-id.ts")
egg_src = (src / "data" / "balance" / "moves" / "egg-moves.ts").read_text(encoding="utf-8")
EGG = {m[1]: re.findall(r"MoveId\.(\w+)", m[2]) for m in re.finditer(r"\[SpeciesId\.(\w+)\]: \[([^\]]*)\]", egg_src)}

# Starters com detalhe no guia: nome: (tier, papel, golpes de ovo, passiva, bit da habilidade, motivo)
DETAIL = {
    "ZACIAN": ("SSS", "carry", ["BITTER_BLADE"], 0, 0, "Bitter Blade cura enquanto varre"),
    "PACHIRISU": ("SSS", "eco", [], 1, 2, "Pickup e passiva Honey Gather: itens e dinheiro"),
    "RAYQUAZA": ("SSS", "carry", ["DRAGON_DARTS"], 0, 0, "Dragon Darts com Air Lock"),
    "BULBASAUR": ("SS", "sup", ["SAPPY_SEED"], 1, 0, "Leech Seed contra chefes, passiva Grassy Surge"),
    "CUTIEFLY": ("SS", "eco", [], 1, 0, "Honey Gather e passiva Pickup"),
    "DARKRAI": ("SS", "carry", ["FIERY_WRATH"], 0, 0, "Fiery Wrath e Dark Void"),
    "FUECOCO": ("SS", "carry", [], 0, 0, "Torch Song cresce a cada uso"),
    "GROUDON": ("SS", "carry", ["MORNING_SUN"], 0, 0, "Drought com cura de Morning Sun"),
    "KYOGRE": ("SS", "carry", ["WILDBOLT_STORM"], 0, 0, "Drizzle com Wildbolt Storm"),
    "RESHIRAM": ("SS", "carry", ["ERUPTION"], 1, 0, "Eruption com a passiva Orichalcum Pulse"),
    "TEDDIURSA": ("SS", "eco", [], 0, 0, "Pickup ou Honey Gather: itens ou dinheiro"),
    "YVELTAL": ("SS", "carry", ["FIERY_WRATH"], 1, 0, "Dark Aura e passiva Soul-Heart"),
    "ZIGZAGOON": ("SS", "eco", [], 0, 0, "Pickup: itens de graça"),
    "NACLI": ("S", "sup", [], 1, 2, "Salt Cure contra chefes, com Sturdy e passiva Solid Rock"),
    "PYUKUMUKU": ("S", "sup", ["SALT_CURE"], 1, 4, "Unaware e Salt Cure contra chefes"),
    "SMEARGLE": ("S", "sup", [], 0, 0, "aprende quase tudo, Dark Void"),
    "PUMPKABOO": ("S", "eco", [], 0, 0, "Pickup: itens de graça"),
    "CORSOLA": ("A", "sup", ["SALT_CURE"], 0, 0, "Salt Cure contra chefes"),
    "SHUCKLE": ("A", "sup", ["SALT_CURE"], 0, 0, "Sturdy e Salt Cure contra chefes"),
    "TURTWIG": ("A", "sup", [], 0, 0, "Leech Seed contra chefes"),
    "TANDEMAUS": ("S", "eco", [], 0, 2, "Pickup: itens de graça"),
}
PLAIN = {
    ("SS", "carry"): "ARCEUS BLOODMOON_URSALUNA CALYREX CHI_YU ETERNATUS HO_OH KARTANA KORAIDON KYUREM LATIOS LUGIA MAGEARNA MEWTWO MIRAIDON SPECTRIER TERAPAGOS XURKITREE ZAMAZENTA ZEKROM ZYGARDE",
    ("S", "carry"): "ABRA AXEW BAGON BELDUM BLACEPHALON BUZZWOLE CHARMANDER CHIEN_PAO CHIMCHAR CYNDAQUIL DEINO DEOXYS DIALGA DIANCIE DRATINI DRILBUR DURALUDON ENAMORUS FLAMIGO FROAKIE GALAR_DARUMAKA GASTLY GIBLE GIMMIGHOUL GIRATINA GROOKEY HAWLUCHA HOOPA JIRACHI LARVITAR LITTEN LITWICK MAGNEMITE MUDKIP NIHILEGO PALKIA PAWNIARD PHEROMOSA POIPOLE POPPLIO QUAXLY RALTS RIOLU SANDILE SCORBUNNY SCYTHER SHELLDER SNIVY SPRIGATITO THUNDURUS TORCHIC TOTODILE ZAPDOS ZERAORA ZORUA",
    ("S", "sup"): "COTTONEE FERROSEED MIMIKYU PHANTUMP SHROOMISH TINKATINK YAMASK",
    ("S", "eco"): "MEOWTH",
    ("A", "sup"): "ARON CHESPIN CHIKORITA GULPIN KOFFING NINCADA NOSEPASS PARAS PIPLUP ROWLET SKARMORY SQUIRTLE TING_LU TROPIUS WO_CHIEN",
    ("A", "carry"): "CELESTEELA COSMOG DREEPY FENNEKIN GUZZLORD OSHAWOTT SOBBLE TEPIG TREECKO",
}
TIER = ["SSS", "SS", "S", "A", "B"]
ROLE = ["carry", "sup", "eco"]

out = {}
for name, (tier, role, eggs, passive, ability, why) in DETAIL.items():
    for m in eggs:
        if m not in EGG.get(name, []):
            sys.exit(f"{name}: {m} não é golpe de ovo ({EGG.get(name)})")
    out[SPECIES[name]] = [TIER.index(tier), ROLE.index(role), [MOVES[m] for m in eggs], passive, ability, why]
for (tier, role), names in PLAIN.items():
    for name in names.split():
        out[SPECIES[name]] = [TIER.index(tier), ROLE.index(role), [], 0, 0, ""]
OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"{len(out)} starters -> {OUT}")
