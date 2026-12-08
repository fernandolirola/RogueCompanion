"""Gera src/main/data/cardart.json: a carta mais rara e bonita de cada espécie, para a arte opcional da Dex.

Uso: python -X utf8 -I tools/make_cardart.py <pasta do pokemon-tcg-data> [prices.json]
(github.com/PokemonTCG/pokemon-tcg-data, pastas cards/en e sets). Saída: {"<dex>": ["<url small>", full]},
full = 1 quando a ilustração cobre a carta inteira. prices.json ({set: {card id: preço de mercado TCGplayer}})
escolhe entre as cartas full art a mais procurada; sem ele, a mais rara e depois a mais nova.
"""
import json
import re
import sys
from pathlib import Path

repo = Path(sys.argv[1])
prices = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")) if len(sys.argv) > 2 else {}
price_of = {cid: p for cards in prices.values() for cid, p in cards.items()}
out = Path(__file__).resolve().parent.parent / "src" / "main" / "data" / "cardart.json"

# Prioridade por raridade; full = arte de carta inteira.
RARITY = [
    (r"special illustration", 100, 1), (r"illustration rare", 90, 1), (r"hyper|gold", 80, 1),
    (r"trainer gallery|character", 75, 1), (r"ultra|full art", 60, 1),
    # Rainbow: versões pastel lavadas, com cabeçalho e caixas de habilidade por cima.
    (r"rainbow", 30, 0),
    # Secret e Shiny incluem reimpressões no estilo antigo (com a barra do nome): ficam fora do "arte inteira".
    (r"secret|shiny", 45, 0), (r"vmax|vstar|\bv\b|\bex\b|gx|radiant|amazing", 35, 0),
    (r"double rare|holo", 25, 0), (r"rare", 15, 0),
]


# Cartas revisadas à mão (folhas de contato): Pokémon minúsculo na cena, pessoas no quadro, texto sobre a arte.
EXCLUDE = {
    "https://images.pokemontcg.io/sv3pt5/169.png",
    "https://images.scrydex.com/pokemon/me2pt5-239/small",
    "https://images.pokemontcg.io/sv3pt5/177.png",
    "https://images.pokemontcg.io/sv1/204.png",
    "https://images.pokemontcg.io/sv3/202.png",
    "https://images.pokemontcg.io/sv2/219.png",
    "https://images.pokemontcg.io/sv6/169.png",
    "https://images.pokemontcg.io/me2/102.png",
    "https://images.pokemontcg.io/sv8pt5/155.png",
    "https://images.pokemontcg.io/sv8pt5/161.png",
    "https://images.pokemontcg.io/sv4pt5/212.png",
    "https://images.pokemontcg.io/sv9/165.png",
    "https://images.pokemontcg.io/sv8/212.png",
    "https://images.pokemontcg.io/sv6/172.png",
    "https://images.pokemontcg.io/sv7/145.png",
    "https://images.pokemontcg.io/swsh12pt5gg/GG12.png",
    "https://images.pokemontcg.io/swsh12pt5gg/GG02.png",
    "https://images.pokemontcg.io/sv3/212.png",
    "https://images.pokemontcg.io/sm10/223.png",
    "https://images.pokemontcg.io/sv5/181.png",
    "https://images.pokemontcg.io/sv8pt5/144.png",
    "https://images.pokemontcg.io/sv8pt5/150.png",
    "https://images.pokemontcg.io/rsv10pt5/92.png",
    "https://images.pokemontcg.io/rsv10pt5/116.png",
    "https://images.pokemontcg.io/sv7/168.png",
    "https://images.pokemontcg.io/zsv10pt5/113.png",
    "https://images.pokemontcg.io/rsv10pt5/146.png",
    "https://images.pokemontcg.io/rsv10pt5/95.png",
    "https://images.pokemontcg.io/sv1/205.png",
    "https://images.pokemontcg.io/me1/141.png",
    "https://images.scrydex.com/pokemon/me3-92/small",
    "https://images.pokemontcg.io/sm3/160.png",
    "https://images.pokemontcg.io/sm9/188.png",
    "https://images.pokemontcg.io/sv7/149.png",
    "https://images.pokemontcg.io/sv4/220.png",
    "https://images.pokemontcg.io/sv4/191.png",
    "https://images.pokemontcg.io/sv2/214.png",
    "https://images.pokemontcg.io/sv8/221.png",
    "https://images.pokemontcg.io/sv5/179.png",
    "https://images.pokemontcg.io/sv10/198.png",
    "https://images.pokemontcg.io/sv6/185.png",
    "https://images.pokemontcg.io/sv3/222.png",
    "https://images.pokemontcg.io/sv8pt5/165.png",
    "https://images.scrydex.com/pokemon/me6-110/small",
    "https://images.pokemontcg.io/sv2/258.png",
    "https://images.pokemontcg.io/sv2/206.png",
    "https://images.pokemontcg.io/sv8pt5/147.png",
    "https://images.pokemontcg.io/sv2/198.png",
    "https://images.pokemontcg.io/sv1/217.png",
    "https://images.pokemontcg.io/sv1/246.png",
    "https://images.pokemontcg.io/sv4/248.png",
    "https://images.pokemontcg.io/sv2/257.png",
    "https://images.pokemontcg.io/sv6/171.png",
    "https://images.pokemontcg.io/sv6/210.png",
    "https://images.pokemontcg.io/sv8pt5/145.png",
    "https://images.pokemontcg.io/sv8pt5/169.png",
    "https://images.pokemontcg.io/sv10/202.png",
    "https://images.pokemontcg.io/sv8/238.png",
    "https://images.pokemontcg.io/sv10/203.png",
    "https://images.pokemontcg.io/sv3pt5/175.png",
    "https://images.pokemontcg.io/sm7/155.png",
    "https://images.pokemontcg.io/sv2/218.png",
    "https://images.pokemontcg.io/sv6pt5/66.png",
    "https://images.pokemontcg.io/sm8/200.png",
    "https://images.pokemontcg.io/xy5/154.png",
    "https://images.pokemontcg.io/sv4/188.png",
    "https://images.pokemontcg.io/xy8/156.png",
    "https://images.pokemontcg.io/swsh5/146.png",
    "https://images.pokemontcg.io/swsh12/181.png",
    "https://images.pokemontcg.io/me1/148.png",
    "https://images.pokemontcg.io/swsh12pt5gg/GG08.png",
    "https://images.pokemontcg.io/swsh12pt5gg/GG03.png",
    "https://images.pokemontcg.io/sv6/182.png",
    "https://images.pokemontcg.io/sv6/174.png",
    "https://images.pokemontcg.io/swsh11/186.png",
    "https://images.pokemontcg.io/sv4/195.png",
    "https://images.pokemontcg.io/swsh7/196.png",
    "https://images.pokemontcg.io/sm9/167.png",
    "https://images.pokemontcg.io/sv4/246.png",
    "https://images.pokemontcg.io/sm6/127.png",
    "https://images.pokemontcg.io/swsh12pt5gg/GG09.png",
    "https://images.pokemontcg.io/sv4/196.png",
    "https://images.pokemontcg.io/swsh2/187.png",
    "https://images.pokemontcg.io/swsh5/151.png",
    "https://images.pokemontcg.io/swsh10/175.png",
    "https://images.pokemontcg.io/sv4/202.png",
    "https://images.pokemontcg.io/sv6/178.png",
    "https://images.pokemontcg.io/swsh5/145.png",
    "https://images.pokemontcg.io/sm3/141.png",
    "https://images.pokemontcg.io/sm5/145.png",
    "https://images.pokemontcg.io/swsh5/153.png",
}

