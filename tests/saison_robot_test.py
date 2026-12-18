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
    p = os.path.join(tmp, "players.json"); d = json.load(open(src)); d["season"] = season; d.pop("scoring", None); d.pop("otWin", None); json.dump(d, open(p, "w")); return p, d

def faux_api(nouveaux):
    """patineurs / gardiens de la 'nouvelle saison' : les 80 premiers joueurs ont joué quelques matchs"""
    sk, gk = [], []
    for p in nouveaux:
        if p["pos"] == "G":
            gk.append({"playerId": p["nhl"], "goalieFullName": p["n"], "teamAbbrevs": p["t"], "gamesPlayed": 3, "goals": 0, "assists": 0, "wins": 2, "shutouts": 1})
        else:
            sk.append({"playerId": p["nhl"], "skaterFullName": p["n"], "positionCode": p["pos"], "teamAbbrevs": p["t"], "gamesPlayed": 5, "goals": 2, "assists": 3})
    return sk, gk

maj_lnh.ot_wins = lambda sid: ({}, set())  # aucune victoire en prolongation dans ces scénarios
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
print("Victoires en prolongation / tirs de barrage")
def gardien(path, wins, ot_win=None, ot_by=None, today=D(2027, 10, 10)):
    d = json.load(open(path)); g = [p for p in d["players"] if p["pos"] == "G" and p.get("nhl")][0]
    maj_lnh.load_season = lambda sid: (faux_api([x for x in d["players"] if x.get("nhl") and x["pos"] != "G"][:700])[0],
        [{"playerId": g["nhl"], "goalieFullName": g["n"], "teamAbbrevs": g["t"], "gamesPlayed": 10, "goals": 0, "assists": 1, "wins": wins, "shutouts": 1}] + [{"playerId": 900000 + i, "goalieFullName": "G%d" % i, "teamAbbrevs": "AAA", "gamesPlayed": 1, "goals": 0, "assists": 0, "wins": 0, "shutouts": 0} for i in range(60)]) if sid == "20272028" else None
    maj_lnh.ot_wins = lambda sid: (ot_by, set()) if ot_by is not None else None
    maj_lnh.main(path, today=today, ot_win=ot_win)
    n = json.load(open(path)); return n, next(p for p in n["players"] if p["id"] == g["id"])
path, d = copie("2026-27")
n, g = gardien(path, 5, ot_by={})
verifie("5 victoires normales + 1 blanchissage + 1 passe = 11,5 pts", g["pts"], 11.5)
path, d = copie("2026-27")
gid = [p for p in d["players"] if p["pos"] == "G" and p.get("nhl")][0]["nhl"]
n, g = gardien(path, 5, ot_by={gid: 2})
verifie("dont 2 en prolongation (valeur par défaut 1 pt) : 3x1,5 + 2x1 + 3 + 1 = 10,5", g["pts"], 10.5)
verifie("valeur par défaut enregistrée dans le fichier", n["scoring"]["otWin"], 1.0)
verifie("nombre de victoires en prolongation enregistré", g["wo"], 2)
path, d = copie("2026-27")
n, g = gardien(path, 5, ot_win=1.5, ot_by={gid: 2})
verifie("le commissaire met 1,5 : une victoire en prolongation vaut comme les autres = 11,5", g["pts"], 11.5)
n["season"] = "2027-28"; json.dump(n, open(path, "w"))
n2, g2 = gardien(path, 5, ot_win=0.5, ot_by={gid: 2}, today=D(2027, 10, 11))
verifie("changement en cours de saison : ignoré jusqu'à la prochaine saison (reste 1,5)", n2["scoring"]["otWin"], 1.5)
verifie("API des prolongations inaccessible : valeur précédente (2 prolongations) conservée", gardien(path, 5, ot_by=None)[1]["wo"], 2)
print("Pointage configurable")
path, d = copie("2026-27")
sk0 = [p for p in d["players"] if p.get("nhl") and p["pos"] != "G"][:700]
maj_lnh.ot_wins = lambda sid: ({}, set())
def charge(d):
    maj_lnh.load_season = lambda sid: faux_api(sk0 + [p for p in d["players"] if p["pos"] == "G" and p.get("nhl")][:60]) if sid == "20272028" else None
charge(d)
x = sk0[0]
maj_lnh.hat_tricks = lambda sid: {x["nhl"]: 1}
maj_lnh.main(path, today=D(2027, 10, 10), scoring={"goal": 2.0, "assist": 0.5, "hat": 3.0, "so": 4.0})
r = json.load(open(path))
px = next(p for p in r["players"] if p["id"] == x["id"])
verifie("pointage du commissaire : 2 buts x 2 + 3 passes x 0,5 + 1 tour du chapeau x 3 = 8,5", px["pts"], 8.5)
verifie("pointage enregistré dans le fichier", (r["scoring"]["goal"], r["scoring"]["hat"], r["scoring"]["win"]), (2.0, 3.0, 1.5))
maj_lnh.hat_tricks = lambda sid: None
try:
    maj_lnh.main(path, today=D(2027, 10, 11)); sorti = "pas d'erreur"
except SystemExit:
    sorti = "arrêt"
verifie("tours du chapeau inaccessibles avec un bonus actif : arrêt, rien d'écrit", sorti, "arrêt")
path, d = copie("2026-27")
maj_lnh.hat_tricks = lambda sid: {}
maj_lnh.main(path, today=D(2027, 10, 10))
r = json.load(open(path))
px = next(p for p in r["players"] if p["id"] == x["id"])
verifie("pointage par défaut (comme Fantrax) : 2 B + 3 A = 5", px["pts"], 5.0)
verifie("par défaut : pas de bonus de chapeau, victoire 1,5, prolongation 1, blanchissage 3", (r["scoring"]["hat"], r["scoring"]["win"], r["scoring"]["otWin"], r["scoring"]["so"]), (0.0, 1.5, 1.0, 3.0))
path, d = copie("2027-28")
d["otWin"] = 1.0; json.dump(d, open(path, "w"))
maj_lnh.main(path, today=D(2027, 10, 20), scoring={"goal": 5.0})
r = json.load(open(path))
verifie("ancien fichier (otWin seul) : converti en « scoring », valeurs du commissaire reprises une fois", (r["scoring"]["goal"], "otWin" in r), (5.0, False))
shutil.rmtree(tmp)
print(ok, "tests réussis")
