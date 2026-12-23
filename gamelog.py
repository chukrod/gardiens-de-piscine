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
        flags = "isAggregate=false&isGame=true&" if "isGame=true" in extra else "isAggregate=false&isGame=false&"
        d = maj_lnh.get(f"{STATS.replace('skater', who)}{kind}?{flags}limit=100&start={start}&sort={srt}&cayenneExp={q}")
        rows += d["data"]; start += 100
        if start >= d["total"]:
            return rows

URL = "https://api-web.nhle.com/v1/player/%d/game-log/now"
OTG = set()  # matchs de la saison terminés en prolongation / tirs de barrage (rempli par main)


def decision(x):
    """Décision du gardien : W, WO (victoire en prolongation ou tirs de barrage), L, O (défaite en prolongation)."""
    d = x.get("decision", "")
    return "WO" if d == "W" and x.get("gameId") in OTG else d


def one(p):
    try:
        j = maj_lnh.get(URL % p["nhl"])
    except Exception as e:
        return p["nhl"], None, str(e), None
    allg = sorted(j.get("gameLog", []), key=lambda x: x.get("gameDate", ""), reverse=True)
    g = allg[:5]
    out = []
    for x in g:
        if p["pos"] == "G":
            out.append([x["gameDate"], x.get("opponentAbbrev", ""), x.get("homeRoadFlag", ""), decision(x), x.get("shotsAgainst", 0),
                        x.get("goalsAgainst", 0), round(x.get("savePctg") or 0, 3), x.get("shutouts", 0), x.get("toi", ""),
                        x.get("goals", 0), x.get("assists", 0)])
        else:
            out.append([x["gameDate"], x.get("opponentAbbrev", ""), x.get("homeRoadFlag", ""), x.get("goals", 0), x.get("assists", 0),
                        x.get("points", 0), x.get("plusMinus", 0), x.get("shots", 0), x.get("toi", ""), x.get("pim", 0), None, x.get("powerPlayPoints", 0), x.get("gameId")])
    return p["nhl"], out, "", mois(allg, p["pos"] == "G")


def secs(t):
    try:
        m, s = str(t).split(":")
        return int(m) * 60 + int(s)
    except Exception:
        return 0


