import sys, os, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import proj
ok = 0
def t(n, c):
    global ok
    assert c, n; ok += 1
def sk(name, y, g, a, gp, pos=1):
    return {"player": {"fullName": name, "defaultPositionId": pos, "stats": [{"seasonId": y, "statSourceId": 1, "statSplitTypeId": 0, "stats": {"13": g, "14": a, "30": gp}}, {"seasonId": y, "statSourceId": 0, "statSplitTypeId": 0, "stats": {"13": 99}}]}}
gk = {"player": {"fullName": "Jake Oettinger", "defaultPositionId": 5, "stats": [{"seasonId": 2027, "statSourceId": 1, "statSplitTypeId": 0, "stats": {"0": 55, "1": 37, "7": 3}}]}}
r = proj.parse({"players": [sk("Jean-Gabriel Pageau", 2027, 12, 20, 70), sk("Zéro Match", 2027, 1, 1, 0), sk("Autre Année", 2026, 5, 5, 50), gk]}, 2027)
t("patineur", r["jean-gabriel-pageau"] == {"pos": "S", "gp": 70, "g": 12, "a": 20})
t("gardien", r["jake-oettinger"] == {"pos": "G", "gp": 55, "w": 37, "so": 3})
t("sans match ignoré", "zero-match" not in r)
t("autre saison ignorée", "autre-annee" not in r)
t("accents", proj.slug("Alex Barré-Boulet") == "alex-barre-boulet")
t("vide", proj.parse(None, 2027) == {})
print(ok, "tests réussis")
