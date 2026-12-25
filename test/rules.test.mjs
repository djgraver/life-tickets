// Checks who can and can't reach the database. Run with `npm test`.
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as yes, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';

let env;
const as = (email, verified = true) => env.authenticatedContext(email, { email, email_verified: verified }).firestore();
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-life-tickets', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'members/one@example.com'), { name: 'One' });
    await setDoc(doc(c.firestore(), 'members/two@example.com'), { name: 'Two' });
    await setDoc(doc(c.firestore(), 'tickets/t1'), { title: 'Private' });
  });
});
after(() => env.cleanup());

test('both members read and write every list', async () => {
  for (const who of ['one@example.com', 'two@example.com', 'Two@Example.com']) for (const list of ['tickets', 'todos', 'fun', 'config']) {
    await yes(getDocs(collection(as(who), list)));
    await yes(setDoc(doc(as(who), list, 'x'), { title: 'x' }));
    await yes(deleteDoc(doc(as(who), list, 'x')));
  }
});
test('a stranger with a Google account gets nothing', async () => {
  const s = as('stranger@example.com');
  for (const list of ['tickets', 'todos', 'fun', 'config', 'members']) { await no(getDocs(collection(s, list))); await no(setDoc(doc(s, list, 'x'), { title: 'x' })); }
  await no(getDoc(doc(s, 'tickets/t1')));
});
test('nobody signed out gets anything', async () => {
  const s = env.unauthenticatedContext().firestore();
  await no(getDoc(doc(s, 'tickets/t1'))); await no(setDoc(doc(s, 'tickets/t2'), { title: 'x' }));
});
test('an unverified email does not count', () => no(getDoc(doc(as('one@example.com', false), 'tickets/t1'))));
test('the member list cannot be changed or read by others from the app', async () => {
  await no(setDoc(doc(as('stranger@example.com'), 'members/stranger@example.com'), { name: 'Me' }));
  await no(setDoc(doc(as('one@example.com'), 'members/stranger@example.com'), { name: 'Friend' }));
  await yes(getDoc(doc(as('one@example.com'), 'members/one@example.com')));
  await no(getDoc(doc(as('one@example.com'), 'members/two@example.com')));
});
test('unknown collections stay shut, even for members', () => no(setDoc(doc(as('one@example.com'), 'other/x'), { a: 1 })));
