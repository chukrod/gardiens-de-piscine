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
for (const nom of ['torOff']) { const m = new RegExp('^function ' + nom + '\\([^\\n]*', 'm').exec(fs.readFileSync(path.join(racine, 'js/13-admin.js'), 'utf8')); vm.runInContext(m[0], c); }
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

/* ---- données réelles : joueurs du robot + 4 équipes de l'import ---- */
const pj = JSON.parse(fs.readFileSync(path.join(racine, 'players.json'), 'utf8'));
const imp = JSON.parse(fs.readFileSync(path.join(racine, 'teams_import.json'), 'utf8'));
c.S.catalog = new Map(pj.players.map(p => [p.id, { id: p.id, n: p.n, t: p.t, pos: p.pos, s: p.s, pts: p.pts, gp: p.gp || 0, g: p.g, a: p.a, nhl: p.nhl }]));
c.S.meta = { season: '2026-27', updated: new Date().toISOString() };
c.S.cfg = Object.assign({}, c.DEF, { season: '2026-27', keepers: 8 });
c.buildWeeks(c.S.cfg.seasonStart, c.S.cfg.seasonEnd);
c.S.ov = { cap: {}, sal: {}, col: {} };
c.S.archive = { seasons: [] };
c.S.teams = new Map();
const equipes = imp.teams.slice(0, 4);
c.S.picks = { o: {}, n: {} };
equipes.forEach(tm => {
  const ids = tm.p.filter(p => c.S.catalog.has(p.id)).map(p => p.id);
  c.S.teams.set(tm.tid, { name: tm.name, manager: 'Gérant ' + tm.name, keepers: ids.slice(0, 8) });
  store.set('teams/' + tm.tid, { name: tm.name, manager: 'Gérant ' + tm.name, keepers: ids.slice(0, 8) });
  const act = tm.p.filter(p => p.a && c.S.catalog.has(p.id)).map(p => p.id), p0 = {};
  tm.p.forEach(p => { p0[p.id] = p.p0; });
  store.set('rosters/' + tm.tid, { ids, act, bank: 160, bk: { F: 100, D: 40, G: 20 }, p0, cw: '', cn: 0, dr: 1, fx: 1, f2: 1, wk: '', plan: {}, rt: {}, hold: {}, ext: {}, ws: {}, lh: {} });
  for (let y of [2027, 2028]) for (let r = 1; r <= 11; r++) c.S.picks.o[`y${y}_r${r}_${tm.tid}`] = tm.tid;
  c.S.picks.n[tm.tid] = tm.name;
});
const [eA, eB] = Object.keys(c.S.picks.n);
c.S.picks.o[`y2028_r1_${eA}`] = eB; c.S.picks.o[`y2028_r3_${eB}`] = eA; /* échanges faits pendant la saison 2026-27 */
store.set('picks/main', J(c.S.picks));
sync();
const ids = [...c.S.teams.keys()];
const avant = Object.fromEntries(ids.map(i => [i, c.teamStat(i)]));

console.log('Fin de saison 2026-27');
t('chaque équipe a des points avant la libération', () => ids.forEach(i => assert.ok(avant[i].pts > 100, i)));
t('keepers : 8 par équipe, aucun trou', () => assert.equal(c.keeperGaps().length, 0));
let totalLibere = 0;
await c.releaseNonKeepers().then(n => { totalLibere = n; }); sync();
t('libération : il ne reste que les 8 keepers par équipe', () => ids.forEach(i => { assert.equal(c.S.rosters.get(i).length, 8); c.keepersOf(i).forEach(k => assert.ok(c.S.rosters.get(i).includes(k))); }));
t('libération : des joueurs ont bien été libérés', () => assert.ok(totalLibere > 0));
t('libération : alignement actif ⊆ keepers', () => ids.forEach(i => c.S.rx.get(i).act.forEach(a => assert.ok(c.S.rosters.get(i).includes(a)))));
t('libération : les points de la saison ne disparaissent pas (classement final intact)', () => ids.forEach(i => assert.ok(Math.abs(c.teamStat(i).pts - avant[i].pts) < 0.06, `${i} : ${avant[i].pts} -> ${c.teamStat(i).pts}`)));
t('libération : journalisée', () => assert.ok(logs.some(l => l.kind === 'release')));
const finaux = Object.fromEntries(ids.map(i => [i, c.teamStat(i).pts]));

