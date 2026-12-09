#!/usr/bin/env python3
"""Publie les 5 derniers matchs de chaque joueur (API officielle de la LNH) dans gamelog.json.
Usage : python3 gamelog.py [players.json] [gamelog.json]
Patineurs : [date, adversaire, D/R, B, A, PTS, +/-, tirs, TOI, PUN, TOI en avantage numérique (s), pts en AN, gameId]
Gardiens  : [date, adversaire, D/R, décision, tirs contre, buts contre, %arrêts, blanchissage, TOI]"""
import json, sys, datetime, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import maj_lnh

STATS = "https://api.nhle.com/stats/rest/en/skater/"


def pages(kind, extra, expr, who="skater"):
    """Toutes les lignes d'un rapport de l'API de statistiques de la LNH (pagination).
    Le tri doit désigner chaque ligne de façon unique : sinon des lignes sont répétées ou sautées d'une page à l'autre
    (rapport match par match : joueur + match). L'API refuse aussi de dépasser 10 000 lignes : appeler par petites périodes."""
    rows, start = [], 0
    q = urllib.parse.quote(expr)
    tri = '[{"property":"playerId","direction":"ASC"}' + (',{"property":"gameId","direction":"ASC"}' if "isGame=true" in extra else "") + "]"
    srt = urllib.parse.quote(tri)
    while True:
        d = maj_lnh.get(f"{STATS.replace('skater', who)}{kind}?limit=100&start={start}&sort={srt}&{extra}cayenneExp={q}")
        rows += d["data"]; start += 100
        if start >= d["total"]:
            return rows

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
                        x.get("points", 0), x.get("plusMinus", 0), x.get("shots", 0), x.get("toi", ""), x.get("pim", 0), None, x.get("powerPlayPoints", 0), x.get("gameId")])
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
    # temps de jeu en avantage numérique par match (rapport « timeonice » match par match) + totaux de la saison
    pp_game, season = {}, {}
    try:
        ds = sorted({r[0] for rows in res.values() for r in rows})
        # une requête par période de 3 jours (quelques centaines de lignes par jour de matchs)
        d0 = datetime.date.fromisoformat(ds[0]) if ds else None
        fen = []
        while d0 and d0.isoformat() <= ds[-1]:
            d1 = d0 + datetime.timedelta(days=2)
            fen.append((d0.isoformat(), d1.isoformat()))
            d0 = d1 + datetime.timedelta(days=1)
        def une(f):
            return pages("timeonice", "isGame=true&", f'gameDate>="{f[0]}" and gameDate<="{f[1]}" and gameTypeId=2')
        with ThreadPoolExecutor(max_workers=4) as ex2:
            for lot in ex2.map(une, fen):
                for x in lot:
                    pp_game[(x["playerId"], x["gameId"])] = x.get("ppTimeOnIce") or 0
        a = (data.get("season") or "2026-27").split("-")
        sid = a[0] + str(int(a[0]) + 1)
        base = f"seasonId={sid} and gameTypeId=2"
        for x in pages("summary", "", base):
            season.setdefault(str(x["playerId"]), {}).update(sog=x.get("shots", 0), ppg=x.get("ppGoals", 0), ppp=x.get("ppPoints", 0), gp=x.get("gamesPlayed", 0))
        for x in pages("timeonice", "", base):
            season.setdefault(str(x["playerId"]), {})["ppt"] = round(x.get("ppTimeOnIcePerGame") or 0)
        for x in pages("summary", "", base, "goalie"):
            season.setdefault(str(x["playerId"]), {}).update(w=x.get("wins", 0), so=x.get("shutouts", 0), gp=x.get("gamesPlayed", 0))
    except Exception as e:
        print("Temps en avantage numérique / totaux de saison : inaccessibles, valeurs précédentes conservées :", e)
        season = old.get("s", {})
    for nhl, rows in res.items():
        for r in rows:
            if len(r) == 13 and r[10] is None:
                r[10] = pp_game.get((int(nhl), r[12]))
    if len(res) < 0.8 * len(todo):
        sys.exit(f"ERREUR : seulement {len(res)}/{len(todo)} joueurs lus ({fails} échecs), rien n'est écrit")
    new = {"season": data.get("season", ""), "p": res, "s": season}
    if {k: v for k, v in old.items() if k != "updated"} == new:
        print("Aucun changement"); return
    new["updated"] = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    json.dump(new, open(gj, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"gamelog.json écrit : {len(res)} joueurs, {fails} échecs")


if __name__ == "__main__":
    main(*sys.argv[1:3])
