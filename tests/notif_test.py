#!/usr/bin/env python3
"""Tests de la décision des notifications (notifier.compute)."""
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import notifier  # noqa: E402

UTC = dt.timezone.utc
fails = []


def check(name, ok):
    print(("OK  " if ok else "ÉCHEC ") + name)
    if not ok:
        fails.append(name)


def mkplayers():
    ps = []
    for i in range(10):
        ps.append({"id": "f%d" % i, "n": "Fwd Num%d" % i, "pos": "C", "s": 5.0})
    for i in range(4):
        ps.append({"id": "d%d" % i, "n": "Def Num%d" % i, "pos": "D", "s": 5.0})
    ps.append({"id": "g0", "n": "Goal Ie", "pos": "G", "s": 5.0})
    ps.append({"id": "x1", "n": "Extra Un", "pos": "LW", "s": 5.0})
    return ps


def base(now, **kw):
    ps = mkplayers()
    ids = [p["id"] for p in ps]
    act = [i for i in ids if i != "x1"]
    d = {
        "players": ps, "locks": {}, "cfg": {"season": "2026-27", "seasonStart": "2026-09-29", "seasonEnd": "2027-04-16", "cap": 104,
                                           "keeperDeadline": "2027-08-15T23:59:00-04:00", "deadline": "2027-03-01T15:00:00-05:00"},
        "teams": {"A": {"name": "Alpha", "ownerId": "uA"}, "B": {"name": "Beta", "ownerId": "uB"}},
        "rosters": {"A": {"ids": ids, "act": act}, "B": {"ids": ids, "act": act}},
        "trades": [], "log": [], "drafts": {}, "ov": {}, "sd": {},
        "subs": {"uA": {"tokens": ["t1"], "prefs": {}}, "uB": {"tokens": ["t2"], "prefs": {}}},
    }
    d.update(kw)
    return d


now = dt.datetime(2026, 12, 22, 15, 0, tzinfo=UTC)

# 1) première exécution : rien n'est envoyé
d = base(now)
d["trades"] = [{"id": "T0", "status": "pending", "from": "B", "to": "A"}]
m, st = notifier.compute(now, {}, d)
check("première exécution : aucun message", m == [] and st["init"])

# 2) proposition d'échange : une seule fois
d2 = base(now)
d2["trades"] = [{"id": "T1", "status": "pending", "from": "B", "to": "A"}]
m, st2 = notifier.compute(now, st, d2)
check("proposition d'échange reçue par le gérant destinataire", len(m) == 1 and m[0]["uid"] == "uA" and "Beta" in m[0]["body"])
m2, st3 = notifier.compute(now + dt.timedelta(minutes=5), st2, d2)
check("proposition déjà notifiée : pas de doublon", m2 == [])

# 3) préférence désactivée
d3 = base(now)
d3["subs"]["uA"]["prefs"] = {"trade": False}
d3["trades"] = [{"id": "T2", "status": "pending", "from": "B", "to": "A"}]
m, _ = notifier.compute(now, st, d3)
check("préférence « échange » désactivée : rien", m == [])

# 4) blessure : 1 à la blessure, rien DTD -> IR, 1 au retour
d = base(now)
_, s0 = notifier.compute(now, {}, d)
d["players"][0]["st"] = "DTD"
d["players"][0]["si"] = "Genou"
m, s1 = notifier.compute(now, s0, d)
check("blessure : 1 notification", len(m) == 1 and m[0]["uid"] in ("uA", "uB") and "blessé" in m[0]["body"])
d["players"][0]["st"] = "IR"
m, s2 = notifier.compute(now + dt.timedelta(minutes=10), s1, d)
check("DTD -> IR : aucune notification", m == [])
d["players"][0]["st"] = "LTIR"
m, s3 = notifier.compute(now + dt.timedelta(minutes=20), s2, d)
check("IR -> LTIR : aucune notification", m == [])
d["players"][0]["st"] = ""
m, s4 = notifier.compute(now + dt.timedelta(minutes=30), s3, d)
check("retour au jeu : 1 notification", len(m) >= 1 and all("retour" in x["body"] for x in m))

# 5) alignement illégal / incomplet : seulement à la transition
d = base(now)
_, s0 = notifier.compute(now, {}, d)
d["rosters"]["A"]["act"] = d["rosters"]["A"]["act"][:-1]  # retire le gardien
m, s1 = notifier.compute(now, s0, d)
check("alignement incomplet : notifie le propriétaire", len(m) == 1 and m[0]["uid"] == "uA")
m, s2 = notifier.compute(now + dt.timedelta(minutes=5), s1, d)
check("alignement toujours illégal : pas de répétition", m == [])
d["rosters"]["A"]["act"] = base(now)["rosters"]["A"]["act"]
m, s3 = notifier.compute(now + dt.timedelta(minutes=10), s2, d)
check("alignement corrigé : aucun message", m == [])
d["rosters"]["A"]["act"] = d["rosters"]["A"]["act"][:-1]
m, _ = notifier.compute(now + dt.timedelta(minutes=15), s3, d)
check("redevient illégal : nouvelle notification", len(m) == 1)
off = dt.datetime(2027, 6, 1, 15, 0, tzinfo=UTC)
d = base(off)
_, s0 = notifier.compute(off, {}, d)
d["rosters"]["A"]["act"] = d["rosters"]["A"]["act"][:-1]
m, _ = notifier.compute(off, s0, d)
check("hors saison : aucune alerte d'alignement", m == [])

