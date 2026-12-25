# Life Tickets

A small service desk for two people. Add anything with just a description, then make it a ticket, a to-do or recreation, or close it as won't do.

It's a plain web page for phone, tablet and computer. You open it with one shared password, once on each device. Everything is kept in Cloud Firestore, so both people see the same list and changes show up live. It keeps working offline and catches up later.

## Connect it to Firebase

In the [Firebase console](https://console.firebase.google.com), in a project used for nothing else:

1. **Authentication, Sign-in method**: turn on Email/Password.
2. **Authentication, Users, Add user**: the email is `home@example.com` and the password is the one you'll share. Use several words, because the password is the only thing keeping other people out. The app never asks for the email, and it isn't a real mailbox.
3. **Authentication, Settings, User actions**: turn off "Enable create (sign-up)" and "Enable delete", so that stays the only account.
4. **Firestore Database**: create it in production mode.
5. **Firestore, Rules tab**: paste in everything from [`firestore.rules`](firestore.rules) and publish.
6. **Project settings**: add a Web app, then save the settings it shows as `firebase-config.json` in this folder:

   ```json
   {
     "apiKey": "...",
     "authDomain": "...",
     "projectId": "...",
     "appId": "..."
   }
   ```

   These settings are public by design. The password and the rules are what keep the data private, so never put the password in this repository.

## Put it online

In this repository: **Settings, Pages, Deploy from a branch**, `main`, `/ (root)`.

Open the address, type the password, say which of you uses that device, and use "Add to Home screen" on phones and tablets.

## Change the password

In Firebase, under **Authentication, Users**, delete `home@example.com` and add it again with a new password. The entries aren't touched. Every device asks for the new password within about an hour, so this is also what to do if a phone is lost.

## Bring entries over

In the old copy: Settings, Copy a backup. In this one: Settings, Load a backup. Loading adds what's missing and never overwrites.

## Work on it

| | |
|---|---|
| `npm install` | first time only |
| `npm start` | runs it at http://127.0.0.1:5000 against a local stand-in for Firebase, never the real data. The first password you type becomes the password |
| `npm test` | checks who can and can't reach the database |
| `npm run build` | rebuilds `firebase.js` after a change to `src/firebase.js` |

`npm start` and `npm test` need Java 25 or later.

| File | |
|---|---|
| `app.js` | the app |
| `style.css` | how it looks |
| `src/firebase.js` | the password and the database |
| `firestore.rules` | who is allowed in |

This repository is public, so no passwords, personal emails, service account keys or entries belong in it.