def mois(allg, gardien):
    """Totaux par mois civil (date du match). Patineurs : [mois, MJ, B, A, PTS, +/-, tirs, PUN, pts AN, TOI total en s].
    Gardiens : [mois, MJ, V, D, DP, tirs contre, buts contre, BL, TOI total en s, dont V en prolongation / tirs de barrage, buts, passes].
    Patineurs : un 11e élément = nombre de matchs de 3 buts ou plus (tours du chapeau); un 12e (ajouté après coup) = TOI en avantage numérique total en s."""
    m = {}
    for x in allg:
        k = x.get("gameDate", "")[:7]
        if not k:
            continue
        if gardien:
            d = decision(x)
            v = m.setdefault(k, [k, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
            v[1] += 1; v[2] += d in ("W", "WO"); v[3] += d == "L"; v[4] += d == "O"; v[9] += d == "WO"; v[10] += x.get("goals", 0) or 0; v[11] += x.get("assists", 0) or 0
            v[5] += x.get("shotsAgainst", 0) or 0; v[6] += x.get("goalsAgainst", 0) or 0; v[7] += x.get("shutouts", 0) or 0; v[8] += secs(x.get("toi"))
        else:
            v = m.setdefault(k, [k, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
            v[10] += (x.get("goals", 0) or 0) >= 3
            v[1] += 1; v[2] += x.get("goals", 0) or 0; v[3] += x.get("assists", 0) or 0; v[4] += x.get("points", 0) or 0
            v[5] += x.get("plusMinus", 0) or 0; v[6] += x.get("shots", 0) or 0; v[7] += x.get("pim", 0) or 0
            v[8] += x.get("powerPlayPoints", 0) or 0; v[9] += secs(x.get("toi"))
    return [m[k] for k in sorted(m)]


def main(pj="players.json", gj="gamelog.json"):
    data = json.load(open(pj))
    try:
        old = json.load(open(gj))
    except Exception:
        old = {}
    prev = old.get("p", {})
    prevm = old.get("m", {})
    todo = [p for p in data["players"] if p.get("nhl") and (p.get("gp") or 0) > 0]
    try:
        a0 = (data.get("season") or "2026-27").split("-")
        got = maj_lnh.ot_wins(a0[0] + str(int(a0[0]) + 1))
        if got:
            OTG.clear(); OTG.update(got[1])
    except Exception as e:
        print("Matchs en prolongation : inaccessibles, victoires comptées comme victoires normales :", e)
    res, resm, fails = {}, {}, 0
    with ThreadPoolExecutor(max_workers=8) as ex:
        for nhl, rows, err, mo in ex.map(one, todo):
            if rows is None:
                fails += 1
                if str(nhl) in prev:
                    res[str(nhl)] = prev[str(nhl)]
                if str(nhl) in prevm:
                    resm[str(nhl)] = prevm[str(nhl)]
            else:
                res[str(nhl)] = rows
                resm[str(nhl)] = mo
    # temps de jeu en avantage numérique par match (rapport « timeonice » match par match) + totaux de la saison
    pp_game, season, pp_mois = {}, {}, {}
    try:
        ds = sorted({r[0] for rows in res.values() for r in rows})
        # une requête par période de 3 jours (quelques centaines de lignes par jour de matchs)
        mk = sorted(r[0] for mo in resm.values() for r in (mo or []))
        d0 = datetime.date.fromisoformat(mk[0] + "-01") if mk else (datetime.date.fromisoformat(ds[0]) if ds else None)
        ds = ds + [datetime.date.today().isoformat()] if ds else ds
        fen = []
        while d0 and d0.isoformat() <= ds[-1]:
            d1 = d0 + datetime.timedelta(days=2)
            fen.append((d0.isoformat(), d1.isoformat()))
            d0 = d1 + datetime.timedelta(days=1)
        def une(f):
            return pages("timeonice", "isGame=true&", f'gameDate<="{f[1]} 23:59:59" and gameDate>="{f[0]}" and gameTypeId=2')
        with ThreadPoolExecutor(max_workers=4) as ex2:
            for lot in ex2.map(une, fen):
                for x in lot:
                    pp_game[(x["playerId"], x["gameId"])] = x.get("ppTimeOnIce") or 0
                    k = (x["playerId"], str(x.get("gameDate", ""))[:7])
                    pp_mois[k] = pp_mois.get(k, 0) + (x.get("ppTimeOnIce") or 0)
        a = (data.get("season") or "2026-27").split("-")
        sid = a[0] + str(int(a[0]) + 1)
        base = f"gameTypeId=2 and seasonId<={sid} and seasonId>={sid}"
        for x in pages("summary", "", base):
            season.setdefault(str(x["playerId"]), {}).update(sog=x.get("shots", 0), ppg=x.get("ppGoals", 0), ppp=x.get("ppPoints", 0), gp=x.get("gamesPlayed", 0))
        for x in pages("timeonice", "", base):
            season.setdefault(str(x["playerId"]), {})["ppt"] = round(x.get("ppTimeOnIcePerGame") or 0)
        for x in pages("summary", "", base, "goalie"):
            season.setdefault(str(x["playerId"]), {}).update(w=x.get("wins", 0), so=x.get("shutouts", 0), gp=x.get("gamesPlayed", 0))
    except Exception as e:
        print("Temps en avantage numérique / totaux de saison : inaccessibles, valeurs précédentes conservées :", e)
        season = old.get("s", {})
    # statistiques par période (7 / 14 / 30 derniers jours) : [matchs, buts, passes] par joueur, depuis les matchs de la LNH
    wins = old.get("w", {})
    try:
        import update_all
        today = update_all.today_toronto()
        d0 = today - datetime.timedelta(days=30)
        fen = []
        while d0 <= today:
            d1 = min(d0 + datetime.timedelta(days=2), today)
            fen.append((d0.isoformat(), d1.isoformat()))
            d0 = d1 + datetime.timedelta(days=1)
        rows_w = []
        def une_w(f):
            q = f'gameDate<="{f[1]} 23:59:59" and gameDate>="{f[0]}" and gameTypeId=2'
            return pages("summary", "isGame=true&", q) + pages("summary", "isGame=true&", q, "goalie")
        with ThreadPoolExecutor(max_workers=4) as ex3:
            for lot in ex3.map(une_w, fen):
                rows_w += lot
        nw = {"7": {}, "14": {}, "30": {}}
        for x in rows_w:
            dd = str(x.get("gameDate", ""))[:10]
            if not dd:
                continue
            age = (today - datetime.date.fromisoformat(dd)).days
            for n in (7, 14, 30):
                if age <= n:
                    a = nw[str(n)].setdefault(str(x["playerId"]), [0, 0, 0])
                    a[0] += x.get("gamesPlayed", 1) or 0
                    a[1] += x.get("goals", 0) or 0
                    a[2] += x.get("assists", 0) or 0
        wins = nw
    except Exception as e:
        print("Statistiques par période : inaccessibles, valeurs précédentes conservées :", e)
    for nhl, rows in res.items():
        for r in rows:
            if len(r) == 13 and r[10] is None:
                r[10] = pp_game.get((int(nhl), r[12]))
    if pp_mois:
        for nhl, mo in resm.items():
            for r in mo or []:
                if len(r) == 11:
                    r.append(pp_mois.get((int(nhl), r[0]), 0))
    if len(res) < 0.8 * len(todo):
        sys.exit(f"ERREUR : seulement {len(res)}/{len(todo)} joueurs lus ({fails} échecs), rien n'est écrit")
    new = {"season": data.get("season", ""), "p": res, "s": season, "m": resm, "w": wins}
    if {k: v for k, v in old.items() if k != "updated"} == new:
        print("Aucun changement"); return
    new["updated"] = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    json.dump(new, open(gj, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"gamelog.json écrit : {len(res)} joueurs, {fails} échecs")


if __name__ == "__main__":
    main(*sys.argv[1:3])
