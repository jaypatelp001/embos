# EmbOS online — setup guide

With this setup every device (office PC, owner's phone, laptop) sees **the same data**. It is stored
in an online database (Cloudflare D1), people sign in with their email, and it is backed up.

```
Office PC  ─┐
Phone      ─┼──►  Cloudflare Pages (the app)  ──►  D1 database (one copy of all data)
Laptop     ─┘     + Cloudflare Access (sign-in)
```

Everything here runs on Cloudflare's free plans for one factory. Plans and limits change — check
cloudflare.com/plans before you promise anything to the client.

---

## Live now (set up 23 Nov 2026)

| What | Value |
|---|---|
| App address | **https://stitchsync.pages.dev** |
| Sign-in page | stitchsync-pages.cloudflareaccess.com (email + 6-digit code) |
| Access application | "stitchsync - Cloudflare Pages" — covers `stitchsync.pages.dev` and `*.stitchsync.pages.dev` |
| Who may sign in | the policy "Allow Members - Cloudflare Pages" (your Cloudflare account) — add the owner's and supervisors' emails in Zero Trust → Access controls → Applications → stitchsync → Policies |
| Database | D1 `stitchsync-db`, region APAC, id in `wrangler.toml` |
| Secrets on the Pages project | `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` (production) |
| Update the app | `npm run deploy` |

## A. Test on your own computer (no account needed)

Run these in a terminal **inside this folder** (`C:\Users\jay\Desktop\stictsync`):

```
npm install
npm run db:local
npm run dev
```

Open **http://localhost:8788**. The sidebar shows **Online · all changes saved** — that is the local
copy of the online database. Open **http://127.0.0.1:8788** in another tab to act as a second device
(different address = separate browser storage, like another PC).

Automatic tests:

```
npm test                 (bonus, salary, export: 629 + 540 + 225 checks)
npm run test:db          (once: creates a separate test database)
npm run test:server      (leave this running in a second terminal)
npm run test:api         (online sync: 83 checks, two devices, conflicts, offline, sign-in)
```

---

## B. Put it online (do this once)

### 1. Cloudflare account
Create a free account at **cloudflare.com** and verify your email.

### 2. Connect this computer to the account
```
npx wrangler login
```
A browser window opens — click **Allow**.

### 3. Create the online database
```
npx wrangler d1 create stitchsync-db
```
It prints a `database_id` (looks like `a1b2c3d4-…`). Open `wrangler.toml` and replace
`00000000-0000-0000-0000-000000000000` with that id. Then create the tables:
```
npm run db:remote
```

### 4. Create the website and upload the app
```
npx wrangler pages project create stitchsync --production-branch main
npm run deploy
```
It prints the address, for example **https://stitchsync.pages.dev** (if the name is taken, Cloudflare
adds letters). The database is connected automatically from `wrangler.toml`.

If you open the address now you will see **"Sign-in is not set up yet"** in the sidebar — that is on
purpose: the data stays closed until step 5 is done.

### 5. Sign-in (Cloudflare Access)
In the Cloudflare dashboard:
1. **Zero Trust** → choose a team name, e.g. `myfactory` (your sign-in address becomes
   `myfactory.cloudflareaccess.com`) → choose the **Free** plan. (Cloudflare may ask for a card even
   for the free plan.)
2. **Access → Applications → Add an application → Self-hosted**
   - Application domain: `stitchsync.pages.dev` (your address from step 4)
   - Add a second domain `*.stitchsync.pages.dev` so test copies are closed too
   - Policy: **Allow** → Include → **Emails** → type the owner's and supervisors' emails
   - Login method: **One-time PIN** (they get a 6-digit code by email — no passwords to remember)
3. Open the application you just made and copy its **Application Audience (AUD) Tag**.

Tell the app about the sign-in (two settings on the website):
```
npx wrangler pages secret put ACCESS_TEAM_DOMAIN --project-name stitchsync
   (type: myfactory.cloudflareaccess.com)
npx wrangler pages secret put ACCESS_AUD --project-name stitchsync
   (paste the AUD tag)
npm run deploy
```

The app checks the sign-in itself as well, so the data stays closed even if someone switches Access
off by mistake.

