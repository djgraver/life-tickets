// The Firebase side of the app: the shared password and the shared database.
// `npm run build` bundles this file into firebase.js, which is committed so GitHub Pages can serve it as is.
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, deleteField } from 'firebase/firestore';

// Both people use this one Firebase account. The page asks only for its password.
// It isn't a real mailbox, and it must match the address in firestore.rules.
const ACCOUNT = 'home@example.com';

// { steps: { x: { d: true } } } becomes { 'steps.x.d': true }, so one tick never overwrites the whole list.
// A null inside a map means "removed".
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const flatten = (o, path = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const p = path ? `${path}.${k}` : k;
    if (plain(v)) flatten(v, p, out); else out[p] = v === null && path ? deleteField() : v;
  }
  return out;
};

// firebase-config.json holds the web app's settings. The local emulators serve their own.
// These settings are public by design; the password and firestore.rules are what keep the data private.
async function readConfig(local) {
  const places = ['firebase-config.json', '/__/firebase/init.json'];
  for (const url of local ? places.reverse() : places) {
    try { const c = await (await fetch(url)).json(); if (c.projectId) return c; } catch { /* not here: try the next */ }
  }
  throw new Error('no-config');
}

export async function connect(onChange) {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const app = initializeApp(await readConfig(local));
  const auth = getAuth(app);
  const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (local) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  }

  const db = {
    collection: c => ({ onSnapshot: (next, fail) => onSnapshot(collection(fs, c), { includeMetadataChanges: true }, next, fail) }),
    doc: path => {
      const ref = doc(fs, path);
      return {
        set: d => setDoc(ref, d),
        update: d => updateDoc(ref, flatten(d)),
        delete: () => deleteDoc(ref),
        onSnapshot: (next, fail) => onSnapshot(ref, { includeMetadataChanges: true }, next, fail)
      };
    },
    // both halves of a move are saved together, or neither is
    move: (from, to, d) => writeBatch(fs).set(doc(fs, to), d).delete(doc(fs, from)).commit()
  };

  onAuthStateChanged(auth, user => onChange(!!user, db));
  const unlock = password => signInWithEmailAndPassword(auth, ACCOUNT, password).catch(e => {
    if (!local) throw e;
    // a fresh local emulator has no account yet: the first password typed becomes the password
    return createUserWithEmailAndPassword(auth, ACCOUNT, password).catch(() => { throw e; });
  });
  return { unlock, lock: () => signOut(auth) };
}
