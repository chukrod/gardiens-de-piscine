/* Simulation fin de saison -> début de saison avec le vrai code du site et un Firestore factice (aucune donnée réelle touchée).
   node tests/saison.test.js */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { charge } from './charge.js';
const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const c = charge(['01-base', '02-langue', '03-utilitaires', '04-coeur', '05-regles', '10-demarrage', '11-saison']);
/* fonctions de 13-admin.js dont dépend le code testé (le fichier lance init() au chargement : on n'en prend que ces fonctions) */
for (const nom of ['torOff', 'lockAt']) { const src = fs.readFileSync(path.join(racine, 'js/13-admin.js'), 'utf8'); let i = src.indexOf('function ' + nom + '('), d = 0, k = src.indexOf('{', i); for (; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) break; } vm.runInContext(src.slice(i, k + 1), c); }
const J = (x) => JSON.parse(JSON.stringify(x));
let ok = 0;
const t = (nom, f) => { try { f(); ok++; console.log('  ✓', nom); } catch (e) { console.error('  ✗', nom, '\n     ', e.message); process.exitCode = 1; } };

/* ---- Firestore factice ---- */
const store = new Map(); const logs = [];
function setIn(o, dotted, v) { const k = dotted.split('.'); let x = o; k.slice(0, -1).forEach(s => { x = x[s] = x[s] || {}; }); x[k[k.length - 1]] = v; }
c.db = {
  doc: (p) => ({
    get: async () => ({ exists: store.has(p), data: () => J(store.get(p)) }),
    set: async (d, o) => { store.set(p, o && o.merge ? Object.assign({}, store.get(p) || {}, J(d)) : J(d)); },
    update: async (patch) => { const d = J(store.get(p) || {}); Object.keys(patch).forEach(k => setIn(d, k, J(patch[k]))); store.set(p, d); },
  }),
  collection: () => ({ add: async (d) => { logs.push(J(d)); } }),
};
c.logTx = async (kind, tid, text, extra) => { logs.push(Object.assign({ kind, tid, text }, extra || {})); };
function sync() { /* ce que font les abonnements du site après chaque écriture */
  c.S.rosters = new Map(); c.S.rx = new Map();
  for (const [p, d] of store) {
    if (p.startsWith('rosters/')) { const id = p.slice(8); c.S.rosters.set(id, d.ids || []); c.S.rx.set(id, J(d)); }
    if (p.startsWith('teams/')) c.S.teams.set(p.slice(6), J(d));
  }
  if (store.has('picks/main')) c.S.picks = Object.assign({ o: {}, n: {} }, J(store.get('picks/main')));
  if (store.has('config/main')) { c.S.cfg = Object.assign({}, c.S.cfg, J(store.get('config/main'))); c.buildWeeks(c.S.cfg.seasonStart, c.S.cfg.seasonEnd); }
  if (store.has('config/archive')) c.S.archive = { seasons: J(store.get('config/archive')).seasons };
}

