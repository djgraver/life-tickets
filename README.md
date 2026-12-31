# Life Tickets

A small service desk for a household. Tap New in any section: only the description is needed, and every other option is there if you want it. Today is for a glance at what's due. Its search looks through everything, and its area buttons show the open tickets in each area. To-dos and tickets can have steps, which you can reword and drag into order.

It's a plain web page for phone, tablet and computer. Everything is kept in Cloud Firestore. Type the same passkey on each device and they all show the same list, with changes showing up live. It keeps working offline and catches up later.

## Set it up

In the [Firebase console](https://console.firebase.google.com):

1. **Firestore Database**: create it in production mode.
2. **Firestore, Rules tab**: replace everything with [`firestore.rules`](firestore.rules) and publish.
3. **Project settings**: add a Web app. The settings it shows are in [`firebase-config.json`](firebase-config.json). They're public by design.

In this repository: **Settings, Pages, Deploy from a branch**, `main`, `/ (root)`.

Open the address, type a passkey, and use "Add to Home screen" on phones and tablets. Firebase Authentication isn't used.

## People and colours

Two adults use the app. Each device asks once which of them is using it. Children are added in Settings. They don't use the app, but they can be given jobs and picked for recreation, alone or with anyone else.

Each adult picks their own section colours in Settings, from six per section, any custom colour, or a ready-made scheme. They're saved with the rest of the data, so they load on any device where that person is picked.

## The passkey

Every device that types the same passkey syncs the same list. Capitals and extra spaces don't matter. Each device asks once and then remembers.

The app turns the passkey into a long key, and the entries are stored under it. The rules never let anyone list those keys. Whoever knows or guesses the passkey can read and change everything, so use a few words a stranger wouldn't guess, and don't write it in this repository.

To change it: Settings, Copy a backup, then Lock this device, start a new list with the new passkey, and Load a backup. The old list stays under the old passkey until you delete it in the Firebase console.

## Bring entries over

In the old copy: Settings, Copy a backup. In this one: Settings, Load a backup. Loading adds what's missing and never overwrites.

## Work on it

| | |
|---|---|
| `npm install` | first time only |
| `npm start` | runs it at http://127.0.0.1:5000 against a local stand-in for Firebase, never the real data |
| `npm test` | checks what can and can't be reached in the database |
| `npm run build` | rebuilds `firebase.js` after a change to `src/firebase.js` |

`npm start` and `npm test` need Java 25 or later.

For a new version, change `VERSION` in `app.js` and the two `?v…` in `index.html` to match. Phones that have the app open pick it up the next time someone comes back to it.

| File | |
|---|---|
| `app.js` | the app |
| `style.css` | how it looks |
| `src/firebase.js` | finding a list by its passkey, and syncing it |
| `firestore.rules` | what can be reached |

This repository is public, so no passkeys, personal emails, service account keys or entries belong in it.
