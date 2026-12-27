#!/usr/bin/env python3
"""Notifications push du pool (robot GitHub, toutes les 5 minutes).

Lit Firestore (équipes, alignements, échanges, journal, repêchage, abonnements `push/{uid}`) et
players.json, décide quelles notifications envoyer, puis les envoie par Firebase Cloud Messaging.
La décision est faite par compute() (pure, testée dans tests/notif_test.py) ; main() ne fait que les entrées/sorties.

Types (chaque gérant les active ou non dans l'onglet Ligue) :
  inj        statut d'un de SES joueurs : 1 notification à la blessure, 1 au retour au jeu
             (les changements DTD -> IR -> LTIR entre les deux ne notifient pas)
  trade      proposition d'échange reçue
  activity   échange ou ajout de joueur d'une autre équipe
  lineup     son alignement devient illégal ou incomplet
  draft      début du repêchage (30 minutes avant)
  turn       c'est le tour de son équipe de repêcher (équipes en repêchage à distance)
  deadlines  24 h avant la date limite des keepers et celle des échanges
  monday     1 h avant le premier match du lundi (rappel de faire son alignement)

Première exécution : on photographie l'état sans rien envoyer (pas de rafale de vieilles nouvelles).
Utilisation : FIREBASE_SA='{...}' python3 notifier.py data/players.json
"""
import datetime as dt
import json
import os
import sys
from zoneinfo import ZoneInfo

import rollover

TZ = ZoneInfo("America/Toronto")
SITE = "https://chukrod.github.io/gardiens-de-piscine/"
LIM = rollover.LIM
TYPES = ["inj", "trade", "activity", "lineup", "draft", "turn", "deadlines", "monday"]


def parse_iso(s):
    try:
        d = dt.datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None
    return d if d.tzinfo else d.replace(tzinfo=TZ)


def short(name):
    parts = str(name or "").split(" ")
    if len(parts) > 1 and "." not in parts[0]:
        return parts[0][0] + ". " + " ".join(parts[1:])
    return str(name or "")


def t(lang, fr, en):
    return en if lang == "en" else fr


def lock_time(weeks, locks, now):
    cur = rollover.week_now(weeks, now.astimezone(TZ).date().isoformat())
    iso = (locks or {}).get(cur)
    d = parse_iso(iso) if iso else None
    if not d:
        z = dt.datetime.fromisoformat(cur + "T19:00:00").replace(tzinfo=TZ)
        d = z
    return cur, d


DIAG = []  # lignes de diagnostic affichées dans le journal du robot


