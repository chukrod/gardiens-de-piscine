"""Bascule de saison côté robot : python3 tests/saison_robot_test.py (aucun accès réseau : l'API de la LNH est simulée)"""
import sys, os, json, shutil, tempfile, datetime
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import maj_lnh

ok = 0
def verifie(nom, a, b):
    global ok
    assert a == b, f"{nom} : obtenu {a!r}, attendu {b!r}"
    ok += 1; print("  ✓", nom)

D = datetime.date
print("Calendrier des saisons")
verifie("14 sept. 2027 : encore la saison 2026-27", maj_lnh.season_candidates(D(2027, 9, 14)), ["20262027"])
verifie("15 sept. 2027 : on essaie 2027-28, repli 2026-27", maj_lnh.season_candidates(D(2027, 9, 15)), ["20272028", "20262027"])
verifie("octobre 2027", maj_lnh.season_candidates(D(2027, 10, 10))[0], "20272028")
verifie("avril 2028 : toujours 2027-28", maj_lnh.season_candidates(D(2028, 4, 1)), ["20272028"])
verifie("étiquette", maj_lnh.season_label("20272028"), "2027-28")

tmp = tempfile.mkdtemp()
src = os.path.join(os.path.dirname(__file__), "..", "players.json")
def copie(season):
    p = os.path.join(tmp, "players.json"); d = json.load(open(src)); d["season"] = season; json.dump(d, open(p, "w")); return p, d

def faux_api(nouveaux):
    """patineurs / gardiens de la 'nouvelle saison' : les 80 premiers joueurs ont joué quelques matchs"""
    sk, gk = [], []
    for p in nouveaux:
        if p["pos"] == "G":
            gk.append({"playerId": p["nhl"], "goalieFullName": p["n"], "teamAbbrevs": p["t"], "gamesPlayed": 3, "goals": 0, "assists": 0, "wins": 2, "shutouts": 1})
        else:
            sk.append({"playerId": p["nhl"], "skaterFullName": p["n"], "positionCode": p["pos"], "teamAbbrevs": p["t"], "gamesPlayed": 5, "goals": 2, "assists": 3})
    return sk, gk

print("Bascule vers 2027-28")
path, d = copie("2026-27")
avec_nhl = [p for p in d["players"] if p.get("nhl")][:80]
maj_lnh.load_season = lambda sid: faux_api(avec_nhl) if sid == "20272028" else None
maj_lnh.get = lambda url: {}
maj_lnh.main(path, today=D(2027, 10, 10))
n = json.load(open(path))
verifie("la saison du fichier est maintenant 2027-28", n["season"], "2027-28")
verifie("historique remis à zéro", n["hist"], {})
actifs = {p["nhl"] for p in avec_nhl}
verifie("joueurs sans match : 0 point", [p["pts"] for p in n["players"] if p.get("nhl") not in actifs and p.get("pts")], [])
sk = next(p for p in n["players"] if p.get("nhl") == next(x["nhl"] for x in avec_nhl if x["pos"] != "G"))
verifie("patineur : 5 MJ, 2 B, 3 A, 5 pts", (sk["gp"], sk["g"], sk["a"], sk["pts"]), (5, 2, 3, 5))
g = next((p for p in n["players"] if p["pos"] == "G" and p.get("nhl") in actifs), None)
if g: verifie("gardien : 2 victoires + 1 blanchissage = 6 pts (règle du pool)", g["pts"], 6.0)
verifie("nombre de joueurs inchangé (rien perdu)", len(n["players"]), len(d["players"]))

print("Garde-fous")
path, d = copie("2026-27")
avec_nhl = [p for p in d["players"] if p.get("nhl")][:80]
maj_lnh.load_season = lambda sid: faux_api(avec_nhl) if sid == "20262027" else None  # nouvelle saison pas prête (pré-saison)
maj_lnh.main(path, today=D(2027, 9, 20))
verifie("nouvelle saison incomplète : le robot reste sur 2026-27", json.load(open(path))["season"], "2026-27")
path, d = copie("2027-28")
maj_lnh.load_season = lambda sid: None if sid == "20272028" else faux_api(avec_nhl)
try:
    maj_lnh.main(path, today=D(2027, 10, 20)); sorti = "pas d'erreur"
except SystemExit as e:
    sorti = "arrêt"
verifie("jamais de retour en arrière : données 2027-28 incomplètes = arrêt, rien d'écrit", sorti, "arrêt")
verifie("fichier intact après l'arrêt", json.load(open(path))["season"], "2027-28")
shutil.rmtree(tmp)
print(ok, "tests réussis")
