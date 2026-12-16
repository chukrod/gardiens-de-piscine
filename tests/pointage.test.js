/* Pointage configurable : node tests/pointage.test.js */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = fs.readFileSync(path.join(racine, 'js/07-joueur.js'), 'utf8');
const c = vm.createContext({ S: { meta: { sc: null } } });
function extrait(debut) { const i = src.indexOf(debut); assert.ok(i >= 0, debut); let d = 0, k = src.indexOf('{', i); for (; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) break; } return src.slice(i, k + 1); }
vm.runInContext('var SCD={goal:1,assist:1,gGoal:1,gAssist:1,win:1.5,otWin:1,so:3,hat:0};', c);
['function SC(', 'function otW(', 'function skPts(', 'function gkPts(', 'function r2(', 'function pFPts('].forEach(f => vm.runInContext(extrait(f), c));
let ok = 0; const t = (n, f) => { try { f(); ok++; console.log('  ✓', n); } catch (e) { console.error('  ✗', n, '\n     ', e.message); process.exitCode = 1; } };
const sk = { pos: 'C' }, gk = { pos: 'G' };
t('par défaut (comme Fantrax) : patineur 1 pt par but et par passe, pas de bonus de chapeau', () => { assert.equal(c.pFPts(sk, ['d', 'x', 'H', 3, 1, 4]), 4); assert.equal(c.pFPts(sk, ['d', 'x', 'H', 0, 2, 2]), 2); });
t('par défaut : gardien victoire 1,5 ; en prolongation 1 ; blanchissage +3', () => { assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'W', 20, 0, 1, 1, '60:00', 0, 0]), 4.5); assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'WO', 20, 2, 0.9, 0, '65:00', 0, 0]), 1); assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'L', 20, 2, 0.9, 0, '60:00', 0, 0]), 0); });
t('gardien : but et passe comptent 1 pt par défaut', () => assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'W', 20, 0, 1, 0, '60:00', 1, 1]), 3.5));
c.S.meta.sc = { goal: 2, assist: 0.5, hat: 3, gGoal: 4, gAssist: 2, win: 2, otWin: 0.5, so: 5 };
t('pointage du commissaire : patineur 3 buts + 1 passe + chapeau = 6 + 0,5 + 3', () => assert.equal(c.pFPts(sk, ['d', 'x', 'H', 3, 1, 4]), 9.5));
t('pointage du commissaire : gardien victoire 2, prolongation 0,5, blanchissage 5', () => { assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'W', 20, 0, 1, 1, '60:00', 0, 0]), 7); assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'WO', 20, 2, 0.9, 0, '65:00', 0, 0]), 0.5); });
t('valeur manquante dans le fichier : valeur par défaut', () => { c.S.meta.sc = { otWin: 0.75 }; assert.equal(c.pFPts(gk, ['d', 'x', 'H', 'WO', 20, 2, 0.9, 0, '65:00', 0, 0]), 0.75); assert.equal(c.pFPts(sk, ['d', 'x', 'H', 1, 1, 2]), 2); });
console.log(ok + ' tests réussis');
