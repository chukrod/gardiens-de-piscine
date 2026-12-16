#!/usr/bin/env python3
"""Mise à jour complète de players.json : points LNH + blessures ESPN + historique.
Usage : python3 update_all.py [players.json] [--skip-nhl] [--injuries-file fichier.json]
Ne modifie JAMAIS les salaires (s). Chaque étape échoue sans rien casser."""
import json
import os, sys, re, subprocess, datetime, urllib.request
from zoneinfo import ZoneInfo
import maj_lnh

PATH = next((a for a in sys.argv[1:] if not a.startswith("--") and a.endswith(".json") and "injur" not in a), "players.json")
ESPN = "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/injuries"
TEAMFIX = {"TB": "TBL", "NJ": "NJD", "SJ": "SJS", "LA": "LAK", "VEG": "VGK", "UTAH": "UTA", "WAS": "WSH", "MON": "MTL"}
MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
MON = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
TYPES_FR = {"knee": "Genou", "ankle": "Cheville", "foot": "Pied", "hand": "Main", "wrist": "Poignet", "shoulder": "Épaule",
            "hip": "Hanche", "groin": "Aine", "back": "Dos", "neck": "Cou", "head": "Tête", "concussion": "Commotion",
            "illness": "Maladie", "upper body": "Haut du corps", "lower body": "Bas du corps", "undisclosed": "Non divulguée",
            "leg": "Jambe", "arm": "Bras", "elbow": "Coude", "hamstring": "Ischio", "thumb": "Pouce", "finger": "Doigt",
            "rest": "Repos", "personal": "Personnel", "jaw": "Mâchoire", "eye": "Oeil", "face": "Visage"}


def today_toronto():
    return datetime.datetime.now(ZoneInfo("America/Toronto")).date()


def parse_date(txt, today):
    if not txt:
        return None
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", txt)
    if m:
        return datetime.date(int(m[1]), int(m[2]), int(m[3]))
    m = re.search(r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})", txt)
    if m and m[1].lower() in MON:
        d = datetime.date(today.year, MON[m[1].lower()], int(m[2]))
        if (today - d).days > 180:
            d = d.replace(year=today.year + 1)
        return d
    return None


def load_injuries(file=None):
    if file:
        return json.load(open(file))
    out = subprocess.run(["curl", "-sfL", "-m", "30", "-H", "Accept: application/json", "-A", "Mozilla/5.0", ESPN],
                         capture_output=True, check=True).stdout
    return json.loads(out)


def build_injuries(raw, today):
    """-> liste de (nom_normalisé, équipe, st, si)"""
    res = []
    for team in raw.get("injuries", []):
        for it in team.get("injuries", []):
            ath = it.get("athlete", {})
            name = ath.get("displayName") or ath.get("fullName")
            if not name:
                continue
            ab = (ath.get("team", {}) or {}).get("abbreviation") or (team.get("abbreviation") or "")
            ab = TEAMFIX.get(ab.upper(), ab.upper())
            status = (it.get("status") or "").lower()
            det = it.get("details") or {}
            tobj = it.get("type")
            typ = det.get("type") or (tobj.get("description") if isinstance(tobj, dict) else (tobj or "")) or ""
            comment = (it.get("shortComment") or it.get("longComment") or "").lower()
            ret = parse_date(det.get("returnDate") or "", today)
            if "day" in status:
                st = "DTD"
            elif "injured reserve" in status or status == "ir" or "long" in status:
                st = "IR"
            elif "out" in status:
                st = "OUT"
            else:
                st = "DTD" if status else None
            if st is None:
                continue
            season = "season" in status or "season" in comment or "out for the season" in comment
            if st in ("IR", "OUT") and (season or (ret and (ret - today).days > 30)):
                st = "LT"
            label = TYPES_FR.get(typ.lower().strip(), typ.strip().capitalize())
            if season:
                si = (label + " · saison")[:48]
            elif ret:
                si = f"{label} · Retour {ret.day} {MOIS[ret.month - 1]}"[:48] if label else f"Retour {ret.day} {MOIS[ret.month - 1]}"
            else:
                si = label[:48]
            res.append((maj_lnh.norm(name), ab, st, si.strip(" ·")))
    return res


def apply_injuries(players, inj):
    byname = {}
    for n, t, st, si in inj:
        byname.setdefault(n, []).append((t, st, si))
    listed, n_set = set(), 0
    for i, p in enumerate(players):
        if p.get("st") == "MIN":
            continue
        c = byname.get(maj_lnh.norm(p["n"]), [])
        if len(c) > 1:
            c = [x for x in c if x[0] == p.get("t")] or c
        if len(c) == 1 and (c[0][0] == p.get("t") or True):
            listed.add(i)
            if (p.get("st"), p.get("si")) != (c[0][1], c[0][2]):
                n_set += 1
            p["st"], p["si"] = c[0][1], c[0][2]
    removed = 0
    for i, p in enumerate(players):
        if i not in listed and p.get("st") and p["st"] != "MIN":
            p.pop("st", None); p.pop("si", None); removed += 1
    return n_set, removed


