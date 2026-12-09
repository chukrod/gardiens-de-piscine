/* charge les fichiers js/ du site dans un contexte Node, avec un faux navigateur minimal */
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export function charge(fichiers = ['01-base', '02-langue', '03-utilitaires', '04-coeur', '05-regles']) {
  const els = {};
  const el = () => new Proxy(function () {}, { get: (t, k) => k === 'style' || k === 'classList' || k === 'dataset' ? el() : (k === Symbol.toPrimitive ? () => '' : el()), apply: () => el(), set: () => true });
  const ctx = {
    console, Date, Math, JSON, Intl, Object, Array, Map, Set, Promise, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    document: { getElementById: () => el(), querySelector: () => el(), querySelectorAll: () => [], createElement: () => el(), addEventListener() {}, documentElement: el(), body: el() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { language: 'fr-CA' }, location: { hash: '', search: '' }, addEventListener() {}, fetch: () => Promise.reject(new Error('hors ligne')),
    firebase: undefined, db: undefined,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of fichiers) vm.runInContext(fs.readFileSync(path.join(racine, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  return ctx;
}
