"""Suivi des changements d'équipe : python3 tests/equipes_test.py"""
import sys, os, copy
sys.argv = ["x", "/tmp/_inutile.json"]
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import update_all as u

CODES = [f"T{i:02d}" for i in range(32)]
ESPN_AB = {c: c for c in CODES}


def monde(nhl_owner, espn_owner):
    """nhl_owner / espn_owner : {nom: code}. Génère 25 joueurs de remplissage par équipe."""
    def roster(owner, code):
        base = [{"id": 1000 + CODES.index(code) * 100 + i, "fullName": "Rempli " + chr(65 + CODES.index(code)) + chr(97 + i)} for i in range(25)]
        extra = [{"id": nid, "fullName": nom} for nom, (nid, c) in owner.items() if c == code]
        return base + extra

    def fetch(url):
        if "standings/now" in url:
            return {"standings": [{"teamAbbrev": {"default": c}} for c in CODES]}
        if "/v1/roster/" in url:
            c = url.split("/roster/")[1].split("/")[0]
            r = roster(nhl_owner, c)
            return {"forwards": [{"id": x["id"]} for x in r], "defensemen": [], "goalies": []}
        if "teams?limit" in url:
            return {"sports": [{"leagues": [{"teams": [{"team": {"abbreviation": c, "id": str(i)}} for i, c in enumerate(CODES)]}]}]}
        if "/teams/" in url and url.endswith("/roster"):
            c = CODES[int(url.split("/teams/")[1].split("/")[0])]
            return {"athletes": [{"items": roster(espn_owner, c)}]}
        raise Exception(url)
    return fetch


def joueurs():
    return {"players": [{"n": "Ryan McLeod", "nhl": 5, "t": "T01"}, {"n": "Autre Joueur", "nhl": 6, "t": "T02"}]}


def run(d, nhl, espn):
    u.update_teams(d, fetch=monde(nhl, espn))
    return {p["n"]: p["t"] for p in d["players"]}


ok = 0
def verifie(nom, a, b):
    global ok
    assert a == b, f"{nom} : obtenu {a}, attendu {b}"
    ok += 1; print("  ✓", nom)

d = joueurs()
nhl = {"Ryan McLeod": (5, "T01"), "Autre Joueur": (6, "T02")}
esp = copy.deepcopy(nhl)
verifie("départ : équipe de la LNH", run(d, nhl, esp)["Ryan McLeod"], "T01")
esp["Ryan McLeod"] = (5, "T03")
verifie("ESPN enregistre la transaction avant la LNH", run(d, nhl, esp)["Ryan McLeod"], "T03")
verifie("passage suivant : la correction tient", run(d, nhl, esp)["Ryan McLeod"], "T03")
nhl["Ryan McLeod"] = (5, "T03")
verifie("la LNH rattrape : même équipe", run(d, nhl, esp)["Ryan McLeod"], "T03")
verifie("autre joueur inchangé", run(d, nhl, esp)["Autre Joueur"], "T02")
# la LNH change avant ESPN : ESPN en retard ne doit pas annuler
nhl["Autre Joueur"] = (6, "T05")
verifie("la LNH change avant ESPN", run(d, nhl, esp)["Autre Joueur"], "T05")
verifie("ESPN en retard n'annule pas la LNH", run(d, nhl, esp)["Autre Joueur"], "T05")
esp["Autre Joueur"] = (6, "T05")
verifie("ESPN rattrape", run(d, nhl, esp)["Autre Joueur"], "T05")
# ESPN incomplet : ignoré
class Panne(Exception): pass
f = monde(nhl, esp)
def f_bad(url):
    if "espn.com" in url: raise Panne("hors ligne")
    return f(url)
u.update_teams(d, fetch=f_bad)
verifie("ESPN en panne : rien ne bouge", {p["n"]: p["t"] for p in d["players"]}["Ryan McLeod"], "T03")
print(ok, "tests réussis")
