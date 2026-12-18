#!/usr/bin/env python3
"""Met à jour players.json du pool avec les points de l'API officielle de la LNH.
Usage : python3 maj_lnh.py players.json  (écrit players.json en place, affiche un résumé)
Les salaires (s), statuts (st/si), l'ordre des joueurs et hist ne sont PAS modifiés ici.
"""
import json, sys, unicodedata, re, subprocess

import datetime
from zoneinfo import ZoneInfo

BASE = "https://api.nhle.com/stats/rest/en/"


def cay(sid):
    """Filtre saison de l'API de statistiques (format imposé depuis le 17 déc. 2026 : saison en intervalle, ordre canonique)."""
    return f"cayenneExp=gameTypeId=2%20and%20seasonId%3C={sid}%20and%20seasonId%3E={sid}"
NEW_SEASON_FROM = (9, 15)  # à partir du 15 septembre on tente la nouvelle saison (repli sur l'ancienne si ses données sont incomplètes)


def season_candidates(today=None):
    """Identifiants de saison LNH à essayer, du plus récent au plus ancien (ex. ['20272028', '20262027'])."""
    today = today or datetime.datetime.now(ZoneInfo("America/Toronto")).date()
    y = today.year if (today.month, today.day) >= NEW_SEASON_FROM else today.year - 1
    return [f"{y}{y + 1}", f"{y - 1}{y}"] if (today.month, today.day) >= NEW_SEASON_FROM else [f"{y}{y + 1}"]


def season_label(sid):
    return f"{sid[:4]}-{sid[6:]}"


def get(url):
    # curl (l'API LNH refuse l'agent par défaut de urllib)
    out = subprocess.run(["curl", "-sfL", "-m", "30", "-H", "Accept: application/json", url],
                         capture_output=True, check=True).stdout
    return json.loads(out)


def fetch_all(kind, season):
    exp = cay(season)
    rows, start = [], 0
    while True:
        d = get(f"{BASE}{kind}/summary?isAggregate=false&isGame=false&limit=100&start={start}&sort=%5B%7B%22property%22:%22playerId%22,%22direction%22:%22ASC%22%7D%5D&{exp}")
        rows += d["data"]
        start += 100
        if start >= d["total"]:
            return rows, d["total"]


def _pages(url, total_key="total"):
    rows, start = [], 0
    while True:
        d = get(f"{url}&limit=100&start={start}")
        rows += d["data"]
        start += 100
        if start >= d[total_key]:
            return rows, d[total_key]


def ot_wins(sid):
    """{playerId du gardien : victoires en prolongation ou en tirs de barrage} pour la saison, ou None si l'API est
    inaccessible ou incomplète (le pointage garde alors les valeurs précédentes)."""
    exp = cay(sid)
    def srt(k):
        return "&sort=%5B%7B%22property%22:%22gameId%22,%22direction%22:%22ASC%22%7D,%7B%22property%22:%22" + k + "%22,%22direction%22:%22ASC%22%7D%5D"
    try:
        tm, tt = _pages(f"{BASE}team/summary?isAggregate=false&isGame=true{srt('teamId')}&{exp}&factCayenneExp=wins=1%20and%20winsInRegulation=0")
        gk, gt = _pages(f"{BASE}goalie/summary?isAggregate=false&isGame=true{srt('playerId')}&{exp}&factCayenneExp=wins=1")
    except Exception as e:
        print("Victoires en prolongation : API inaccessible :", e)
        return None
    if len(tm) != tt or len(gk) != gt:
        return None
    games = {r["gameId"] for r in tm}
    out = {}
    for r in gk:
        if r["gameId"] in games:
            out[r["playerId"]] = out.get(r["playerId"], 0) + 1
    return out, games


SCORING_DEFAUT = {"goal": 1.0, "assist": 1.0, "gGoal": 1.0, "gAssist": 1.0, "win": 1.5, "otWin": 1.0, "so": 3.0, "hat": 0.0}
SCORING_CFG = {"goal": "scGoal", "assist": "scAssist", "gGoal": "scGGoal", "gAssist": "scGAssist", "win": "scWin", "otWin": "otWin", "so": "scSO", "hat": "scHat"}


def hat_tricks(sid):
    """{playerId du patineur : nombre de matchs de 3 buts ou plus}, ou None si l'API est inaccessible."""
    srt = "&sort=%5B%7B%22property%22:%22gameId%22,%22direction%22:%22ASC%22%7D,%7B%22property%22:%22playerId%22,%22direction%22:%22ASC%22%7D%5D"
    try:
        rows, total = _pages(f"{BASE}skater/summary?isAggregate=false&isGame=true{srt}&{cay(sid)}&factCayenneExp=goals%3E=3")
    except Exception as e:
        print("Tours du chapeau : API inaccessible :", e)
        return None
    if len(rows) != total:
        return None
    out = {}
    for r in rows:
        out[r["playerId"]] = out.get(r["playerId"], 0) + 1
    return out


