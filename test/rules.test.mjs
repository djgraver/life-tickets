// Checks what can and can't be reached in the database. Run with `npm test`.
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as yes, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, collection, collectionGroup, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';

let env, s;
const LISTS = ['tickets', 'todos', 'fun', 'config'], KEY = 'a1'.repeat(32), OTHER = 'b2'.repeat(32);
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-life-tickets', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  s = env.unauthenticatedContext().firestore();
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), `homes/${KEY}/tickets/rules-test`), { title: 'Private' }));
});
after(async () => { await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), `homes/${KEY}/tickets/rules-test`))); await env.cleanup(); });

test('the right key reads and writes every list', async () => {
  await yes(getDoc(doc(s, `homes/${KEY}/tickets/rules-test`)));
  for (const list of LISTS) { const d = doc(s, `homes/${KEY}/${list}/rules-x`); await yes(getDocs(collection(s, `homes/${KEY}/${list}`))); await yes(setDoc(d, { title: 'x' })); await yes(deleteDoc(d)); }
});
test('another key finds nothing', async () => {
  if ((await yes(getDocs(collection(s, `homes/${OTHER}/tickets`)))).size) throw new Error('saw another household');
});
test('nobody can list the keys', async () => { await no(getDocs(collection(s, 'homes'))); await no(getDoc(doc(s, `homes/${KEY}`))); });
test('nobody can search across every household', async () => { for (const list of LISTS) await no(getDocs(collectionGroup(s, list))); });
test('short, made-up keys are refused', async () => { for (const k of ['1234', 'x', KEY + '0']) await no(getDocs(collection(s, `homes/${k}/tickets`))); });
test('everything else stays shut', async () => { for (const p of ['tickets/x', 'other/x', `homes/${KEY}/other/x`, `homes/${KEY}/tickets/x/more/y`]) { await no(getDoc(doc(s, p))); await no(setDoc(doc(s, p), { a: 1 })); } });
