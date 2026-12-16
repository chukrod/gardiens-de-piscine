// Tests des règles de sécurité Firestore (émulateur). Lancer : firebase emulators:exec --only firestore "node regles.test.js"
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, updateDoc, deleteDoc, getDoc, addDoc, collection } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'pool-test',
  firestore: { rules: readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
const ctx = (uid, email = uid + '@x.com', verified = true) => env.authenticatedContext(uid, { email, email_verified: verified });
const adm = ctx('adm', 'charlesrodrigue@live.ca');
const anna = ctx('anna'), bob = ctx('bob'), carl = ctx('carl'), nover = ctx('nover', 'n@x.com', false);
const anon = env.unauthenticatedContext();
const dan = ctx('dan'), eve = ctx('eve'), fay = ctx('fay');
const chef2 = ctx('chef2', 'Chef2@X.com'), nouveau = ctx('nouveau', 'nouveau@x.com');

await env.withSecurityRulesDisabled(async (c) => {
  const d = c.firestore();
  await setDoc(doc(d, 'teams/TA'), { name: 'A', ownerId: 'anna' });
  await setDoc(doc(d, 'teams/TB'), { name: 'B', ownerId: 'bob' });
  await setDoc(doc(d, 'teams/TL'), { name: 'Libre', ownerId: null });
  await setDoc(doc(d, 'rosters/TA'), { ids: ['a1'], act: ['a1'] });
  await setDoc(doc(d, 'rosters/TB'), { ids: ['b1'], act: ['b1'] });
  await setDoc(doc(d, 'trades/T1'), { from: 'TA', to: 'TB', status: 'pending', give: [], get: [] });
  await setDoc(doc(d, 'trades/T2'), { from: 'TA', to: 'TB', status: 'done', give: [], get: [] });
  await setDoc(doc(d, 'picks/main'), { o: {}, n: {} });
  await setDoc(doc(d, 'config/main'), { cap: 104 });
  await setDoc(doc(d, 'config/commissaires'), { emails: ['charlesrodrigue@live.ca', 'chef2@x.com'] });
});

let ok = 0, ko = 0;
async function t(nom, p) { try { await p; ok++; console.log('OK  ', nom); } catch (e) { ko++; console.log('ÉCHEC', nom, '-', String(e.message).split('\n')[0]); } }
const cache = new WeakMap();
const S = (c) => { if (!cache.has(c)) cache.set(c, c.firestore()); return cache.get(c); };

// commissaires (liste dans config/commissaires)
await t('commissaire de la liste écrit les réglages', assertSucceeds(setDoc(doc(S(adm), 'config/main'), { cap: 104 })));
await t('2e commissaire de la liste (courriel en majuscules) écrit les réglages', assertSucceeds(setDoc(doc(S(chef2), 'config/main'), { cap: 104 })));
await t("un courriel absent de la liste n'écrit pas les réglages", assertFails(setDoc(doc(S(nouveau), 'config/main'), { cap: 1 })));
await t('commissaire ajoute un commissaire', assertSucceeds(setDoc(doc(S(adm), 'config/commissaires'), { emails: ['charlesrodrigue@live.ca', 'chef2@x.com', 'nouveau@x.com'] })));
await t('le nouveau commissaire peut écrire les réglages', assertSucceeds(setDoc(doc(S(nouveau), 'config/main'), { cap: 104 })));
await t('non-commissaire ne modifie pas la liste', assertFails(setDoc(doc(S(anna), 'config/commissaires'), { emails: ['anna@x.com'] })));
await t('un commissaire ne peut pas se retirer lui-même', assertFails(setDoc(doc(S(nouveau), 'config/commissaires'), { emails: ['charlesrodrigue@live.ca', 'chef2@x.com'] })));
await t('la liste ne peut pas être vidée', assertFails(setDoc(doc(S(adm), 'config/commissaires'), { emails: [] })));
await t('la liste ne peut pas être supprimée', assertFails(deleteDoc(doc(S(adm), 'config/commissaires'))));
await t('un commissaire en retire un autre', assertSucceeds(setDoc(doc(S(adm), 'config/commissaires'), { emails: ['charlesrodrigue@live.ca', 'chef2@x.com'] })));
await t('le commissaire retiré perd ses droits', assertFails(setDoc(doc(S(nouveau), 'config/main'), { cap: 1 })));
// lecture publique
await t('lecture anonyme', assertSucceeds(getDoc(doc(S(anon), 'rosters/TA'))));
// écriture : non connecté / courriel non vérifié
await t('anonyme ne peut pas écrire', assertFails(setDoc(doc(S(anon), 'rosters/TA'), { ids: [] })));
await t('courriel non vérifié ne peut pas écrire', assertFails(setDoc(doc(S(nover), 'rosters/TA'), { ids: [] })));
// alignements
await t('gérant modifie son alignement', assertSucceeds(setDoc(doc(S(anna), 'rosters/TA'), { ids: ['a1', 'a2'], act: ['a1'] })));
await t("gérant ne modifie pas l'alignement d'un autre", assertFails(setDoc(doc(S(anna), 'rosters/TB'), { ids: [], act: [] })));
await t("gérant ne modifie pas l'alignement d'un autre (update)", assertFails(updateDoc(doc(S(anna), 'rosters/TB'), { act: [] })));
await t("gérant sans équipe ne peut pas écrire", assertFails(setDoc(doc(S(carl), 'rosters/TA'), { ids: [] })));
await t('commissaire modifie un alignement', assertSucceeds(setDoc(doc(S(adm), 'rosters/TB'), { ids: ['b1'], act: [] })));
await t('gérant ne supprime pas un alignement', assertFails(deleteDoc(doc(S(anna), 'rosters/TA'))));
// acceptation d'un échange : bob (destinataire) écrit l'alignement d'anna avec via
await t("destinataire écrit l'alignement de l'autre équipe avec via=échange en attente", assertSucceeds(setDoc(doc(S(bob), 'rosters/TA'), { ids: ['b1'], act: [], via: 'T1' })));
await t("sans via, le destinataire ne peut pas écrire l'autre équipe", assertFails(setDoc(doc(S(bob), 'rosters/TA'), { ids: ['b1'], act: [] })));
await t("via d'un échange déjà conclu refusé", assertFails(setDoc(doc(S(bob), 'rosters/TA'), { ids: [], act: [], via: 'T2' })));
await t("via inexistant refusé", assertFails(setDoc(doc(S(bob), 'rosters/TA'), { ids: [], act: [], via: 'nope' })));
await t("l'auteur de la proposition ne peut pas écrire l'équipe du destinataire avec via", assertFails(setDoc(doc(S(anna), 'rosters/TB'), { ids: [], act: [], via: 'T1' })));
await t("un tiers ne peut pas se servir du via", assertFails(setDoc(doc(S(carl), 'rosters/TA'), { ids: [], act: [], via: 'T1' })));
// choix de repêchage
await t('destinataire met à jour picks/main avec via', assertSucceeds(setDoc(doc(S(bob), 'picks/main'), { o: {}, n: {}, via: 'T1' })));
await t('picks/main sans via refusé', assertFails(setDoc(doc(S(bob), 'picks/main'), { o: {}, n: {} })));
await t('tiers refusé sur picks/main', assertFails(setDoc(doc(S(carl), 'picks/main'), { o: {}, n: {}, via: 'T1' })));
await t('gérant ne crée pas une base de semaine', assertFails(setDoc(doc(S(bob), 'picks/wk_2026-12-14'), { w: 'x', pts: {} })));
await t('commissaire écrit picks/wk_', assertSucceeds(setDoc(doc(S(adm), 'picks/wk_2026-12-14'), { w: 'x', pts: {} })));
// échanges (propositions)
await t('gérant propose un échange depuis son équipe', assertSucceeds(setDoc(doc(S(anna), 'trades/T3'), { from: 'TA', to: 'TB', status: 'pending', give: [], get: [] })));
await t('gérant ne propose pas au nom d’un autre', assertFails(setDoc(doc(S(anna), 'trades/T4'), { from: 'TB', to: 'TA', status: 'pending' })));
await t('gérant ne crée pas un échange déjà conclu', assertFails(setDoc(doc(S(anna), 'trades/T5'), { from: 'TA', to: 'TB', status: 'done' })));
await t('destinataire accepte (done)', assertSucceeds(updateDoc(doc(S(bob), 'trades/T1'), { status: 'done', resolved: 'x' })));
await t('destinataire refuse', assertSucceeds(updateDoc(doc(S(bob), 'trades/T3'), { status: 'declined', resolved: 'x' })));
await t('auteur annule', assertSucceeds((async () => { await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'trades/T6'), { from: 'TA', to: 'TB', status: 'pending' })); await updateDoc(doc(S(anna), 'trades/T6'), { status: 'cancelled', resolved: 'x' }); })()));
await t("auteur ne peut pas accepter son propre échange", assertFails((async () => { await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'trades/T7'), { from: 'TA', to: 'TB', status: 'pending' })); await updateDoc(doc(S(anna), 'trades/T7'), { status: 'done', resolved: 'x' }); })()));
await t("destinataire ne peut pas modifier le contenu de l'échange", assertFails((async () => { await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'trades/T8'), { from: 'TA', to: 'TB', status: 'pending', give: [] })); await updateDoc(doc(S(bob), 'trades/T8'), { status: 'done', give: ['x'] }); })()));
await t('tiers ne touche pas à un échange', assertFails((async () => { await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'trades/T9'), { from: 'TA', to: 'TB', status: 'pending' })); await updateDoc(doc(S(carl), 'trades/T9'), { status: 'declined', resolved: 'x' }); })()));
// équipes
await t('gérant modifie son équipe (logo)', assertSucceeds(updateDoc(doc(S(anna), 'teams/TA'), { logo: 'x' })));
await t("gérant ne modifie pas l'équipe d'un autre", assertFails(updateDoc(doc(S(anna), 'teams/TB'), { logo: 'x' })));
await t('gérant ne se donne pas le propriétaire de sa propre équipe à un autre', assertFails(updateDoc(doc(S(anna), 'teams/TA'), { ownerId: 'carl' })));
await t('gérant réclame une équipe libre', assertSucceeds(updateDoc(doc(S(carl), 'teams/TL'), { ownerId: 'carl', manager: 'Carl' })));
await t('on ne vole pas une équipe déjà prise', assertFails(updateDoc(doc(S(carl), 'teams/TB'), { ownerId: 'carl', manager: 'Carl' })));
await t('création de sa propre équipe (numéro = identifiant)', assertSucceeds(setDoc(doc(S(dan), 'teams/dan'), { name: 'D', ownerId: 'dan' })));
await t('création d’une équipe au nom d’un autre refusée', assertFails(setDoc(doc(S(eve), 'teams/zzz'), { name: 'Z', ownerId: 'eve' })));
await t("création d'une équipe avec un autre propriétaire refusée", assertFails(setDoc(doc(S(fay), 'teams/fay'), { name: 'F', ownerId: 'bob' })));
await t("gérant crée l'alignement de sa nouvelle équipe", assertSucceeds(setDoc(doc(S(dan), 'rosters/dan'), { ids: [], act: [] })));
await t("gérant ne supprime pas une équipe", assertFails(deleteDoc(doc(S(anna), 'teams/TA'))));
await t("commissaire change le propriétaire", assertSucceeds(updateDoc(doc(S(adm), 'teams/TB'), { ownerId: null })));
// réglages
await t('gérant ne modifie pas la config', assertFails(setDoc(doc(S(anna), 'config/main'), { cap: 1 })));
await t('commissaire modifie la config', assertSucceeds(setDoc(doc(S(adm), 'config/main'), { cap: 104 })));
await t('gérant ne touche pas au repêchage', assertFails(setDoc(doc(S(anna), 'draft/y2027'), { sel: {} })));
await t('commissaire touche au repêchage', assertSucceeds(setDoc(doc(S(adm), 'draft/y2027'), { sel: {} })));
// journal
await t('gérant ajoute au journal', assertSucceeds(addDoc(collection(S(anna), 'log'), { kind: 'drop', text: 'x' })));
await t('anonyme ne peut pas écrire au journal', assertFails(addDoc(collection(S(anon), 'log'), { kind: 'drop' })));

console.log(`\n${ok} réussis, ${ko} échecs`);
await env.cleanup();
process.exit(ko ? 1 : 0);
