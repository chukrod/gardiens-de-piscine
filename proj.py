#!/usr/bin/env python3
"""Projections ESPN (saison à venir, sinon saison en cours) -> projections.json.
Usage : python3 proj.py projections.json [année_de_fin_de_saison]
Garde les chiffres bruts (buts, passes, victoires, jeux blancs, matchs) : le site calcule les points du pool
avec le pointage du moment. Clé = nom sans accents/espaces ; ex. connor-mcdavid."""
import json, subprocess, sys, re, unicodedata
from datetime import datetime, timezone

URL = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/fhl/seasons/{y}/segments/0/leaguedefaults/1?view=kona_player_info"
# identifiants de statistiques ESPN (hockey) : patineurs 13 buts, 14 passes, 30 matchs ; gardiens 0 départs, 1 victoires, 7 jeux blancs
G, A, GP, GS, W, SO = "13", "14", "30", "0", "1", "7"


def slug(s):
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def get(y):
    flt = {"players": {"limit": 2000, "sortPercOwned": {"sortPriority": 1, "sortAsc": False},
                       "filterStatsForTopScoringPeriodIds": {"value": 5, "additionalValue": [f"10{y}"]}}}
    out = subprocess.run(["curl", "-sfL", "-m", "60", "-H", "Accept: application/json", "-A", "Mozilla/5.0",
                          "-H", "x-fantasy-filter: " + json.dumps(flt), URL.format(y=y)], capture_output=True, text=True)
    if out.returncode != 0:
        return None
    try:
        return json.loads(out.stdout)
    except ValueError:
        return None


def parse(data, y):
    res = {}
    for e in (data or {}).get("players", []):
        p = e.get("player") or {}
        st = next((s for s in p.get("stats", []) if s.get("statSourceId") == 1 and s.get("statSplitTypeId") == 0
                   and s.get("seasonId") == y and s.get("stats")), None)
        if not st or not p.get("fullName"):
            continue
        s = st["stats"]
        if p.get("defaultPositionId") == 5:
            if not s.get(W) and not s.get(GS):
                continue
            r = {"pos": "G", "gp": round(s.get(GS, 0)), "w": round(s.get(W, 0), 1), "so": round(s.get(SO, 0), 1)}
        else:
            if not s.get(GP):
                continue
            r = {"pos": "S", "gp": round(s.get(GP, 0)), "g": round(s.get(G, 0), 1), "a": round(s.get(A, 0), 1)}
        res.setdefault(slug(p["fullName"]), r)
    return res


def main(path, fin=None):
    now = datetime.now(timezone.utc)
    fin = int(fin) if fin else (now.year + 1 if now.month >= 7 else now.year)
    for y in (fin + 1, fin):
        res = parse(get(y), y)
        if len(res) >= 300:
            out = {"season": f"{y-1}-{str(y)[2:]}", "updated": now.strftime("%Y-%m-%dT%H:%MZ"), "p": res}
            json.dump(out, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
            print(f"{len(res)} projections, saison {out['season']}")
            return 0
        print(f"saison {y} : {len(res)} projections, ignorée")
    print("ERREUR : aucune projection ESPN lisible")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None))