# Espécies cujas cartas full art têm texto ou cabeçalho sobre a arte: ficam com a arte oficial.
OFFICIAL_ONLY = {45, 89, 130, 194, 199, 205, 254, 484, 720, 786, 788, 792, 793, 794, 796, 797, 798, 800, 804, 806, 815, 887, 892, 1017, 1024}

def rank(r):
    for pat, n, full in RARITY:
        if re.search(pat, r or "", re.I):
            return n, full
    return 0, 0


release = {s["id"]: s.get("releaseDate", "") for s in json.loads((repo / "sets" / "en.json").read_text(encoding="utf-8"))}
best = {}
for f in (repo / "cards" / "en").glob("*.json"):
    for c in json.loads(f.read_text(encoding="utf-8")):
        if c.get("supertype") != "Pokémon" or not c.get("images", {}).get("small") or c["images"]["small"] in EXCLUDE:
            continue
        n, full = rank(c.get("rarity"))
        # Full art primeiro; dentro delas as de ilustração (sem texto sobre a arte) antes de Ultra/Hyper;
        # aí o preço de mercado (procura); depois raridade e lançamento.
        illus = 1 if full and re.search(r"illustration|trainer gallery|character", c.get("rarity") or "", re.I) else 0
        key = (full, illus, price_of.get(c["id"], 0) if full else 0, n, release.get(f.stem, ""))
        # Cartas com vários Pokémon (TAG TEAM) ficam de fora: a arte não é só dele.
        dex = c.get("nationalPokedexNumbers") or []
        if len(dex) != 1:
            continue
        d = dex[0]
        if d not in best or key > best[d][0]:
            best[d] = (key, c["images"]["small"], full)

data = {str(d): [v[1], 0 if d in OFFICIAL_ONLY else v[2]] for d, v in sorted(best.items())}
out.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
full = sum(1 for v in data.values() if v[1])
print(f"{len(data)} espécies, {full} com arte de carta inteira, {out.stat().st_size // 1024} KB")