def compute(now, state, data):
    """Renvoie (messages, nouvel_état). messages = [{key, uid, title, body, link}]."""
    players = data["players"]
    cat = {p["id"]: p for p in players}
    cfg = data.get("cfg") or {}
    season = cfg.get("season") or "2026-27"
    teams = data.get("teams") or {}
    rosters = data.get("rosters") or {}
    subs = data.get("subs") or {}
    first = not state
    st = {"inj": dict(state.get("inj") or {}), "lineup": dict(state.get("lineup") or {}),
          "sent": dict(state.get("sent") or {}), "lastLog": state.get("lastLog") or now.isoformat(),
          "init": True}
    out = []
    owner = {}
    for tid, td in teams.items():
        if td.get("ownerId"):
            owner[tid] = td["ownerId"]

    def tname(tid):
        return (teams.get(tid) or {}).get("name") or tid

    def pref_on(uid, typ):
        s = subs.get(uid) or {}
        if not s.get("tokens"):
            return False
        return (s.get("prefs") or {}).get(typ, True)

    def push(key, uid, typ, title_fr, title_en, body_fr, body_en, link="", once=True):
        if once and key in st["sent"]:
            return
        if not pref_on(uid, typ):
            return
        lang = (subs.get(uid) or {}).get("lang", "fr")
        k = key + "|" + uid
        if k in st["sent"]:
            return
        st["sent"][k] = now.isoformat()
        out.append({"key": k, "uid": uid, "title": t(lang, title_fr, title_en), "body": t(lang, body_fr, body_en), "link": SITE + link})

    def mark(key):
        st["sent"][key] = now.isoformat()

    # ---- 1. statut des joueurs (blessure / retour) -------------------------------------------
    cur_inj = {}
    for tid, r in rosters.items():
        for pid in r.get("ids") or []:
            p = cat.get(pid)
            if p:
                cur_inj[pid] = (tid, p.get("st") or "", p.get("si") or "")
    new_inj = {}
    for pid, (tid, s, info) in cur_inj.items():
        prev = st["inj"].get(pid)
        new_inj[pid] = s
        if prev is not None and prev != s:
            DIAG.append("statut changé : %s (%s) %r -> %r ; gérant abonné : %s" % (cat[pid]["n"], tid, prev, s, bool((subs.get(owner.get(tid)) or {}).get("tokens"))))
        if first or prev is None or prev == s:
            continue
        uid = owner.get(tid)
        if not uid:
            continue
        n = cat[pid]["n"]
        if not prev and s:  # devient blessé
            key = "inj:%s:%s" % (pid, now.date().isoformat())
            push(key, uid, "inj", "🤕 " + short(n), "🤕 " + short(n),
                 "%s est blessé (%s)%s." % (n, s, " · " + info if info else ""),
                 "%s is injured (%s)%s." % (n, s, " · " + info if info else ""), "#equipes", once=False)
        elif prev and not s:  # de retour
            key = "back:%s:%s" % (pid, now.date().isoformat())
            push(key, uid, "inj", "✅ " + short(n), "✅ " + short(n),
                 "%s est de retour au jeu." % n, "%s is back in action." % n, "#equipes", once=False)
        # prev et s non vides et différents (DTD -> IR -> LTIR) : aucune notification
    st["inj"] = new_inj

    # ---- 2. propositions d'échange ---------------------------------------------------------
    for tr in data.get("trades") or []:
        if tr.get("status") != "pending":
            continue
        key = "trade:" + str(tr.get("id"))
        if first:
            mark(key + "|" + str(owner.get(tr.get("to"), "")))
            continue
        uid = owner.get(tr.get("to"))
        if uid:
            push(key, uid, "trade", "🔔 Proposition d'échange", "🔔 Trade proposal",
                 "%s te propose un échange." % tname(tr.get("from")),
                 "%s proposes a trade to you." % tname(tr.get("from")), "#echanges", once=False)

    # ---- 3. activité des autres équipes (échanges conclus, ajouts) --------------------------
    last = parse_iso(st["lastLog"]) or now
    newest = last
    for e in sorted(data.get("log") or [], key=lambda x: x.get("at") or ""):
        at = parse_iso(e.get("at"))
        if not at or at <= last:
            continue
        newest = max(newest, at)
        if first:
            continue
        key = "log:" + str(e.get("id"))
        if e.get("kind") == "trade" and (e.get("tr") or {}).get("from"):
            tr = e["tr"]
            a, b = tr["from"], tr["to"]

            def lst(ids, pk):
                names = [short((cat.get(i) or {}).get("n", "?")) for i in ids]
                if pk:
                    names.append("%d choix" % len(pk))
                return ", ".join(names) or "—"
            fr = "%s ⇄ %s : %s contre %s." % (tname(a), tname(b), lst(tr.get("give") or [], tr.get("gpk")), lst(tr.get("get") or [], tr.get("tpk")))
            en = fr.replace(" choix", " pick(s)").replace(" contre ", " for ")
            skip = {owner.get(a), owner.get(b)}
            for uid in subs:
                if uid not in skip:
                    push(key, uid, "activity", "🔁 Échange conclu", "🔁 Trade completed", fr, en, "#classement")
        elif e.get("kind") == "add" and (e.get("ad") or {}).get("add"):
            ad = e["ad"]
            tid = e.get("tid")
            na, nd = (cat.get(ad["add"]) or {}).get("n", "?"), (cat.get(ad.get("drop")) or {}).get("n", "?")
            for uid in subs:
                if uid != owner.get(tid):
                    push(key, uid, "activity", "➕ Ajout de joueur", "➕ Player added",
                         "%s ajoute %s et libère %s." % (tname(tid), short(na), short(nd)),
                         "%s adds %s and releases %s." % (tname(tid), short(na), short(nd)), "#classement")
    st["lastLog"] = newest.isoformat()

    # ---- 4. alignement illégal ou incomplet -----------------------------------------------
    start, end = cfg.get("seasonStart", "2026-09-29"), cfg.get("seasonEnd", "2027-04-16")
    today = now.astimezone(TZ).date().isoformat()
    ctx = rollover.Ctx(players, cfg, data.get("ov"), data.get("sd"), season)
    new_lu = {}
    for tid, r in rosters.items():
        ids = list(r.get("ids") or [])
        act = [i for i in (r.get("act") or []) if i in ids]
        c = {"F": 0, "D": 0, "G": 0}
        for i in act:
            c[rollover.grp(cat.get(i))] += 1
        bad = any(c[k] != LIM[k] for k in c) or ctx.sal_of(tid, act, r.get("rt")) > ctx.cap(tid) + 1e-6
        new_lu[tid] = bad
        if first or not (start <= today <= end):
            continue
        if bad and not st["lineup"].get(tid) and owner.get(tid):
            over = ctx.sal_of(tid, act, r.get("rt")) > ctx.cap(tid) + 1e-6
            why_fr = "plafond salarial dépassé" if over else "%d A / %d D / %d G au lieu de %d / %d / %d" % (c["F"], c["D"], c["G"], LIM["F"], LIM["D"], LIM["G"])
            why_en = "salary cap exceeded" if over else "%d F / %d D / %d G instead of %d / %d / %d" % (c["F"], c["D"], c["G"], LIM["F"], LIM["D"], LIM["G"])
            push("lu:%s:%s" % (tid, now.isoformat()), owner[tid], "lineup", "⚠ Alignement illégal", "⚠ Illegal lineup",
                 "Ton alignement n'est pas valide (%s)." % why_fr, "Your lineup is not valid (%s)." % why_en, "#equipes", once=False)
    st["lineup"] = new_lu

    # ---- 5. repêchage (30 minutes avant) -----------------------------------------------------
    for did, d in (data.get("drafts") or {}).items():
        s = parse_iso((d or {}).get("start"))
        if not s:
            continue
        if s - dt.timedelta(minutes=35) <= now < s:
            tl = s.astimezone(TZ).strftime("%H:%M")
            for uid in subs:
                push("dr:%s:%s" % (did, s.isoformat()), uid, "draft", "🎽 Repêchage", "🎽 Draft",
                     "Le repêchage commence à %s." % tl, "The draft starts at %s." % tl, "#repechage")

    # ---- 5b. c'est ton tour (repêchage à distance) : le site écrit last.next à chaque choix --------
    for did, d in (data.get("drafts") or {}).items():
        d = d or {}
        nx = (d.get("last") or {}).get("next")
        if not nx or nx.get("tid") not in (d.get("remote") or []):
            continue
        uid = owner.get(nx["tid"])
        key = "turn:%s:%s" % (did, nx.get("key"))
        if first:
            mark(key + "|" + (uid or ""))
            continue
        if uid:
            push(key, uid, "turn", "🏒 C'est ton tour de repêcher", "🏒 It's your turn to draft",
                 "Ronde %s · choix #%s." % (nx.get("r"), nx.get("n")), "Round %s · pick #%s." % (nx.get("r"), nx.get("n")), "#repechage")

    # ---- 6. dates limites (24 h avant) ---------------------------------------------------------
    for field, fr, en, tab in (("keeperDeadline", "des keepers", "for keepers", "#equipes"), ("deadline", "des échanges", "for trades", "#echanges")):
        d = parse_iso(cfg.get(field))
        if d and d - dt.timedelta(hours=24) <= now < d:
            when = d.astimezone(TZ).strftime("%Y-%m-%d %H:%M")
            for uid in subs:
                push("dl:%s:%s" % (field, d.isoformat()), uid, "deadlines", "⏰ Date limite " + fr, "⏰ Deadline " + en,
                     "La date limite %s est le %s (dans moins de 24 h)." % (fr, when),
                     "The deadline %s is %s (in less than 24 h)." % (en, when), tab)

    # ---- 7. rappel du lundi (1 h avant le premier match) -------------------------------------------
    weeks = rollover.build_weeks(start, end)
    if start <= today <= end:
        cur, lk = lock_time(weeks, data.get("locks"), now)
        if lk - dt.timedelta(hours=1, minutes=5) <= now < lk:
            for uid in subs:
                push("mon:" + cur, uid, "monday", "📋 Fais ton alignement", "📋 Set your lineup",
                     "Les alignements se verrouillent dans environ 1 heure.", "Lineups lock in about 1 hour.", "#equipes")

    cutoff = (now - dt.timedelta(days=14)).isoformat()
    st["sent"] = {k: v for k, v in st["sent"].items() if v >= cutoff}
    return out, st


