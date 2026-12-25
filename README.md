# Life Tickets

A small service desk for two people. Add anything with just a description, then make it a ticket, a to-do or recreation, or close it as won't do.

It's a plain web page for phone, tablet and computer. Sign-in is Google, and everything is kept in Cloud Firestore, so both people see the same list and changes show up live. It keeps working offline and catches up later.

## Connect it to Firebase

In the [Firebase console](https://console.firebase.google.com), in a project used for nothing else:

1. **Authentication**: turn on the Google provider.
2. **Firestore Database**: create it in production mode.
3. **Firestore, Rules tab**: paste in everything from [`firestore.rules`](firestore.rules) and publish.
4. **Firestore, Data tab**: add a collection called `members` with one document per person. The document ID is their Google email in lower case, with a text field `name`. Only these people can open anything, and the app can't change this list.
5. **Project settings**: add a Web app, then save the settings it shows as `firebase-config.json` in this folder:

   ```json
   {
     "apiKey": "...",
     "authDomain": "...",
     "projectId": "...",
     "appId": "..."
   }
   ```

   These settings are public by design. The rules are what keep the data private.

## Put it online

1. In this repository: **Settings, Pages, Deploy from a branch**, `main`, `/ (root)`.
2. In Firebase: **Authentication, Settings, Authorized domains**, and add the Pages domain, such as `yourname.github.io`.

Open the address, sign in, and use "Add to Home screen" on phones and tablets.

## Bring entries over

In the old copy: Settings, Copy a backup. In this one: Settings, Load a backup. Loading adds what's missing and never overwrites.

## Work on it

| | |
|---|---|
| `npm install` | first time only |
| `npm start` | runs it at http://127.0.0.1:5000 against a local stand-in for Firebase, never the real data |
| `npm test` | checks who can and can't reach the database |
| `npm run build` | rebuilds `firebase.js` after a change to `src/firebase.js` |

`npm start` and `npm test` need Java 25 or later.

| File | |
|---|---|
| `app.js` | the app |
| `style.css` | how it looks |
| `src/firebase.js` | sign-in and database |
| `firestore.rules` | who is allowed in |

This repository is public, so no emails, service account keys or entries belong in it.