def norm(s):
    s = s.translate(str.maketrans({"ø": "o", "Ø": "O", "æ": "ae", "ß": "ss", "đ": "d"}))
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


# noms écrits différemment par Fantrax et la LNH (Fantrax -> LNH)
ALIAS = {"emilmartinsenlilleberg": "emillilleberg", "antonsilayev": "antonsilaev"}


def fwd(pos):
    return "D" if pos == "D" else ("G" if pos == "G" else "F")


def load_season(sid):
    """(patineurs, gardiens) de la saison, ou None si les données sont absentes ou incomplètes."""
    try:
        sk, sk_total = fetch_all("skater", sid)
        gk, gk_total = fetch_all("goalie", sid)
    except Exception as e:
        print("Saison", sid, ": API inaccessible ou vide :", e)
        return None
    for rows in (sk, gk):
        if len({r["playerId"] for r in rows}) != len(rows):
            sys.exit("ERREUR : doublons dans la pagination de l'API")
    if len(sk) < 600 or len(gk) < 40 or len(sk) != sk_total or len(gk) != gk_total:
        print(f"Saison {sid} : données incomplètes ({len(sk)}/{sk_total} patineurs, {len(gk)}/{gk_total} gardiens)")
        return None
    return sk, gk


def dates_naissance(players, max_fiches=150):
    """Date de naissance (bd) des joueurs qui ont un identifiant LNH : alignements des équipes (1 appel par équipe), puis fiches
    individuelles pour le reste (max_fiches par exécution, le reste suit aux exécutions suivantes). Ne touche jamais une valeur déjà connue."""
    manque = [p for p in players if p.get("nhl") and not p.get("bd")]
    if not manque:
        return 0
    n = 0
    try:
        for t in sorted({p.get("t") for p in manque if p.get("t")}):
            try:
                r = get(f"https://api-web.nhle.com/v1/roster/{t}/current")
            except Exception:
                continue
            bd = {x["id"]: x.get("birthDate") for k in ("forwards", "defensemen", "goalies") for x in r.get(k, [])}
            for p in manque:
                if not p.get("bd") and bd.get(p["nhl"]):
                    p["bd"] = bd[p["nhl"]]; n += 1
        for p in [q for q in manque if not q.get("bd")][:max_fiches]:
            try:
                b = get(f"https://api-web.nhle.com/v1/player/{p['nhl']}/landing").get("birthDate")
            except Exception:
                continue
            if b:
                p["bd"] = b; n += 1
    except Exception as ex:
        print("Dates de naissance non mises à jour :", ex)
    return n


def ajoute_contrats(data, extra_path):
    """Ajoute au pool les joueurs sous contrat LNH relevés par CapWages (cw_extra.json) qui n'y sont pas encore, pour qu'ils soient
    disponibles au repêchage. Seulement pour la saison à venir (ou la nouvelle saison tant qu'aucun match n'est joué) ;
    en cours de saison, rien n'est ajouté (les joueurs entrent quand ils jouent). Retourne le nombre ajouté."""
    try:
        ex = json.load(open(extra_path))
    except (OSError, ValueError):
        return 0
    lbl = data.get("season") or ""
    players = data["players"]
    if not ex.get("saison") or ex["saison"] < lbl:
        return 0
    if ex["saison"] == lbl and sum(p.get("gp") or 0 for p in players) > 0:
        return 0
    def lk(n, g):  # même nom de famille + même initiale + même poste (Egor/Yegor, Matt/Matthew) : même joueur
        return (norm(n.split(" ", 1)[-1]), norm(n)[:1], g)
    have = {(norm(p["n"]), p["pos"] == "G") for p in players}
    have2 = {lk(p["n"], p["pos"] == "G") for p in players}
    ids = {p["id"] for p in players}
    n = 0
    for e in ex.get("p", []):
        k = (norm(e["n"]), e["pos"] == "G")
        if k in have or lk(e["n"], k[1]) in have2:
            continue
        pid = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", e["n"]).encode("ascii", "ignore").decode().lower()).strip("-") + ("-g" if e["pos"] == "G" else "")
        if pid in ids:
            pid += "-cw"
        if pid in ids:
            continue
        players.append(dict(id=pid, n=e["n"], t=e.get("t", ""), pos=e["pos"], s=e["s"], cw=1, pts=0, gp=0, g=0, a=0))
        have.add(k); have2.add(lk(e["n"], k[1])); ids.add(pid); n += 1
    return n


