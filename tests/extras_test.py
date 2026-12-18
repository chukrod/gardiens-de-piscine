import sys, os, json, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import maj_lnh, capwages
ok = 0
def t(n, c):
    global ok
    assert c, n; ok += 1
def pool(season, gp=0):
    return {"season": season, "players": [{"id": "a", "n": "Alex Étoile", "t": "OTT", "pos": "C", "s": 5, "pts": 3, "gp": gp, "g": 1, "a": 2}]}
def ex(d, season, rows):
    p = os.path.join(d, "cw_extra.json"); json.dump({"saison": season, "p": rows}, open(p, "w")); return p
rows = [{"n": "Alex Etoile", "t": "OTT", "pos": "C", "s": 5}, {"n": "Cruz Lucius", "t": "ANA", "pos": "RW", "s": 1.05}, {"n": "Jed Gardien", "t": "BOS", "pos": "G", "s": .9}]
with tempfile.TemporaryDirectory() as d:
    p = ex(d, "2027-28", rows)
    x = pool("2026-27", 40); t("saison à venir : ajoutés", maj_lnh.ajoute_contrats(x, p) == 2)
    n = {q["n"]: q for q in x["players"]}
    t("déjà au pool (accents) : pas de doublon", len(x["players"]) == 3)
    t("fiche", n["Cruz Lucius"]["s"] == 1.05 and n["Cruz Lucius"]["pts"] == 0 and n["Cruz Lucius"]["cw"] == 1 and n["Cruz Lucius"]["id"] == "cruz-lucius")
    t("gardien", n["Jed Gardien"]["id"] == "jed-gardien-g")
    t("idempotent", maj_lnh.ajoute_contrats(x, p) == 0)
    x = pool("2027-28", 0); t("nouvelle saison sans match : ajoutés", maj_lnh.ajoute_contrats(x, p) == 2)
    x = pool("2027-28", 5); t("en saison (matchs joués) : rien", maj_lnh.ajoute_contrats(x, p) == 0)
    p2 = ex(d, "2026-27", rows)
    x = pool("2026-27", 40); t("même saison en cours : rien", maj_lnh.ajoute_contrats(x, p2) == 0)
    x = pool("2027-28", 0); t("relevé périmé : rien", maj_lnh.ajoute_contrats(x, p2) == 0)
    t("fichier absent", maj_lnh.ajoute_contrats(pool("2026-27"), os.path.join(d, "nope.json")) == 0)
t("positions", [capwages.pos_pool(x) for x in ("LD", "RD", "LW, RW", "C, LW", "G", "", "RW")] == ["D", "D", "LW", "C", "G", "C", "RW"])
# dates de naissance (alignements des équipes, puis fiche individuelle)
appels = []
def faux(url):
    appels.append(url)
    if "/roster/OTT/" in url:
        return {"forwards": [{"id": 1, "birthDate": "2000-01-02"}], "defensemen": [], "goalies": [{"id": 3, "birthDate": "1995-05-06"}]}
    if "/player/2/landing" in url:
        return {"birthDate": "2004-07-08"}
    raise RuntimeError("hors ligne")
maj_lnh.get = faux
pl = [{"nhl": 1, "t": "OTT"}, {"nhl": 2, "t": "OTT"}, {"nhl": 3, "t": "OTT", "bd": "1990-01-01"}, {"t": "OTT"}, {"nhl": 9, "t": "XXX"}]
t("dates : nombre ajouté", maj_lnh.dates_naissance(pl) == 2)
t("dates : alignement", pl[0]["bd"] == "2000-01-02" and pl[1]["bd"] == "2004-07-08")
t("dates : valeur connue intacte, sans id ignoré", pl[2]["bd"] == "1990-01-01" and "bd" not in pl[3] and "bd" not in pl[4])
n0 = len(appels); maj_lnh.dates_naissance(pl, 150)
t("dates : un seul passage par joueur inconnu", len(appels) - n0 <= 3)
print(ok, "tests réussis")