### 6. Check it
Open the address in a **private / incognito window**:
1. You see the Cloudflare sign-in page → type an allowed email → type the code from the email.
2. The app opens and the sidebar shows **Online · all changes saved**.
3. Try an email that is **not** on the list → it must be refused.
4. Open it on a phone too, add a test shift on one device, and see it appear on the other
   (within about 15 seconds, or straight away after switching back to the tab).

### 7. Move existing data in (if the client already typed some)
Data typed in the old version stays in that browser at the old address. To bring it over:
1. On the old address, click **Download backup** (sidebar). *(If the old address is still the Vercel
   version from before 23 Nov 2026, update it first with `vercel deploy --prod` so it has the button.)*
2. On the new address, sign in and click **Restore backup** → choose the file → OK.

If the online database is empty and the browser already holds data at the **same** address, the app
offers to upload it by itself on the first visit.

### 8. Your own domain (recommended)
Buy a domain (about ₹500–1,000 a year), e.g. `factoryname-stitchsync.in`.
Cloudflare dashboard → **Workers & Pages → stitchsync → Custom domains → Set up a domain**.
Then add the same domain to the Access application (step 5.2). Keep this address forever —
the app's offline copy on each device belongs to its address.

---

## C. Backups

| What | How | Keeps |
|---|---|---|
| **Time Travel** (built into D1) | `npx wrangler d1 time-travel restore stitchsync-db --timestamp=2026-12-01T10:00:00+05:30` | Undo the whole database to a minute in the last days (7 days on the free plan, 30 on paid) |
| **Download backup** (sidebar) | One click → a `.json` file with everything | As long as you keep the file. Ask the client to do it **every week** and keep it on Google Drive or a pen drive. The sidebar turns yellow after 7 days without a backup. |
| **Restore backup** (sidebar) | Choose a backup file → OK | Replaces all data for everyone with the file's data |

Before a risky change (e.g. clearing a month), download a backup first.

---

## D. Updating the app later
1. Change the code. If you changed a JS or CSS file, raise the `?v=` tag on its line in `index.html`.
2. `npm test` (and the online tests, section A).
3. `npm run deploy`.

People keep working; the next time they open or refresh the page they get the new version.
The data is not touched by a deploy.

---

## E. How the sync behaves (for answering client questions)

| Situation | What happens |
|---|---|
| Two people open the app | Both see the same data |
| One saves a shift | The other sees it within ~15 s, or at once when they switch back to the tab |
| Both edit the **same** shift at the same time | The first save wins; the second person sees a message *"…was changed on another device first. Their version is shown"* and can make the change again |
| Both fill the same **empty** shift | Only one entry is kept; the second person is told it was already entered |
| One deletes a shift while another edits it | The delete stays; the editor is told |
| Rates changed on two devices | Same as above — first save wins, the other is told |
| No internet | Sidebar: *Offline · 2 changes waiting*. The work is kept on that device and sent when the internet is back |
| PC breaks / browser cleared | Nothing is lost — sign in on any device |
| Sign-in expired | Sidebar: *Signed out · reload the page to sign in* |

---

## F. Limits worth knowing (free plans, Nov 2026 — check current numbers)
- D1: several GB of storage; one month of 9 machines is about 0.1 MB, so storage is not a concern.
- Each save request carries up to 10 changes (that keeps every request inside the free plan's limits);
  restoring a 540-shift month sends about 55 small requests and takes a few seconds.
- Cloudflare Access free plan: up to 50 users.

## G. If something goes wrong
| Sidebar says | Do this |
|---|---|
| Sign-in is not set up yet | Step 5: both secrets set, then `npm run deploy` |
| Database is not connected (binding DB) | `database_id` in `wrangler.toml` (step 3), then `npm run deploy` |
| Signed out · reload the page | Reload; sign in again with the email code |
| Offline · … changes waiting (but the internet works) | The sign-in has probably expired: reload the page and sign in. The waiting changes are then sent |
| Not saved online: … | Note the message, check the internet, reload. Nothing typed is thrown away — it stays waiting on that device |

Files: `functions/api/[[path]].js` (server), `migrations/0001_init.sql` (tables), `js/sync.js`
(sync in the app), `wrangler.toml` (Cloudflare settings), `tools/build.js` (copies the app into `dist/`).
