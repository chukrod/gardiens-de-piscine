#!/usr/bin/env python3
"""Efface du journal des transactions les entrées d'échange (trade / tradeundo) d'aujourd'hui qui mentionnent un mot donné.
Usage : effacer_journal.py MOT AAAA-MM-JJ   (heure UTC de début : 05:00 = minuit à Toronto)"""
import json, os, sys

from google.cloud import firestore
from google.oauth2 import service_account

info = json.loads(os.environ["FIREBASE_SA"])
db = firestore.Client(project=info["project_id"], credentials=service_account.Credentials.from_service_account_info(info))
mot, jour = sys.argv[1].lower(), sys.argv[2]
debut = jour + "T05:00:00"
cibles = []
for d in db.collection("log").stream():
    e = d.to_dict() or {}
    if e.get("kind") in ("trade", "tradeundo") and str(e.get("at", "")) >= debut and mot in json.dumps(e, ensure_ascii=False).lower():
        cibles.append(d)
        print("trouvé :", d.id, e.get("kind"), e.get("at"), (e.get("text") or "")[:120])
if not cibles or len(cibles) > 4:
    print("Rien effacé (%d entrée(s) trouvée(s))." % len(cibles))
else:
    for d in cibles:
        d.reference.delete()
    print("%d entrée(s) effacée(s)." % len(cibles))