# 6) activité des autres équipes
d = base(now)
_, s0 = notifier.compute(now, {}, d)
d["log"] = [{"id": "L1", "kind": "add", "tid": "A", "at": (now + dt.timedelta(minutes=1)).isoformat(), "ad": {"add": "x1", "drop": "f0"}}]
m, s1 = notifier.compute(now + dt.timedelta(minutes=2), s0, d)
check("ajout d'une équipe : notifie les autres seulement", len(m) == 1 and m[0]["uid"] == "uB")
m, _ = notifier.compute(now + dt.timedelta(minutes=7), s1, d)
check("journal déjà traité : pas de doublon", m == [])
d["log"] = [{"id": "L2", "kind": "trade", "tid": "A", "at": (now + dt.timedelta(minutes=9)).isoformat(),
             "tr": {"from": "A", "to": "B", "give": ["f1"], "get": ["f2"], "gpk": [], "tpk": []}}]
d["subs"]["uC"] = {"tokens": ["t3"], "prefs": {}}
m, _ = notifier.compute(now + dt.timedelta(minutes=10), s1, d)
check("échange conclu : notifie les gérants tiers seulement", [x["uid"] for x in m] == ["uC"])

# 7) repêchage 30 minutes avant
start = now + dt.timedelta(minutes=28)
d = base(now, drafts={"y2027": {"start": start.isoformat()}})
_, s0 = notifier.compute(now - dt.timedelta(days=1), {}, base(now))
m, s1 = notifier.compute(now, s0, d)
check("repêchage dans 28 min : tous notifiés", len(m) == 2)
m, _ = notifier.compute(now + dt.timedelta(minutes=5), s1, d)
check("repêchage : une seule fois", m == [])
d = base(now, drafts={"y2027": {"start": (now + dt.timedelta(hours=3)).isoformat()}})
m, _ = notifier.compute(now, s0, d)
check("repêchage dans 3 h : rien", m == [])

# 8) dates limites 24 h avant
t0 = dt.datetime(2027, 2, 28, 16, 30, tzinfo=UTC)  # 11 h 30 Toronto, 27,5 h avant 15 h le 1er mars... -> pas encore
d = base(t0)
_, s0 = notifier.compute(t0 - dt.timedelta(days=1), {}, base(t0))
m, _ = notifier.compute(t0, s0, d)
check("date limite des échanges dans > 24 h : rien", all("échanges" not in x["body"] for x in m))
t1 = dt.datetime(2027, 3, 1, 3, 0, tzinfo=UTC)  # 22 h le 28 fév. : 17 h avant
m, s1 = notifier.compute(t1, s0, base(t1))
check("date limite des échanges dans 17 h : tous notifiés", len([x for x in m if "échanges" in x["body"]]) == 2)
m, _ = notifier.compute(t1 + dt.timedelta(minutes=5), s1, base(t1))
check("date limite : une seule fois", m == [])

# 9) rappel du lundi, 1 h avant le premier match
lock = dt.datetime(2026, 12, 28, 19, 0, tzinfo=UTC)
dd = base(lock, locks={"2026-12-28": lock.isoformat()})
_, s0 = notifier.compute(lock - dt.timedelta(days=2), {}, base(lock))
m, s1 = notifier.compute(lock - dt.timedelta(minutes=50), s0, dd)
check("lundi : rappel 1 h avant (2 gérants)", len([x for x in m if "verrouill" in x["body"]]) == 2)
m, _ = notifier.compute(lock - dt.timedelta(minutes=40), s1, dd)
check("lundi : une seule fois", m == [])
m, _ = notifier.compute(lock - dt.timedelta(hours=3), s0, dd)
check("lundi : pas 3 h avant", m == [])

# 10) langue anglaise
d = base(now)
d["subs"]["uA"]["lang"] = "en"
_, s0 = notifier.compute(now, {}, base(now))
d["trades"] = [{"id": "T9", "status": "pending", "from": "B", "to": "A"}]
m, _ = notifier.compute(now, s0, d)
check("message en anglais", len(m) == 1 and "proposes" in m[0]["body"])

# 10b) blessure : seul le propriétaire du joueur est notifié
d = base(now)
d["rosters"]["B"] = {"ids": ["f5"], "act": []}
d["rosters"]["A"] = {"ids": [i for i in d["rosters"]["A"]["ids"] if i != "f5"], "act": []}
_, s0 = notifier.compute(now, {}, d)
d["players"][5]["st"] = "IR"
m, _ = notifier.compute(now, s0, d)
check("blessure : seulement le gérant qui possède le joueur", [x["uid"] for x in m] == ["uB"])

# 11) c'est ton tour (repêchage à distance)
nx = {"key": "y2027_r1_A", "tid": "A", "r": 1, "n": 5}
d = base(now, drafts={"y2027": {"remote": ["A"], "last": {"key": "k0", "tid": "B", "next": nx}}})
_, s0 = notifier.compute(now, {}, d)
d["drafts"]["y2027"]["last"]["next"] = {"key": "y2027_r1_B", "tid": "A", "r": 1, "n": 6}
m, s1 = notifier.compute(now, s0, d)
check("repêchage à distance : le gérant au tour est notifié", len(m) == 1 and m[0]["uid"] == "uA")
m, _ = notifier.compute(now + dt.timedelta(minutes=5), s1, d)
check("tour : une seule fois", m == [])
d["drafts"]["y2027"]["remote"] = []
d["drafts"]["y2027"]["last"]["next"] = {"key": "y2027_r1_C", "tid": "A", "r": 1, "n": 7}
m, _ = notifier.compute(now, s1, d)
check("équipe non activée à distance : rien", m == [])
d["drafts"]["y2027"]["remote"] = ["A"]
d["subs"]["uA"]["prefs"] = {"turn": False}
m, _ = notifier.compute(now, s1, d)
check("option « tour » désactivée : rien", m == [])

print("\n%d échec(s)" % len(fails))
sys.exit(1 if fails else 0)
