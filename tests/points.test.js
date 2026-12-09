/* tests du calcul des points : node tests/points.test.js */
import assert from 'node:assert/strict';
import { charge } from './charge.js';
const c = charge(['01-base', '02-langue', '03-utilitaires', '04-coeur', '05-regles', '11-saison']);
let ok = 0;
const t = (nom, f) => { try { f(); ok++; console.log('  ✓', nom); } catch (e) { console.error('  ✗', nom, '\n   ', e.message); process.exitCode = 1; } };
const P = (id, pos, pts, s = 1) => ({ id, n: id, pos, pts, s, t: 'TOR' });
function monde(joueurs, roster, tid = 'eq1') {
  c.S.cfg.season = '2026-27'; c.S.meta.season = '2026-27';
  c.S.catalog = new Map(joueurs.map(p => [p.id, p]));
  c.S.rx = new Map([[tid, roster]]);
  c.S.ov = { cap: {}, sal: {}, col: {} };
}
const base = { ids: ['a', 'b', 'd', 'g'], act: ['a', 'b', 'd', 'g'], bank: 0, p0: { a: 10, b: 20, d: 5, g: 8 }, bk: { F: 100, D: 40, G: 20 }, fx: true, f2: true, plan: {}, rt: {}, hold: {}, ext: {} };
const J = () => [P('a', 'C', 14), P('b', 'LW', 27), P('d', 'D', 9), P('g', 'G', 12)];

console.log('Points d\'une équipe');
t('banque + gains des joueurs actifs', () => {
  monde(J(), { ...base });
  const s = c.teamStat('eq1');
  assert.equal(s.pts, 160 + (4 + 7 + 4 + 4));
  assert.deepEqual({ ...s.grp }, { F: 111, D: 44, G: 24 });
  assert.equal(s.gain, 19);
});
t('joueur sur le banc : ses points ne comptent pas', () => {
  monde(J(), { ...base, act: ['a', 'd', 'g'] });
  assert.equal(c.teamStat('eq1').pts, 160 + 4 + 4 + 4);
});
t('joueur en attente (hold, échangé) : 0 point', () => {
  monde(J(), { ...base, hold: { b: '2026-12-14' } });
  assert.equal(c.teamStat('eq1').pts, 160 + 4 + 4 + 4);
});
t('gains différés (ext) comptent pour l\'ancienne équipe', () => {
  monde([...J(), P('x', 'D', 15)], { ...base, ids: ['a', 'b', 'd', 'g'], act: ['a', 'b', 'd', 'g'], ext: { x: { p0: 10, w: '2026-12-07' } } });
  const s = c.teamStat('eq1');
  assert.equal(s.pts, 160 + 19 + 5);
  assert.equal(s.grp.D, 40 + 4 + 5);
});
t('saison en attente de bascule : aucun gain', () => {
  monde(J(), { ...base });
  c.S.meta.season = '2025-26';
  assert.equal(c.teamStat('eq1').pts, 160);
});
t('sans bk : répartition de la banque selon les points de départ', () => {
  monde(J(), { ...base, bk: null, bank: 160 });
  const b = c.bkOf(c.rxd('eq1'));
  assert.ok(Math.abs(b.F + b.D + b.G - 160) < 1e-9);
});

console.log('Points de la semaine');
t('base de semaine (WB) : total − base', () => {
  monde(J(), { ...base });
  c.WEEKS.length = 0; c.WEEKS.push('2026-11-30');
  const d = new Date(); const lundi = c.wkNow();
  c.WB[lundi] = { eq1: 150 };
  assert.equal(c.weekPts('eq1', c.teamStat('eq1')), 179 - 150);
});
t('jamais négatif', () => {
  monde(J(), { ...base });
  c.WB[c.wkNow()] = { eq1: 999 };
  assert.equal(c.weekPts('eq1', c.teamStat('eq1')), 0);
});

console.log('Alignement');
t('trop d\'attaquants actifs refusé', () => {
  const fw = Array.from({ length: 11 }, (_, i) => P('f' + i, 'C', 0));
  monde(fw, { ...base, ids: fw.map(p => p.id), act: [], p0: {} });
  assert.match(c.lineupIllegal(fw.map(p => p.id), 'eq1') || '', /Trop de joueurs/);
});
t('alignement légal accepté', () => {
  monde(J(), { ...base });
  assert.ok(!c.lineupIllegal(['a', 'b', 'd', 'g'], 'eq1'));
});

console.log(ok + ' tests réussis');