/* ---- 2 équipes réelles, un échange 1 pour 1 ---- */
const pj = JSON.parse(fs.readFileSync(path.join(racine, 'players.json'), 'utf8'));
const imp = JSON.parse(fs.readFileSync(path.join(racine, 'teams_import.json'), 'utf8'));
c.S.catalog = new Map(pj.players.map(p => [p.id, { id: p.id, n: p.n, t: p.t, pos: p.pos, s: p.s, pts: p.pts, gp: p.gp || 0, g: p.g, a: p.a, nhl: p.nhl }]));
c.S.meta = { season: '2026-27', updated: new Date().toISOString() };
c.S.cfg = Object.assign({}, c.DEF, { season: '2026-27', keepers: 8, seasonStart: '2026-10-07', seasonEnd: '2027-04-17' });
c.buildWeeks(c.S.cfg.seasonStart, c.S.cfg.seasonEnd);
c.S.ov = { cap: {}, sal: {}, col: {} }; c.S.teams = new Map(); c.S.picks = { o: {}, n: {} };
const cur = c.wkNow();
function monte() {
  store.clear(); logs.length = 0;
  imp.teams.slice(0, 2).forEach(tm => {
    const ids = tm.p.filter(p => c.S.catalog.has(p.id)).map(p => p.id), p0 = {};
    ids.forEach(i => { p0[i] = c.S.catalog.get(i).pts; });
    const act = tm.p.filter(p => p.a && c.S.catalog.has(p.id)).map(p => p.id);
    store.set('teams/' + tm.tid, { name: tm.name, manager: 'x', keepers: [] });
    store.set('rosters/' + tm.tid, { ids, act, bank: 100, bk: { F: 60, D: 30, G: 10 }, p0, ws: Object.assign({}, p0), cw: '', cn: 0, dr: 0, fx: 1, f2: 1, wk: cur, plan: {}, rt: {}, hold: {}, ext: {}, lh: {} });
  });
  sync();
}
monte();
c.tradeLine = () => ''; c.popup = () => {};
const [A, B] = [...c.S.teams.keys()];
const grp = (tid, g) => c.rxd(tid).act.map(i => c.S.catalog.get(i)).filter(p => c.grpOf(p) === g).map(p => p.id);
const jA = grp(A, 'F')[0], jB = grp(B, 'F')[0];
function gagne(id, n) { c.S.catalog.get(id).pts += n; }
const trade = () => c.applyTrade({ from: A, to: B, give: [jA], get: [jB], swap: true });

console.log('Échange AVANT le verrou (premier match du lundi)');
c.S.locks = { [cur]: new Date(Date.now() + 3600e3).toISOString() };
await trade(); sync();
t('pas de « hold » ni de « ext » : l\'échange compte tout de suite', () => [A, B].forEach(i => { assert.equal(Object.keys(c.rxd(i).hold).length, 0); assert.equal(Object.keys(c.rxd(i).ext).length, 0); }));
t('chaque joueur prend la place de l\'autre dans l\'alignement actif', () => { assert.ok(c.rxd(A).act.includes(jB)); assert.ok(c.rxd(B).act.includes(jA)); assert.ok(!c.rxd(A).act.includes(jA)); });
const avA = c.teamStat(A).pts, avB = c.teamStat(B).pts;
gagne(jA, 3); gagne(jB, 1); /* matchs du lundi soir */
t('les points après l\'échange vont à la nouvelle équipe seulement (A +1, B +3)', () => { assert.ok(Math.abs(c.teamStat(A).pts - avA - 1) < 1e-9, 'A'); assert.ok(Math.abs(c.teamStat(B).pts - avB - 3) < 1e-9, 'B'); });

console.log('Échange APRÈS le verrou');
monte(); const A2 = A, B2 = B;
c.S.locks = { [cur]: new Date(Date.now() - 3600e3).toISOString() };
await trade(); sync();
t('ancien comportement : le joueur reste à son ancienne équipe jusqu\'au lundi', () => { assert.ok(c.rxd(A2).ext[jA]); assert.ok(c.rxd(B2).hold[jA]); });
const ap = c.teamStat(A2).pts, bp = c.teamStat(B2).pts;
gagne(jA, 3); gagne(jB, 1);
t('points après l\'échange : A garde ceux de son ancien joueur (+3), B ceux du sien (+1)', () => { assert.ok(Math.abs(c.teamStat(A2).pts - ap - 3) < 1e-9); assert.ok(Math.abs(c.teamStat(B2).pts - bp - 1) < 1e-9); });

console.log('Cas de la semaine du 14 décembre : verrou à 14 h le lundi, échange fait à 13 h 35');
monte();
c.S.locks = { [cur]: '2026-12-14T19:00:00Z' };
t('lockAt lit le verrou de la semaine', () => assert.equal(c.lockAt(cur), Date.parse(c.S.locks[cur])));
t('sans verrou connu : lundi 19 h de l\'Est', () => { c.S.locks = {}; const d = new Date(c.lockAt('2026-12-14')); assert.equal(d.toISOString(), '2026-12-15T00:00:00.000Z'); });
console.log(ok + ' tests réussis');
