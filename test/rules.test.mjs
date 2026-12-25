// Checks who can and can't reach the database. Run with `npm test`.
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as yes, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';

let env;
const LISTS = ['tickets', 'todos', 'fun', 'config'];
const as = (email, provider = 'password') => env.authenticatedContext(email || 'anon', { ...(email && { email }), firebase: { sign_in_provider: provider } }).firestore();
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-life-tickets', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'tickets/rules-test'), { title: 'Private' }));
});
after(async () => { await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'tickets/rules-test'))); await env.cleanup(); });
const shut = async s => {
  for (const list of LISTS) { await no(getDocs(collection(s, list))); await no(setDoc(doc(s, list, 'rules-x'), { title: 'x' })); }
  await no(getDoc(doc(s, 'tickets/rules-test'))); await no(deleteDoc(doc(s, 'tickets/rules-test')));
};

test('the shared account reads and writes every list', async () => {
  const s = as('home@example.com');
  for (const list of LISTS) { await yes(getDocs(collection(s, list))); await yes(setDoc(doc(s, list, 'rules-x'), { title: 'x' })); await yes(deleteDoc(doc(s, list, 'rules-x'))); }
});
test('nobody gets in without signing in', () => shut(env.unauthenticatedContext().firestore()));
test('another account in the same project gets nothing', () => shut(as('stranger@example.com')));
test('an anonymous account gets nothing', () => shut(as('', 'anonymous')));
test('the right address through another kind of sign-in gets nothing', () => shut(as('home@example.com', 'google.com')));
test('other collections stay shut, even for the shared account', () => no(setDoc(doc(as('home@example.com'), 'other/x'), { a: 1 })));
