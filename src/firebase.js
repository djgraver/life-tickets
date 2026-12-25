// The Firebase side of the app: sign-in and the shared database.
// `npm run build` bundles this file into firebase.js, which is committed so GitHub Pages can serve it as is.
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, getDoc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, deleteField } from 'firebase/firestore';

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
const cleared = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, plain(v) ? cleared(v) : v === null ? deleteField() : v]));

// firebase-config.json holds the web app's settings, for any host. Firebase Hosting also serves its own copy.
// These settings are public by design; firestore.rules is what keeps the data private.
async function readConfig(local) {
  const places = ['firebase-config.json', '/__/firebase/init.json'];
  for (const url of local ? places.reverse() : places) {
    try { const c = await (await fetch(url)).json(); if (c.projectId) return c; } catch { /* not here: try the next */ }
  }
  throw new Error('no-config');
}

export async function connect(onUser) {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const config = await readConfig(local);
  const app = initializeApp(config);
  const auth = getAuth(app);
  const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (local) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(fs, '127.0.0.1', 8080);
    window.testSignIn = email => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name: 'Test Person' })));
  }

  const db = {
    collection: c => ({ onSnapshot: (next, fail) => onSnapshot(collection(fs, c), { includeMetadataChanges: true }, next, fail) }),
    doc: path => {
      const ref = doc(fs, path);
      return {
        set: d => setDoc(ref, d),
        put: d => setDoc(ref, cleared(d), { merge: true }),
        update: d => updateDoc(ref, flatten(d)),
        delete: () => deleteDoc(ref),
        onSnapshot: (next, fail) => onSnapshot(ref, { includeMetadataChanges: true }, next, fail)
      };
    },
    // both halves of a move are saved together, or neither is
    move: (from, to, d) => writeBatch(fs).set(doc(fs, to), d).delete(doc(fs, from)).commit()
  };

  onAuthStateChanged(auth, u => {
    if (!u) return onUser(null, null);
    const email = (u.email || '').toLowerCase();
    const findName = async () => {
      let name = '';
      try { name = (await getDoc(doc(fs, 'members', email))).data()?.name || ''; } catch { /* offline: fall back to the Google name */ }
      return String(name || (u.displayName || '').split(' ')[0]).slice(0, 24);
    };
    onUser({ uid: u.uid, email, findName }, db);
  });

  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return { signIn: () => signInWithPopup(auth, google), signOut: () => signOut(auth) };
}
