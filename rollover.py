#!/usr/bin/env python3
"""Changement de semaine du pool, fait par le robot (lundi 6 h, heure de Toronto).

Reprend exactement ce que le site faisait lui-même quand un gérant ouvrait la page après le
changement de semaine (fonction rollover() de index.html) :
  - encaisse dans la banque de chaque équipe les points gagnés par ses joueurs actifs,
  - garde l'historique de la semaine terminée (alignement + points par joueur),
  - installe l'alignement prévu pour la nouvelle semaine (s'il est légal),
  - remet à zéro les points de départ (p0, ws), les points différés d'échange (hold/ext),
  - note la base de points de chaque équipe pour la semaine (picks/wk_<lundi>).
Idempotent : une équipe déjà passée à la nouvelle semaine (wk == lundi) est laissée telle quelle.

Utilisation : FIREBASE_SA='{...clé de compte de service...}' python3 rollover.py players.json
Sans la variable FIREBASE_SA, le script ne fait rien (le site garde son filet de sécurité).
"""
import datetime as dt
import json
import math
import os
import sys
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Toronto")
LIM = {"F": 10, "D": 4, "G": 1}


def jsround(x):
    """Math.round de JavaScript (arrondi de .5 vers le haut)."""
    return math.floor(x + 0.5)


def grp(p):
    pos = (p or {}).get("pos")
    return "D" if pos == "D" else "G" if pos == "G" else "F"


def build_weeks(start, end):
    d = dt.date.fromisoformat(start)
    e = dt.date.fromisoformat(end)
    out = [start]
    d += dt.timedelta(days=1)
    while d.weekday() != 0:  # lundi
        d += dt.timedelta(days=1)
    while d <= e:
        out.append(d.isoformat())
        d += dt.timedelta(days=7)
    return out


def week_now(weeks, today):
    w = weeks[0]
    for x in weeks:
        if x <= today:
            w = x
    return w


class Ctx:
    def __init__(self, players, cfg, ov, sd, season):
        self.cat = {p["id"]: p for p in players}
        self.cfg = cfg
        self.ov = ov or {}
        self.sd = sd or {}
        self.season = season

    def sal(self, pid):
        p = self.cat.get(pid)
        if not p:
            return 0.0
        v = (self.ov.get("sal") or {}).get(pid)
        if v is not None:
            return float(v)
        v = (self.sd.get("sal") or {}).get(pid)
        if v is not None:
            return float(v)
        return float(p.get("s") or 0)

    def cap(self, tid):
        v = (self.ov.get("cap") or {}).get(tid)
        return float(v) if v is not None else float(self.cfg.get("cap", 104))

    def sal_of(self, tid, ids, rt):
        s = sum(self.sal(i) for i in ids)
        for e in (rt or {}).get("o", []):
            if e.get("y") == self.season:
                s += e["a"]
        for e in (rt or {}).get("i", []):
            if e.get("y") == self.season and e["p"] in ids:
                s -= e["a"]
        return s

    def illegal(self, tid, lst, rt):
        c = {"F": 0, "D": 0, "G": 0}
        for i in lst:
            c[grp(self.cat.get(i))] += 1
        if any(c[k] > LIM[k] for k in c):
            return True
        return self.sal_of(tid, lst, rt) > self.cap(tid) + 1e-6


def roll_team(tid, r, cur, ctx):
    """Renvoie le nouveau document d'alignement, ou None s'il n'y a rien à faire."""
    if r.get("wk") == cur:
        return None
    if not (r.get("fx") and r.get("f2") and r.get("bk")):
        return None  # ancien format : on laisse le site s'en charger
    ids = list(r.get("ids") or [])
    act = list(r.get("act") or [])
    act_in = [i for i in act if i in ids]
    p0 = r.get("p0") or {}
    hold = r.get("hold") or {}
    ext = r.get("ext") or {}
    ws = r.get("ws") or {}
    rt = r.get("rt") or {"o": [], "i": []}
    cat = ctx.cat

    def gain(i):
        p = cat.get(i)
        if not p or hold.get(i):
            return 0
        b = p0.get(i)
        return p["pts"] - (p["pts"] if b is None else b)

    bk = {k: float(r["bk"].get(k, 0) or 0) for k in "FDG"}
    for i in act_in:
        bk[grp(cat.get(i))] += gain(i)
    for i, e in ext.items():
        p = cat.get(i)
        if p:
            bk[grp(p)] += p["pts"] - float(e.get("p0") or 0)

    # historique de la semaine qui se termine
    lh = dict(r.get("lh") or {})
    if r.get("wk") and ws:
        pp, xx = {}, {}
        for i in ids:
            p = cat.get(i)
            w0 = ws.get(i)
            if p and w0 is not None:
                pp[i] = 0 if hold.get(i) else jsround((p["pts"] - w0) * 10) / 10
        for i, e in ext.items():
            p = cat.get(i)
            if p:
                xx[i] = jsround((p["pts"] - float(e.get("p0") or 0)) * 10) / 10
        lh[r["wk"]] = {"a": act_in, "p": pp, "x": xx}

    # alignement de la nouvelle semaine
    plan = r.get("plan") or {}
    na = act
    if cur in plan:
        cand = [i for i in plan[cur] if i in ids]
        na = cand
        if cand != act and ctx.illegal(tid, cand, rt):
            na = act
    na = [i for i in na if i in ids]

    bkr = {k: jsround(bk[k] * 100) / 100 for k in "FDG"}
    new = dict(r)
    new.update({
        "ids": ids,
        "act": na,
        "bank": jsround((bkr["F"] + bkr["D"] + bkr["G"]) * 100) / 100,
        "bk": bkr,
        "p0": {i: (cat[i]["pts"] if i in cat else 0) for i in ids},
        "cw": cur,
        "cn": 0,
        "dr": r.get("dr") or 0,
        "fx": 1,
        "f2": 1,
        "wk": cur,
        "plan": {w: [i for i in v if i in ids] for w, v in plan.items() if w >= cur},
        "rt": rt,
        "ws": {i: (cat[i]["pts"] if i in cat else 0) for i in ids},
        "lh": lh,
        "hold": {},
        "ext": {},
    })
    return new