def main(path, today=None, scoring=None, ot_win=None):
    data = json.load(open(path))
    players = data["players"]
    got = None
    cands = season_candidates(today)
    for i, sid in enumerate(cands):
        if i and season_label(sid) != data.get("season"):
            break  # repli sur l'ancienne saison seulement si le site y est encore (jamais de retour en arrière)
        got = load_season(sid)
        if got:
            break
    if not got:
        sys.exit("ERREUR : aucune saison avec des données complètes (" + ", ".join(cands) + ")")
    sk, gk = got
    label = season_label(sid)
    if data.get("season") != label:
        # changement de saison : tout le monde repart à zéro (les joueurs sans match restent à 0)
        print(f"Nouvelle saison détectée : {data.get('season')} -> {label} ; compteurs remis à zéro")
        for p in players:
            p["pts"] = 0; p["gp"] = 0; p["g"] = 0; p["a"] = 0; p.pop("wo", None)
        data["hist"] = {}
        data.pop("otWin", None); data.pop("scoring", None)  # le pointage choisi par le commissaire est repris au début de chaque saison
        data["season"] = label

    n_cw = ajoute_contrats(data, path.rsplit("/", 1)[0] + "/cw_extra.json" if "/" in path else "cw_extra.json")
    if n_cw:
        print(f"{n_cw} joueurs sous contrat (CapWages) ajoutés au pool")

    # pointage du pool (pris dans la config du commissaire au début de chaque saison, puis figé pour ne pas fausser les points accumulés)
    if "scoring" not in data:
        sc = dict(SCORING_DEFAUT)
        if "otWin" in data:  # ancien format
            sc["otWin"] = float(data["otWin"])
        sc.update({k: float(v) for k, v in (scoring or {}).items() if k in SCORING_DEFAUT and v is not None})
        if ot_win is not None:
            sc["otWin"] = float(ot_win)
        data["scoring"] = sc
    data.pop("otWin", None)
    sc = {**SCORING_DEFAUT, **data["scoring"]}
    ow = sc["otWin"]
    got_hat = hat_tricks(sid) if sc["hat"] else {}
    if got_hat is None:
        sys.exit("ERREUR : tours du chapeau inaccessibles, rien n'est écrit (le bonus fausserait les points)")
    got_ot = ot_wins(sid)
    ot_by = got_ot[0] if got_ot else None
    if ot_by is None:
        print("ATTENTION : victoires en prolongation inconnues, valeurs précédentes conservées")
        prev_wo = {p["nhl"]: p.get("wo", 0) for p in players if p.get("nhl") and p["pos"] == "G"}

    api = {}  # nhl id -> fiche
    for r in sk:
        api[r["playerId"]] = dict(nhl=r["playerId"], n=r["skaterFullName"], pos="D" if r["positionCode"] == "D" else r["positionCode"],
                                  teams=(r["teamAbbrevs"] or "").split(","), gp=r["gamesPlayed"], g=r["goals"], a=r["assists"])
        api[r["playerId"]]["pts"] = round(r["goals"] * sc["goal"] + r["assists"] * sc["assist"] + got_hat.get(r["playerId"], 0) * sc["hat"], 2)
    for r in gk:
        e = dict(nhl=r["playerId"], n=r["goalieFullName"], pos="G", teams=(r["teamAbbrevs"] or "").split(","),
                 gp=r["gamesPlayed"], g=r["goals"], a=r["assists"])
        wo = min(r["wins"], (ot_by.get(r["playerId"], 0) if ot_by is not None else prev_wo.get(r["playerId"], 0)))
        e["wo"] = wo
        e["pts"] = round(r["goals"] * sc["gGoal"] + r["assists"] * sc["gAssist"] + sc["win"] * (r["wins"] - wo) + ow * wo + sc["so"] * r["shutouts"], 2)
        api[("G", r["playerId"])] = e

    by_name = {}
    for k, e in api.items():
        by_name.setdefault((norm(e["n"]), e["pos"] == "G"), []).append(e)

    used, matched, unmatched, changed = set(), 0, [], 0
    for p in players:
        isg = p["pos"] == "G"
        e = None
        if p.get("nhl"):
            e = api.get(("G", p["nhl"]) if isg else p["nhl"])
        if e is None:
            key = ALIAS.get(norm(p["n"]), norm(p["n"]))
            cands = [c for c in by_name.get((key, isg), []) if (c["nhl"], isg) not in used]
            if len(cands) > 1:  # homonymes : départager par position (D / F) puis par équipe
                c2 = [c for c in cands if fwd(c["pos"]) == fwd(p["pos"])] or cands
                c3 = [c for c in c2 if p.get("t") in c["teams"]] or c2
                cands = c3
            if len(cands) == 1:
                e = cands[0]
        if e is None:
            if not p.get("nhl"):
                unmatched.append(p["n"])
            continue
        used.add((e["nhl"], isg))
        matched += 1
        before = (p.get("pts"), p.get("gp"), p.get("g"), p.get("a"), p.get("wo"))
        p["nhl"] = e["nhl"]
        p["gp"], p["g"], p["a"], p["pts"] = e["gp"], e["g"], e["a"], e["pts"]
        if "wo" in e:
            p["wo"] = e["wo"]
        if len(e["teams"]) == 1 and e["teams"][0]:
            p["t"] = e["teams"][0]
        elif len(e["teams"]) > 1:  # échangé en cours de saison : équipe actuelle via la fiche du joueur
            try:
                cur = get(f"https://api-web.nhle.com/v1/player/{e['nhl']}/landing").get("currentTeamAbbrev")
                if cur:
                    p["t"] = cur
            except Exception:
                pass
        if before != (p["pts"], p["gp"], p["g"], p["a"], p.get("wo")):
            changed += 1

    # 2e passe : variantes de prénom (Will/William, Josh/Joshua…) -> même nom de famille + même équipe
    def last(n):
        return norm(n.split(" ", 1)[1] if " " in n else n)
    still = []
    for p in players:
        if p.get("nhl"):
            continue
        isg = p["pos"] == "G"
        cands = [e for e in api.values() if (e["pos"] == "G") == isg and (e["nhl"], isg) not in used
                 and last(e["n"]) == last(p["n"]) and p.get("t") in e["teams"]
                 and norm(e["n"])[:1] == norm(p["n"])[:1]]
        if len(cands) > 1:
            cands = [c for c in cands if fwd(c["pos"]) == fwd(p["pos"])]
        if len(cands) != 1:
            still.append(p["n"])
            continue
        e = cands[0]
        used.add((e["nhl"], isg))
        matched += 1
        if (p.get("pts"), p.get("gp")) != (e["pts"], e["gp"]):
            changed += 1
        p.update(nhl=e["nhl"], gp=e["gp"], g=e["g"], a=e["a"], pts=e["pts"])
        if "wo" in e:
            p["wo"] = e["wo"]
    unmatched = still

    # joueurs LNH absents du fichier : ajoutés À LA FIN (salaire estimé), sans toucher l'ordre existant
    added = []
    for k, e in api.items():
        isg = e["pos"] == "G"
        if (e["nhl"], isg) in used:
            continue
        pid = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", e["n"]).encode("ascii", "ignore").decode().lower()).strip("-") + ("-g" if isg else "")
        if any(x["id"] == pid for x in players):
            pid += "-" + str(e["nhl"])
        t = e["teams"][-1] if e["teams"] and e["teams"][-1] else ""
        players.append(dict(id=pid, n=e["n"], t=t, pos=e["pos"], s=0.85, est=1, pts=e["pts"], gp=e["gp"], g=e["g"], a=e["a"], nhl=e["nhl"]))
        added.append(e["n"])

    nbd = dates_naissance(players)
    if nbd:
        print(f"{nbd} dates de naissance ajoutées")

    # recrues (isRookie de l'API) : champ rk=1, sans effet si l'API échoue
    try:
        rk = set()
        for kind in ("skater", "goalie"):
            rows, start = [], 0
            while True:
                d = get(f"{BASE}{kind}/summary?isAggregate=false&isGame=false&limit=100&start={start}&sort=%5B%7B%22property%22:%22playerId%22,%22direction%22:%22ASC%22%7D%5D&{cay(sid)}%20and%20isRookie=1")
                rows += d["data"]; start += 100
                if start >= d["total"]:
                    break
            rk |= {(kind == "goalie", r["playerId"]) for r in rows}
        for p in players:
            if (p["pos"] == "G", p.get("nhl")) in rk:
                p["rk"] = 1
            else:
                p.pop("rk", None)
        print(f"Recrues : {len(rk)} dans l'API")
    except Exception as ex:
        print("Recrues non mises à jour :", ex)

    json.dump(data, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"OK : {len(sk)} patineurs + {len(gk)} gardiens LNH ; {matched} joueurs du pool appariés, {changed} modifiés, "
          f"{len(added)} ajoutés {added[:10]}, {len(unmatched)} sans match dans l'API (0 match cette saison ?) {unmatched[:15]}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "players.json")
