#!/usr/bin/env python3
"""Relève les salaires (cap hit) de la prochaine saison sur CapWages.
Usage : python3 capwages.py players.json salaires_capwages.csv [saison]
 - saison : ex. 2027-28 (par défaut : la saison qui commence cet automne, calculée d'après la date)
 - écrit le CSV au format du gabarit de Bettman + salaires_capwages.json (résumé)
 - un joueur du pool sans contrat pour cette saison = 0 (agent libre, FA)
Ne modifie jamais players.json.
"""
import json, re, sys, time, unicodedata, urllib.request, datetime
from zoneinfo import ZoneInfo

TEAMS = {
 "anaheim_ducks": "ANA", "boston_bruins": "BOS", "buffalo_sabres": "BUF", "calgary_flames": "CGY", "carolina_hurricanes": "CAR",
 "chicago_blackhawks": "CHI", "colorado_avalanche": "COL", "columbus_blue_jackets": "CBJ", "dallas_stars": "DAL", "detroit_red_wings": "DET",
 "edmonton_oilers": "EDM", "florida_panthers": "FLA", "los_angeles_kings": "LAK", "minnesota_wild": "MIN", "montreal_canadiens": "MTL",
 "nashville_predators": "NSH", "new_jersey_devils": "NJD", "new_york_islanders": "NYI", "new_york_rangers": "NYR", "ottawa_senators": "OTT",
 "philadelphia_flyers": "PHI", "pittsburgh_penguins": "PIT", "san_jose_sharks": "SJS", "seattle_kraken": "SEA", "st_louis_blues": "STL",
 "tampa_bay_lightning": "TBL", "toronto_maple_leafs": "TOR", "utah_mammoth": "UTA", "vancouver_canucks": "VAN", "vegas_golden_knights": "VGK",
 "washington_capitals": "WSH", "winnipeg_jets": "WPG",
}
UA = {"User-Agent": "Mozilla/5.0 (pool-hockey salary updater; contact: repo owner)"}


def target_season(today=None):
    d = today or datetime.datetime.now(ZoneInfo("America/Toronto")).date()
    y = d.year if d.month >= 7 else d.year - 1
    return f"{y}-{str(y + 1)[2:]}"


def norm(s):
    s = s.translate(str.maketrans({"ø": "o", "Ø": "O", "æ": "ae", "ß": "ss", "đ": "d"}))
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", s)


def money(txt):
    m = re.sub(r"[^0-9.]", "", str(txt or ""))
    return float(m) / 1e6 if m else None


def fetch(slug):
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(f"https://capwages.com/teams/{slug}", headers=UA)
            html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
            m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
            return json.loads(m.group(1))["props"]["pageProps"]["data"]
        except Exception as e:
            last = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"{slug} : {last}")


def players_of(data):
    for grp in ("roster", "non-roster"):
        for lst in (data.get(grp) or {}).values():
            if isinstance(lst, list):
                for p in lst:
                    if isinstance(p, dict) and p.get("name"):
                        yield p


def cap_hit(p, season):
    best = None
    for c in p.get("contracts") or []:
        for d in c.get("details") or []:
            if d.get("season") == season:
                v = money(d.get("capHit") or d.get("aav"))
                if v is not None and (best is None or v > best):
                    best = v
    return best


def expiry(p):
    """(dernière saison du contrat, statut à l'échéance) sur l'ensemble des contrats du joueur."""
    best = None
    for c in p.get("contracts") or []:
        for d in c.get("details") or []:
            se = d.get("season")
            if se and (best is None or se > best[0]):
                best = (se, c.get("expiryStatus") or "")
    return best


def pos_pool(pos):
    """Position CapWages (« LW, RW », « RD », « C ») -> position du pool (C, LW, RW, D, G)."""
    f = (pos or "").split(",")[0].strip().upper()
    return "D" if f in ("LD", "RD", "D") else (f if f in ("C", "LW", "RW", "G") else "C")


def lookup(table, p):
    """Cherche un joueur du pool dans {nom normalisé: [(équipe, nom, ...)]} : nom exact, sinon variante de prénom."""
    c = table.get(norm(p["n"]), [])
    if len(c) > 1:
        c = [x for x in c if x[0] == p.get("t")] or c
    if not c:
        ln = norm(p["n"].split(" ", 1)[-1]); ini = norm(p["n"])[:1]
        c = [x for v in table.values() for x in v if x[0] == p.get("t") and norm(x[1].split(" ", 1)[-1]) == ln and norm(x[1])[:1] == ini]
        if len(c) != 1:
            c = []
    return c[0] if c else None


