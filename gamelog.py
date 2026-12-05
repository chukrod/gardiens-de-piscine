#!/usr/bin/env python3
"""Publie les 5 derniers matchs de chaque joueur (API officielle de la LNH) dans gamelog.json.
Usage : python3 gamelog.py [players.json] [gamelog.json]
Patineurs : [date, adversaire, D/R, B, A, PTS, +/-, tirs, TOI, PUN]
Gardiens  : [date, adversaire, D/R, décision, tirs contre, buts contre, %arrêts, blanchissage, TOI]"""
import json, sys, datetime
from concurrent.futures import ThreadPoolExecutor
import maj_lnh

URL = "https://api-web.nhle.com/v1/player/%d/game-log/now"


def one(p):
    try:
        j = maj_lnh.get(URL % p["nhl"])
    except Exception as e:
        return p["nhl"], None, str(e)
    g = sorted(j.get("gameLog", []), key=lambda x: x.get("gameDate", ""), reverse=True)[:5]
    out = []
    for x in g:
        if p["pos"] == "G":
            out.append([x["gameDate"], x.get("opponentAbbrev", ""), x.get("homeRoadFlag", ""), x.get("decision", ""), x.get("shotsAgainst", 0),
                        x.get("goalsAgainst", 0), round(x.get("savePctg") or 0, 3), x.get("shutouts", 0), x.get("toi", "")])
        else:
            out.append([x["gameDate"], x.get("opponentAbbrev", ""), x.get("homeRoadFlag", ""), x.get("goals", 0), x.get("assists", 0),
                        x.get("points", 0), x.get("plusMinus", 0), x.get("shots", 0), x.get("toi", ""), x.get("pim", 0)])
    return p["nhl"], out, ""


def main(pj="players.json", gj="gamelog.json"):
    data = json.load(open(pj))
    try:
        old = json.load(open(gj))
    except Exception:
        old = {}
    prev = old.get("p", {})
    todo = [p for p in data["players"] if p.get("nhl") and (p.get("gp") or 0) > 0]
    res, fails = {}, 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for nhl, rows, err in ex.map(one, todo):
            if rows is None:
                fails += 1
                if str(nhl) in prev:
                    res[str(nhl)] = prev[str(nhl)]
            else:
                res[str(nhl)] = rows
    if len(res) < 0.8 * len(todo):
        sys.exit(f"ERREUR : seulement {len(res)}/{len(todo)} joueurs lus ({fails} échecs), rien n'est écrit")
    new = {"season": data.get("season", ""), "p": res}
    if {k: v for k, v in old.items() if k != "updated"} == new:
        print("Aucun changement"); return
    new["updated"] = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    json.dump(new, open(gj, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"gamelog.json écrit : {len(res)} joueurs, {fails} échecs")


if __name__ == "__main__":
    main(*sys.argv[1:3])
