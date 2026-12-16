"""Verrou des alignements : python3 tests/verrou_test.py"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import update_all
ok = 0
def verifie(nom, a, b):
    global ok
    assert a == b, f"{nom} : obtenu {a!r}, attendu {b!r}"
    ok += 1; print("  ✓", nom)
def g(t, typ=2): return {"gameType": typ, "startTimeUTC": t}
def sem(days): return lambda url: {"gameWeek": [{"date": d, "games": gs} for d, gs in days]}
f = update_all.first_game
verifie("match le lundi : heure du premier match du lundi (14 h HNE)", f("2026-12-14", sem([("2026-12-14", [g("2026-12-14T19:00:00Z"), g("2026-12-14T00:00:00Z".replace("14T00","14T23"))]), ("2026-12-15", [g("2026-12-15T18:00:00Z")])])), "2026-12-14T19:00:00Z")
verifie("aucun match le lundi : lundi 19 h HNE (hiver = 00:00Z le lendemain)", f("2026-12-07", sem([("2026-12-08", [g("2026-12-08T23:00:00Z")])])), "2026-12-08T00:00:00Z")
verifie("aucun match le lundi, heure d'été : 19 h HAE = 23:00Z", f("2027-03-22", sem([("2027-03-23", [g("2027-03-23T23:00:00Z")])])), "2027-03-22T23:00:00Z")
verifie("match préparatoire ignoré le lundi (type 1)", f("2026-12-14", sem([("2026-12-14", [g("2026-12-14T16:00:00Z", 1)])])), "2026-12-14T00:00:00Z".replace("14T00", "15T00"))
print(ok, "tests réussis")
