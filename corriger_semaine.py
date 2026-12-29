#!/usr/bin/env python3
"""Correction ponctuelle : recompte la semaine en cours d'une équipe avec son alignement ACTUEL, depuis le lundi
(oubli d'alignement corrigé après les premiers matchs). Usage : corriger_semaine.py players.json Equipe:groupe ...
Le total corrigé = base de la semaine (picks/wk_<lundi>) + gains des actifs actuels depuis le début de la semaine.
L'écart est ajouté au groupe indiqué (F, D ou G) de la banque ; ne change rien si l'écart est nul ou > 5 points."""
import datetime, json, os, sys

from google.cloud import firestore
from google.oauth2 import service_account

info = json.loads(os.environ["FIREBASE_SA"])
db = firestore.Client(project=info["project_id"], credentials=service_account.Credentials.from_service_account_info(info))
cat = {p["id"]: p for p in json.load(open(sys.argv[1], encoding="utf-8"))["players"]}
cibles = dict(a.split(":") for a in sys.argv[2:])
teams = {d.id: d.to_dict() for d in db.collection("teams").stream()}
WB = {d.id[3:]: (d.to_dict() or {}).get("pts") or {} for d in db.collection("picks").stream() if d.id.startswith("wk_")}
for tid, t in teams.items():
    nom = (t.get("name") or "")
    if nom not in cibles:
        continue
    ref = db.document("rosters/" + tid)
    r = ref.get().to_dict()
    grp = cibles[nom]
    ids, act = r.get("ids") or [], [i for i in (r.get("act") or []) if i in (r.get("ids") or [])]
    ws, p0, hold = r.get("ws") or {}, r.get("p0") or {}, r.get("hold") or {}
    base = (WB.get(r.get("wk")) or {}).get(tid)
    if base is None:
        print(nom, ": base de la semaine introuvable, rien fait")
        continue
    retro = sum(cat[i]["pts"] - ws.get(i, cat[i]["pts"]) for i in act if i in cat)
    bk = {k: float((r.get("bk") or {}).get(k, 0) or 0) for k in "FDG"}
    gains = sum(cat[i]["pts"] - (p0.get(i) if p0.get(i) is not None else cat[i]["pts"]) for i in act if i in cat and not hold.get(i))
    actuel = sum(bk.values()) + gains
    delta = round(base + retro - actuel, 2)
    print("%s : total actuel %.1f, total recalculé %.1f, écart %+.1f -> groupe %s" % (nom, actuel, base + retro, delta, grp))
    if abs(delta) < 0.01 or abs(delta) > 5:
        print("  aucun changement (écart nul ou suspect)")
        continue
    bk[grp] = round(bk[grp] + delta, 2)
    ref.update({"bk": bk, "bank": round(sum(bk.values()), 2)})
    print("  corrigé : bk =", bk)