def main(players_path, out_csv, season=None):
    season = season or target_season()
    found = {}  # norm(nom) -> liste de (équipe, pos, nom, salaire)
    allc = {}   # norm(nom) -> liste de (équipe, nom, dernière saison, statut)
    nteams = 0
    for slug, ab in TEAMS.items():
        data = fetch(slug)
        nteams += 1
        for p in players_of(data):
            nm = p["name"]
            nm = (nm.split(", ", 1)[1] + " " + nm.split(", ", 1)[0]) if ", " in nm else nm
            ex = expiry(p)
            if ex:
                allc.setdefault(norm(nm), []).append((ab, nm, ex[0], ex[1]))
            sal = cap_hit(p, season)
            if sal is None:
                continue
            found.setdefault(norm(nm), []).append((ab, p.get("pos") or "", nm, sal))
        time.sleep(1.0)
    if nteams < 32:
        sys.exit("ERREUR : toutes les équipes n'ont pas pu être lues")
    total = sum(len(v) for v in found.values())
    if total < 500:
        sys.exit(f"ERREUR : seulement {total} contrats trouvés pour {season} (la saison n'est peut-être pas encore publiée sur CapWages)")

    pool = json.load(open(players_path))["players"]
    lines = ["nom;equipe;position;salaire;buts_proj;passes_proj;matchs_proj;pts_par_match_proj"]
    used, fa, hit = set(), [], 0
    for p in pool:
        c = found.get(norm(p["n"]), [])
        if len(c) > 1:
            c2 = [x for x in c if x[0] == p.get("t")] or c
            c = c2
        if not c:  # variantes de prénom (Matt/Matthew, Josh/Joshua…) : même nom de famille, même équipe, même initiale
            ln = norm(p["n"].split(" ", 1)[-1]); ini = norm(p["n"])[:1]
            c = [x for v in found.values() for x in v if x[0] == p.get("t") and norm(x[2].split(" ", 1)[-1]) == ln and norm(x[2])[:1] == ini]
            if len(c) != 1:
                c = []
            else:
                used.add(norm(c[0][2]))
        if c:
            ab, pos, nm, sal = c[0]
            used.add(norm(p["n"])); used.add(norm(nm))
            hit += 1
        else:
            sal = 0.0
            fa.append(p["n"])
        lines.append(";".join([p["n"], p.get("t", ""), p["pos"], str(round(sal, 3)).replace(".", ","), "", "", "", ""]))
    cts = {}
    for p in pool:
        m = lookup(allc, p)
        if m:
            cts[p["id"]] = [m[2], m[3]]
    json.dump({"date": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "c": cts},
              open(out_csv.rsplit("/", 1)[0] + "/contrats.json" if "/" in out_csv else "contrats.json", "w"), ensure_ascii=False, separators=(",", ":"))
    unknown = sorted({v[0][2] for k, v in found.items() if k not in used})
    # tous les joueurs sous contrat pour la saison visée qui ne sont pas encore dans le pool (recrues, espoirs, ligues mineures) :
    # le robot de mise à jour (maj_lnh.ajoute_contrats) les ajoute au pool pour qu'ils soient disponibles au repêchage
    extra = []
    for k, v in found.items():
        if k in used:
            continue
        ab, pos, nm, sal = v[0]
        extra.append({"n": nm, "t": ab, "pos": pos_pool(pos), "s": round(sal, 3)})
    extra.sort(key=lambda e: (-e["s"], e["n"]))
    xp = (out_csv.rsplit("/", 1)[0] + "/cw_extra.json") if "/" in out_csv else "cw_extra.json"
    json.dump({"saison": season, "date": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "p": extra},
              open(xp, "w"), ensure_ascii=False, separators=(",", ":"))
    open(out_csv, "w", encoding="utf-8-sig", newline="").write("\r\n".join(lines) + "\r\n")
    meta = {"saison": season, "date": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
            "joueurs_pool": len(pool), "avec_contrat": hit, "sans_contrat_0": len(fa), "contrats_capwages": total,
            "sans_contrat": fa[:80], "capwages_hors_pool": len(unknown)}
    json.dump(meta, open(out_csv.rsplit(".", 1)[0] + ".json", "w"), ensure_ascii=False, indent=1)
    print(f"OK {season} : {hit}/{len(pool)} joueurs du pool avec contrat, {len(fa)} à 0 $ (FA), {len(unknown)} joueurs CapWages hors pool")


if __name__ == "__main__":
    a = sys.argv
    main(a[1] if len(a) > 1 else "players.json", a[2] if len(a) > 2 else "salaires_capwages.csv", a[3] if len(a) > 3 else None)