def update_hist(data, today):
    players, hist = data["players"], data.setdefault("hist", {})
    key = today.isoformat()
    if key not in hist:
        hist[key] = [round(p.get("pts") or 0, 1) for p in players]
    cutoff = (today - datetime.timedelta(days=40)).isoformat()
    cover = (today - datetime.timedelta(days=30)).isoformat()
    keys = sorted(hist)
    keep = [k for k in keys if k >= cutoff]
    if keys and keys[0] < cutoff and not any(k <= cover for k in keep):
        keep.append(keys[0])
    for k in keys:
        if k not in keep:
            del hist[k]


# ---------- verrouillage des alignements : heure du premier match de chaque semaine ----------
SCHED = "https://api-web.nhle.com/v1/schedule/"


FS_CFG = "https://firestore.googleapis.com/v1/projects/pool-gardien-de-piscine/databases/(default)/documents/config/main"


def fetch_cfg(fetch=None):
    """Dates de saison saisies par le commissaire (config/main, lecture publique). {} si inaccessible."""
    try:
        j = (fetch or maj_lnh.get)(FS_CFG)
        f = j.get("fields", {})
        out = {k: f[k]["stringValue"] for k in ("seasonStart", "seasonEnd") if k in f and "stringValue" in f[k]}
        for k in ("scGoal", "scAssist", "scGGoal", "scGAssist", "scWin", "otWin", "scSO", "scHat"):  # pointage saisi par le commissaire
            v = f.get(k, {})
            if "doubleValue" in v or "integerValue" in v:
                out[k] = float(v.get("doubleValue", v.get("integerValue")))
        return out
    except Exception as e:
        print("Config du site inaccessible, semaines déduites de la date :", e)
        return {}


def week_starts(today=None, cfg=None):
    """Débuts de semaine du site (même règle que WEEKS dans index.html : date de début, puis chaque lundi jusqu'à la fin).
    Sans dates du commissaire : tous les lundis de -6 à +4 semaines autour d'aujourd'hui."""
    cfg = cfg or {}
    one = datetime.timedelta(days=1)
    try:
        start = datetime.date.fromisoformat(cfg["seasonStart"]); end = datetime.date.fromisoformat(cfg["seasonEnd"])
        out = [start.isoformat()]
        d = start + one
        while d.weekday() != 0:
            d += one
        while d <= end:
            out.append(d.isoformat()); d += datetime.timedelta(days=7)
        return out
    except (KeyError, ValueError):
        pass
    t = today or today_toronto()
    d = t - datetime.timedelta(days=42)
    while d.weekday() != 0:
        d += one
    out = []
    while d <= t + datetime.timedelta(days=28):
        out.append(d.isoformat()); d += datetime.timedelta(days=7)
    return out


def first_game(week, fetch=None):
    """Heure UTC (ISO) du verrou des alignements de la semaine commençant à `week` (lundi) :
    premier match LNH du lundi ; s'il n'y a aucun match le lundi, 19 h (heure de l'Est) ce lundi-là."""
    fetch = fetch or maj_lnh.get
    j = fetch(SCHED + week)
    best = None
    for day in j.get("gameWeek", []):
        if day.get("date", "") != week:
            continue
        for g in day.get("games", []):
            if g.get("gameType") not in (2, 3) or not g.get("startTimeUTC"):
                continue
            if best is None or g["startTimeUTC"] < best:
                best = g["startTimeUTC"]
    if best is None:
        d0 = datetime.date.fromisoformat(week)
        loc = datetime.datetime(d0.year, d0.month, d0.day, 19, 0, tzinfo=ZoneInfo("America/Toronto"))
        best = loc.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return best


def update_locks(data, today, fetch=None, cfg=None):
    ws = week_starts(today, cfg)
    cur = ([w for w in ws if w <= today.isoformat()] or [ws[0]])[-1]
    locks = data.setdefault("locks", {})
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for w in ws[ws.index(cur): ws.index(cur) + 3]:
        if w in locks and locks[w] < now_iso:
            continue  # le verrou est passé : on ne le déplace jamais
        try:
            t = first_game(w, fetch)
            if t:
                locks[w] = t
        except Exception as e:
            print("Verrou", w, ": calendrier LNH inaccessible, valeur précédente conservée :", e)
    for w in [k for k in locks if k < (today - datetime.timedelta(days=35)).isoformat()]:
        del locks[w]
    print("Verrous :", {k: locks[k] for k in sorted(locks)[-3:]})


