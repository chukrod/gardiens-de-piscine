#!/usr/bin/env python3
"""Retire un joueur (au banc) d'une équipe : il redevient libre. Usage : retirer_joueur.py players.json "Equipe:Nom du joueur"
Refuse si le joueur est actif (ses points de la semaine seraient perdus)."""
import json, os, sys

from google.cloud import firestore
from google.oauth2 import service_account

info = json.loads(os.environ["FIREBASE_SA"])
db = firestore.Client(project=info["project_id"], credentials=service_account.Credentials.from_service_account_info(info))
cat = {p["id"]: p for p in json.load(open(sys.argv[1], encoding="utf-8"))["players"]}
equipe, joueur = sys.argv[2].split(":", 1)
teams = {d.id: d.to_dict() for d in db.collection("teams").stream()}
for tid, t in teams.items():
    if (t.get("name") or "").lower() != equipe.lower():
        continue
    ref = db.document("rosters/" + tid)
    r = ref.get().to_dict()
    ids = r.get("ids") or []
    cible = [i for i in ids if i in cat and joueur.lower() in cat[i]["n"].lower()]
    print("Correspondances dans %s : %s" % (t["name"], [cat[i]["n"] for i in cible]))
    if len(cible) != 1:
        print("Rien fait (il faut exactement 1 joueur).")
        break
    i = cible[0]
    if i in (r.get("act") or []):
        print("Rien fait : %s est ACTIF (ses points seraient perdus)." % cat[i]["n"])
        break
    upd = {"ids": [x for x in ids if x != i]}
    for k in ("p0", "ws", "hold", "ext"):
        if i in (r.get(k) or {}):
            upd[k] = {a: b for a, b in r[k].items() if a != i}
    if r.get("plan"):
        upd["plan"] = {w: [x for x in v if x != i] for w, v in r["plan"].items()}
    ref.update(upd)
    print("%s retiré de %s (au banc) : il est maintenant libre. Joueurs restants : %d" % (cat[i]["n"], t["name"], len(upd["ids"])))
