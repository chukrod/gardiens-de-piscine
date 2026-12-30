#!/usr/bin/env python3
"""Diagnostic en lecture seule : points de la semaine par joueur pour quelques équipes (ne modifie rien)."""
import json, os, sys

from google.cloud import firestore
from google.oauth2 import service_account

info = json.loads(os.environ["FIREBASE_SA"])
db = firestore.Client(project=info["project_id"], credentials=service_account.Credentials.from_service_account_info(info))
pj = json.load(open(sys.argv[1], encoding="utf-8"))
cat = {p["id"]: p for p in pj["players"]}
wk = db.document("picks/wk_" + __import__("datetime").date.today().strftime("%Y-%m-%d")).get()
WBD = {}
for d_ in db.collection("picks").stream():
    if d_.id.startswith("wk_"):
        WBD[d_.id[3:]] = (d_.to_dict() or {}).get("pts") or {}
want = [w.lower() for w in sys.argv[2:]]
teams = {d.id: d.to_dict() for d in db.collection("teams").stream()}
for d in db.collection("rosters").stream():
    t = teams.get(d.id) or {}
    if want and not any(w in (t.get("name") or "").lower() for w in want):
        continue
    r = d.to_dict()
    ids, act = r.get("ids") or [], set(r.get("act") or [])
    p0, hold = r.get("p0") or {}, r.get("hold") or {}
    print("=== %s (semaine %s) banque=%s" % (t.get("name"), r.get("wk"), sum(float(v) for v in (r.get("bk") or {}).values())))
    tot = 0.0
    rows = []
    for i in ids:
        p = cat.get(i)
        if not p:
            print("  ??? joueur inconnu", i)
            continue
        b = p0.get(i)
        g = p["pts"] - (p["pts"] if b is None else b)
        counted = (i in act) and not hold.get(i)
        if counted:
            tot += g
        rows.append((g, i in act, p, b, bool(hold.get(i))))
    for g, a, p, b, h in sorted(rows, key=lambda x: (-x[0], not x[1])):
        if g or a:
            print("  %-3s %-22s %-4s gain=%5.1f base=%s hold=%s %s" % ("ACT" if a else "ban", p["n"], p.get("pos"), g, b, h, (p.get("st") or "")))
    print("  Doan ici :", [cat[i]["n"] for i in ids if i in cat and "doan" in cat[i]["n"].lower()])
    print("  total gains actifs =", tot)
    cw = r.get("wk")
    base = (WBD.get(cw) or {}).get(d.id)
    ws = r.get("ws") or {}
    retro = sum(cat[i]["pts"] - ws.get(i, cat[i]["pts"]) for i in act if i in cat and i in ids)
    print("  base de la semaine (picks/wk_%s) = %s ; gains rétroactifs des actifs actuels depuis le début de la semaine = %.1f ; total rétroactif = %s ; total actuel du site = %.1f" % (cw, base, retro, (base + retro) if base is not None else None, sum(float(v) for v in (r.get("bk") or {}).values()) + tot))
    for i in sorted(ids, key=lambda i: -(cat[i]["pts"] - ws.get(i, cat[i]["pts"])) if i in cat else 0):
        if i in cat and cat[i]["pts"] - ws.get(i, cat[i]["pts"]) > 0:
            print("    depuis lundi : %-22s %s gain=%.1f" % (cat[i]["n"], "ACT" if i in act else "ban", cat[i]["pts"] - ws.get(i, cat[i]["pts"])))