def fcm_send(session, project, tok, m):
    r = session.post("https://fcm.googleapis.com/v1/projects/%s/messages:send" % project, json={"message": {
        "token": tok,
        "notification": {"title": m["title"], "body": m["body"]},
        "webpush": {"fcm_options": {"link": m["link"]}, "notification": {"icon": SITE + "icon-192.png"}},
    }}, timeout=30)
    return r.status_code, r.text


def main():
    sa = os.environ.get("FIREBASE_SA", "").strip()
    if not sa:
        print("FIREBASE_SA absent : rien à faire.")
        return 0
    from google.auth.transport.requests import AuthorizedSession
    from google.cloud import firestore
    from google.oauth2 import service_account

    info = json.loads(sa)
    cred = service_account.Credentials.from_service_account_info(info)
    db = firestore.Client(project=info["project_id"], credentials=cred)
    scoped = cred.with_scopes(["https://www.googleapis.com/auth/firebase.messaging"])
    sess = AuthorizedSession(scoped)

    path = sys.argv[1] if len(sys.argv) > 1 else "players.json"
    pj = json.load(open(path, encoding="utf-8"))

    def doc(p):
        d = db.document(p).get()
        return d.to_dict() if d.exists else {}

    sref = db.document("pushstate/main")
    state = doc("pushstate/main")
    last = state.get("lastLog") or dt.datetime.now(dt.timezone.utc).isoformat()
    data = {
        "players": pj["players"], "locks": pj.get("locks") or {},
        "cfg": doc("config/main"), "ov": doc("overrides/main"), "sd": doc("config/season_data"),
        "teams": {d.id: d.to_dict() for d in db.collection("teams").stream()},
        "rosters": {d.id: d.to_dict() for d in db.collection("rosters").stream()},
        "trades": [dict(d.to_dict(), id=d.id) for d in db.collection("trades").where("status", "==", "pending").stream()],
        "log": [dict(d.to_dict(), id=d.id) for d in db.collection("log").where("at", ">", last).stream()],
        "drafts": {d.id: d.to_dict() for d in db.collection("draft").stream()},
        "subs": {d.id: d.to_dict() for d in db.collection("push").stream()},
    }
    now = dt.datetime.now(dt.timezone.utc)
    msgs, new_state = compute(now, state, data)
    if os.environ.get("NOTIF_TEST") == "1":
        for uid, sub in data["subs"].items():
            if sub.get("tokens"):
                msgs.append({"key": "test", "uid": uid, "title": "🔔 Test des notifications", "body": "Si tu lis ceci, l'envoi fonctionne.", "link": SITE})
    n_tok = sum(1 for v in data["subs"].values() if v.get("tokens"))
    print("Abonnés : %d document(s), %d avec au moins un appareil ; équipes réclamées : %d ; joueurs suivis : %d, blessés : %d." % (
        len(data["subs"]), n_tok, sum(1 for v in data["teams"].values() if v.get("ownerId")), len(new_state["inj"]), sum(1 for v in new_state["inj"].values() if v)))
    for uid, sub in data["subs"].items():
        off = [k for k, v in (sub.get("prefs") or {}).items() if v is False]
        print("Abonné %s… : %d appareil(s), langue %s, options désactivées : %s" % (uid[:6], len(sub.get("tokens") or []), sub.get("lang"), off or "aucune"))
    for line in DIAG:
        print(line)
    sent = bad = 0
    for m in msgs:
        sub = data["subs"].get(m["uid"]) or {}
        for tok in list(sub.get("tokens") or []):
            code, txt = fcm_send(sess, info["project_id"], tok, m)
            if code == 200:
                sent += 1
            elif code in (400, 404) and ("UNREGISTERED" in txt or "INVALID_ARGUMENT" in txt or "NOT_FOUND" in txt):
                bad += 1
                db.document("push/" + m["uid"]).update({"tokens": firestore.ArrayRemove([tok])})
            else:
                print("Échec FCM", code, txt[:200])
    sref.set(new_state)
    print("Notifications : %d message(s), %d envoi(s), %d jeton(s) retiré(s)." % (len(msgs), sent, bad))
    return 0


if __name__ == "__main__":
    sys.exit(main())
