// The Firebase side of the app: finding a list by its passkey, and keeping it in sync.
// `npm run build` bundles this file into firebase.js, which is committed so GitHub Pages can serve it as is.
import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, getDocFromServer, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, deleteField, disableNetwork, enableNetwork } from 'firebase/firestore';

// Everything is stored under homes/<key>/, where the key is made from the passkey.
// Capitals and extra spaces don't matter, because phone keyboards add them by themselves.
const tidy = passkey => passkey.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const keyOf = async passkey => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`life-tickets:${tidy(passkey)}`));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
};
const SHORTEST = 8; // for a new list only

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
async function readConfig(local) {
  const places = ['firebase-config.json', '/__/firebase/init.json'];
  for (const url of local ? places.reverse() : places) {
    try { const c = await (await fetch(url)).json(); if (c.projectId) return c; } catch { /* not here: try the next */ }
  }
  throw new Error('no-config');
}

export async function connect() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const app = initializeApp(await readConfig(local));
  const fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (local) connectFirestoreEmulator(fs, '127.0.0.1', 8080);

  // A list exists once its two names are saved, which is the first thing a new one asks for.
  const find = async passkey => {
    const key = await keyOf(passkey);
    return { key, found: (await getDocFromServer(doc(fs, `homes/${key}/config/home`))).exists(), short: tidy(passkey).length < SHORTEST };
  };

  const home = key => {
    const at = path => `homes/${key}/${path}`;
    return {
      collection: c => ({ onSnapshot: (next, fail) => onSnapshot(collection(fs, at(c)), { includeMetadataChanges: true }, next, fail) }),
      doc: path => {
        const ref = doc(fs, at(path));
        return {
          set: d => setDoc(ref, d),
          update: d => updateDoc(ref, flatten(d)),
          delete: () => deleteDoc(ref),
          onSnapshot: (next, fail) => onSnapshot(ref, { includeMetadataChanges: true }, next, fail)
        };
      },
      // both halves of a move are saved together, or neither is
      move: (from, to, d) => writeBatch(fs).set(doc(fs, at(to)), d).delete(doc(fs, at(from))).commit()
    };
  };
  // iPhones cut the connection of an app in the background, and it can take a while to notice. This starts a new one at once.
  const wake = async () => { await disableNetwork(fs); await enableNetwork(fs); };

  return { find, home, wake };
}