console.log('Nouvelle saison 2027-28');
const dt = { start: '2027-10-07', end: '2028-04-15', deadline: '2028-03-03', keeper: '2028-08-15' };
c.S.meta.season = '2027-28'; /* le robot détecte la nouvelle saison LNH et remet tous les compteurs à zéro */
c.S.catalog.forEach(p => { p.pts = 0; p.gp = 0; p.g = 0; p.a = 0; });
t('« Nouvelle saison » possible : la saison du robot a changé', () => assert.ok(c.S.meta.season !== c.seasonLabel()));
t('points gelés (classement final conservé) tant que le commissaire ne démarre pas la saison du pool', () => ids.forEach(i => { assert.ok(c.seasonPending()); assert.ok(Math.abs(c.teamStat(i).pts - finaux[i]) < 0.06, i + ' : ' + c.teamStat(i).pts + ' au lieu de ' + finaux[i]); }));
await c.startSeason(c.nextSeasonLabel('2026-27'), dt); sync();
t('saison suivante calculée : 2027-28', () => assert.equal(c.nextSeasonLabel('2026-27'), '2027-28'));
t('config : saison, dates, date limite des keepers', () => { assert.equal(c.S.cfg.season, '2027-28'); assert.equal(c.S.cfg.seasonStart, '2027-10-07'); assert.ok(c.S.cfg.keeperDeadline.startsWith('2028-08-15')); assert.equal(c.S.cfg.keeperReleased, null); });
t('archive : 1 saison, classement final avec les bons points', () => {
  const a = c.S.archive.seasons; assert.equal(a.length, 1); assert.equal(a[0].label, '2026-27'); assert.equal(a[0].rows.length, ids.length);
  ids.forEach(i => { const row = a[0].rows.find(r => r.n === c.S.teams.get(i).name); assert.ok(Math.abs(row.pts - Math.round(finaux[i] * 10) / 10) < 0.06, i); });
  assert.deepEqual(a[0].rows.map(r => r.pts), a[0].rows.map(r => r.pts).sort((x, y) => y - x)); });
t('équipes : points et libérations remis à zéro, joueurs gardés conservés', () => ids.forEach(i => { const r = c.S.rx.get(i); assert.equal(r.bank, 0); assert.deepEqual(r.bk, { F: 0, D: 0, G: 0 }); assert.equal(r.dr, 0); assert.equal(r.ids.length, 8); }));
t('points remis à zéro pour la nouvelle saison', () => { ids.forEach(i => assert.equal(c.teamStat(i).pts, 0)); });
t('choix de repêchage des 2 années suivantes créés pour chaque équipe', () => ids.forEach(i => { for (const y of [2028, 2029]) for (const r of [1, 11]) assert.ok(c.S.picks.o[`y${y}_r${r}_${i}`], `y${y}_r${r}_${i} manquant`); }));
t('choix de 2028 échangés avant la nouvelle saison : le nouveau propriétaire est conservé', () => { assert.equal(c.S.picks.o[`y2028_r1_${eA}`], eB); assert.equal(c.S.picks.o[`y2028_r3_${eB}`], eA); });
t('choix de 2028 non échangés : propriétaire d\'origine', () => assert.equal(c.S.picks.o[`y2028_r2_${eA}`], eA));
t('choix de 2029 (nouvelle année) : créés au propriétaire d\'origine, y compris pour les rondes dont le 2028 a été échangé', () => { assert.equal(c.S.picks.o[`y2029_r1_${eA}`], eA); assert.equal(c.S.picks.o[`y2029_r3_${eB}`], eB); });
t('journal : nouvelle saison enregistrée', () => assert.ok(logs.some(l => l.kind === 'season')));

console.log('Début de saison 2027-28 : le robot remet les joueurs à zéro');
t('départ : tout le monde à 0', () => ids.forEach(i => assert.equal(c.teamStat(i).pts, 0)));
const k = c.S.rosters.get(ids[0]); const [a, b] = k;
c.S.catalog.get(a).pts = 7; c.S.catalog.get(b).pts = 5.5;
t('les points de la nouvelle saison comptent pour les joueurs actifs', () => { const r = c.S.rx.get(ids[0]); const attendu = [a, b].filter(x => r.act.includes(x)).reduce((s, x) => s + c.S.catalog.get(x).pts, 0); assert.ok(Math.abs(c.teamStat(ids[0]).pts - attendu) < 1e-9); });
t('calendrier des semaines recalculé à partir de la nouvelle date de début', () => { assert.equal(c.WEEKS[0], '2027-10-07'); assert.ok(c.WEEKS.length >= 28); });
t('les semaines et choix de l\'ancienne saison ne gênent pas (2e saison)', () => assert.equal(JSON.stringify(c.pickYears('2027-28')), '[2028,2029]'));
console.log(ok + ' tests réussis');