def team_points(r, ctx):
    """Points totaux de l'équipe (banque + gains des actifs) pour la base de la semaine."""
    ids = r.get("ids") or []
    act = [i for i in (r.get("act") or []) if i in ids]
    p0 = r.get("p0") or {}
    hold = r.get("hold") or {}
    t = sum(float(v) for v in (r.get("bk") or {}).values())
    for i in act:
        p = ctx.cat.get(i)
        if p and not hold.get(i):
            b = p0.get(i)
            t += p["pts"] - (p["pts"] if b is None else b)
    return t


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "players.json"
    sa = os.environ.get("FIREBASE_SA", "").strip()
    if not sa:
        print("FIREBASE_SA absent : changement de semaine laissé au site.")
        return 0
    from google.cloud import firestore  # noqa: E402
    from google.oauth2 import service_account  # noqa: E402

    info = json.loads(sa)
    cred = service_account.Credentials.from_service_account_info(info)
    db = firestore.Client(project=info["project_id"], credentials=cred)

    data = json.load(open(path, encoding="utf-8"))
    cfgd = db.document("config/main").get()
    cfg = cfgd.to_dict() if cfgd.exists else {}
    season = cfg.get("season") or "2026-27"
    if data.get("season") and data["season"] != season:
        print("Saison de la LNH différente de celle du pool : rien à faire.")
        return 0
    weeks = build_weeks(cfg.get("seasonStart", "2026-09-29"), cfg.get("seasonEnd", "2027-04-16"))
    now = dt.datetime.now(TZ)
    cur = week_now(weeks, now.date().isoformat())
    t0 = dt.datetime.fromisoformat(cur + "T06:00:00").replace(tzinfo=TZ)
    if now < t0:
        print("Avant lundi 6 h (Toronto) : on attend.")
        return 0
    upd = dt.datetime.fromisoformat(data["updated"])
    if upd < t0:
        print("Données pas encore mises à jour depuis 6 h : on attend.")
        return 0

    ovd = db.document("overrides/main").get()
    sdd = db.document("config/season_data").get()
    ctx = Ctx(data["players"], cfg, ovd.to_dict() if ovd.exists else {}, sdd.to_dict() if sdd.exists else {}, season)

    teams = {d.id for d in db.collection("teams").stream()}
    n = 0
    for d in db.collection("rosters").stream():
        if d.id not in teams:
            continue
        ref = d.reference
        tr = db.transaction()

        @firestore.transactional
        def run(tx, ref=ref, tid=d.id):
            snap = ref.get(transaction=tx)
            new = roll_team(tid, snap.to_dict() or {}, cur, ctx)
            if new is None:
                return False
            tx.set(ref, new)
            return True

        if run(tr):
            n += 1
            print("Équipe", d.id, "passée à la semaine", cur)

    # base de points de la semaine (même document que celui écrit par le site)
    wref = db.document("picks/wk_" + cur)
    if not wref.get().exists:
        pts = {}
        for d in db.collection("rosters").stream():
            if d.id in teams:
                pts[d.id] = jsround(team_points(d.to_dict() or {}, ctx) * 10) / 10
        if pts:
            wref.set({"w": cur, "pts": pts, "at": dt.datetime.now(dt.timezone.utc).isoformat()})
            print("Base de la semaine", cur, "enregistrée.")
    print(n, "équipe(s) mise(s) à jour.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