def monday_of(d):
    return d - datetime.timedelta(days=d.weekday())


def update_sched(data, today, fetch=None, nweeks=4):
    """Matchs par équipe pour la semaine courante et les 3 suivantes (lundi -> dimanche) : {lundi: {ÉQUIPE: [[date, adversaire], ...]}}."""
    fetch = fetch or maj_lnh.get
    sched = data.get("sched") or {}
    m0 = monday_of(today)
    for k in range(nweeks):
        mon = (m0 + datetime.timedelta(days=7 * k)).isoformat()
        try:
            j = fetch(SCHED + mon)
        except Exception as e:
            print("Calendrier", mon, ": inaccessible, valeur précédente conservée :", e)
            continue
        wk, end = {}, (m0 + datetime.timedelta(days=7 * k + 6)).isoformat()
        for day in j.get("gameWeek", []):
            for g in day.get("games", []):
                if g.get("gameType") not in (2, 3) or not (mon <= day.get("date", "") <= end):
                    continue
                a, h = g["awayTeam"]["abbrev"], g["homeTeam"]["abbrev"]
                wk.setdefault(a, []).append([day["date"], h])
                wk.setdefault(h, []).append([day["date"], a])
        sched[mon] = wk
    for k in [k for k in sched if k < m0.isoformat()]:
        del sched[k]
    data["sched"] = sched
    print("Calendrier publié :", {k: sum(len(v) for v in w.values()) // 2 for k, w in sorted(sched.items())})


TEAMS_FALLBACK = "ANA BOS BUF CAR CBJ CGY CHI COL DAL DET EDM FLA LAK MIN MTL NJD NSH NYI NYR OTT PHI PIT SEA SJS STL TBL TOR UTA VAN VGK WPG WSH".split()


ESPN_CODE = {"LA": "LAK", "NJ": "NJD", "SJ": "SJS", "TB": "TBL", "UTAH": "UTA"}


def norm_nom(n):
    import unicodedata
    n = unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", n)


def espn_teams(fetch):
    """{nom normalisé: code d'équipe} d'après les alignements ESPN ; vide si la lecture est incomplète ou douteuse."""
    try:
        teams = fetch("https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/teams?limit=40")["sports"][0]["leagues"][0]["teams"]
        out, dup, ok = {}, set(), 0
        for t in teams:
            ab = t["team"]["abbreviation"]
            r = fetch(f"https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/teams/{t['team']['id']}/roster")
            n = 0
            for g in r.get("athletes", []):
                for a in g.get("items", []):
                    k = norm_nom(a["fullName"]); n += 1
                    if k in out and out[k] != ESPN_CODE.get(ab, ab):
                        dup.add(k)
                    out[k] = ESPN_CODE.get(ab, ab)
            ok += n > 15
        if ok < len(teams) - 1 or len(out) < 600:
            print(f"ESPN : alignements incomplets ({ok}/{len(teams)}, {len(out)} joueurs) : ignorés")
            return {}
        for k in dup:
            out.pop(k, None)  # deux joueurs du même nom : on ne s'y fie pas
        return out
    except Exception as e:
        print("ESPN inaccessible pour les équipes :", e)
        return {}


def update_teams(data, fetch=None):
    """Équipe actuelle de chaque joueur selon l'alignement officiel de chaque équipe (change dès la transaction)."""
    fetch = fetch or maj_lnh.get
    try:
        codes = [t["teamAbbrev"]["default"] for t in fetch("https://api-web.nhle.com/v1/standings/now")["standings"]]
    except Exception:
        codes = []
    if len(codes) < 30:
        codes = TEAMS_FALLBACK
    owner, ok = {}, 0
    for c in codes:
        try:
            r = fetch(f"https://api-web.nhle.com/v1/roster/{c}/current")
        except Exception as e:
            print("Alignement", c, ": inaccessible :", e)
            continue
        n = 0
        for grp in ("forwards", "defensemen", "goalies"):
            for x in r.get(grp, []):
                owner[x["id"]] = c; n += 1
        ok += n > 15
    if ok < len(codes) - 1 or len(owner) < 600:
        print(f"Alignements : {ok}/{len(codes)} équipes lues, {len(owner)} joueurs : équipes laissées telles quelles")
        return
    esp = espn_teams(fetch)
    moved = []
    for p in data["players"]:
        c = owner.get(p.get("nhl"))
        e = esp.get(norm_nom(p["n"])) if esp else None
        if c:
            # 1) l'alignement officiel a changé depuis la dernière fois : il fait foi
            if "tn" in p and p["tn"] != c:
                if p.get("t") != c:
                    moved.append((p["n"], p.get("t"), c)); p["t"] = c
            # 2) sinon, ESPN a enregistré une transaction avant l'API de la LNH (plusieurs heures de retard) : on la suit
            elif "te" in p and e and p["te"] != e and p.get("t") != e:
                moved.append((p["n"], p.get("t"), e + " (ESPN)")); p["t"] = e
            elif "tn" not in p and p.get("t") != c:
                moved.append((p["n"], p.get("t"), c)); p["t"] = c
            p["tn"] = c
        if e:
            p["te"] = e
    print("Changements d'équipe :", moved[:10], "(" + str(len(moved)) + ")")


def apply_manual_teams(data, fetch=None):
    """Transactions LNH pas encore reflétées par l'API des alignements : equipes.json (à côté de players.json),
    format {"id NHL": "ÉQUIPE"}. Chaque ligne s'efface toute seule quand l'API officielle confirme la nouvelle équipe."""
    f = os.path.join(os.path.dirname(os.path.abspath(PATH)), "equipes.json")
    if not os.path.exists(f):
        return
    fetch = fetch or maj_lnh.get
    try:
        manual = json.load(open(f, encoding="utf-8"))
    except Exception as e:
        print("equipes.json illisible :", e)
        return
    left, done = {}, []
    by = {p.get("nhl"): p for p in data["players"]}
    for nid, team in manual.items():
        p = by.get(int(nid))
        if not p:
            continue
        try:
            api = fetch(f"https://api-web.nhle.com/v1/player/{nid}/landing").get("currentTeamAbbrev")
        except Exception:
            api = None
        if api == team:
            done.append(p["n"])  # l'API a rattrapé : la correction n'est plus nécessaire
            p["t"] = team
        else:
            left[nid] = team
            if p.get("t") != team:
                print("Équipe corrigée à la main :", p["n"], p.get("t"), "->", team)
                p["t"] = team
    if done:
        print("Corrections d'équipe confirmées par la LNH, retirées :", done)
    if left != manual:
        json.dump(left, open(f, "w", encoding="utf-8"), ensure_ascii=False)


def update_games(data, today, fetch=None):
    """Matchs LNH (id, équipes, date) pour les liens vers nhl.com de l'onglet « En direct »."""
    fetch = fetch or maj_lnh.get
    start = (today - datetime.timedelta(days=1)).isoformat()
    try:
        j = fetch(SCHED + start)
    except Exception as e:
        print("Matchs : calendrier LNH inaccessible, valeur précédente conservée :", e)
        return
    out = []
    for day in j.get("gameWeek", []):
        for g in day.get("games", []):
            if g.get("gameType") not in (2, 3) or not g.get("id"):
                continue
            out.append({"id": g["id"], "d": day.get("date", ""), "a": g["awayTeam"]["abbrev"], "h": g["homeTeam"]["abbrev"]})
    if out:
        data["games"] = out
    print("Matchs publiés :", len(out))


def main():
    today = today_toronto()
    orig = open(PATH, encoding="utf-8").read()
    if "--skip-nhl" not in sys.argv:
        cfg0 = fetch_cfg()
        maj_lnh.main(PATH, scoring={k: cfg0.get(v) for k, v in maj_lnh.SCORING_CFG.items()})  # quitte avec ERREUR si les données sont incomplètes -> rien n'est écrit
    data = json.load(open(PATH))
    inj_file = sys.argv[sys.argv.index("--injuries-file") + 1] if "--injuries-file" in sys.argv else None
    try:
        inj = build_injuries(load_injuries(inj_file), today)
        if len(inj) < 15:
            print(f"Blessures : seulement {len(inj)} entrées, statuts laissés tels quels")
        else:
            a, b = apply_injuries(data["players"], inj)
            print(f"Blessures : {len(inj)} listées, {a} modifiées, {b} retirées")
    except Exception as e:
        print("Blessures : ESPN inaccessible, statuts laissés tels quels :", e)
    update_hist(data, today)
    update_locks(data, today, cfg=fetch_cfg())
    update_games(data, today)
    update_teams(data)
    apply_manual_teams(data)
    update_sched(data, today)
    # n'écrit que si quelque chose a vraiment changé (évite ~100 commits inutiles par jour)
    prev = json.loads(orig)
    prev_cmp = {k: v for k, v in prev.items() if k != "updated"}
    new_cmp = {k: v for k, v in data.items() if k != "updated"}
    if prev_cmp == new_cmp and "--force" not in sys.argv:
        print("Aucun changement (points, blessures, historique) : fichier laissé tel quel")
        return
    data["updated"] = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
    json.dump(data, open(PATH, "w"), ensure_ascii=False, separators=(",", ":"))
    print("players.json écrit :", data["updated"], "| hist :", sorted(data["hist"])[-3:])


if __name__ == "__main__":
    main()
