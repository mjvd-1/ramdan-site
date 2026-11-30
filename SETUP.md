# Ramdan Builders Corporation website: setup guide

One site with: login for your team, Dashboard, BOQ Estimates, Material database, Suppliers and Owners.
Built with Next.js (the app), Supabase (database and logins) and Vercel (hosting). All three are free to start.

You create the accounts and type all passwords yourself. Claude can do the code changes.

---

## Step 1: Create the database (Supabase)

1. Go to **supabase.com** and sign up (you can sign up with GitHub).
2. Click **New project**.
   - Name: `ramdan`
   - Database password: make a strong one and **save it somewhere safe**.
   - Region: **Southeast Asia (Singapore)**.
3. Wait about 2 minutes while it sets up.
4. Open **SQL Editor** (left menu) → **New query**.
5. Open the file `supabase/schema.sql` from this folder, copy **all** of it, paste it in, and click **Run**.
   You should see "Success. No rows returned".
6. Open **Table Editor**: you should see `materials` (42 starter materials), `suppliers`, `owners` and `projects`.

## Step 2: Lock sign-ups and add your team

1. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up".
   (Only people you add can log in.)
2. **Authentication → Users → Add user → Create new user**.
   Enter the person's email and a password, tick **Auto Confirm User**, and click **Create user**.
   Do this for yourself first, then each team member.

## Step 3: Connect the site to the database

1. In Supabase, click **Connect** (top of the page) → **App Frameworks** → **Next.js**,
   or open **Project Settings → API Keys**.
2. You need two values: the **Project URL** and the **publishable key** (older projects call it the **anon public** key).
   Do **not** use the `service_role` / secret key.
3. In this folder, make a copy of `.env.example` named `.env.local` and fill in the two values:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx
   ```

   `.env.local` stays on your computer; it is never uploaded to GitHub.

## Step 4: Run it on your Mac

```bash
cd "/Users/markjoseph/Claude Video Edits/ramdan-site"
npm run dev
```

Open **http://localhost:3000** and sign in with the user from Step 2. Press Ctrl+C in the terminal to stop.

## Step 5: Move your old data over

On your **old** site's Supabase project (the one behind construction-web-chi-self.vercel.app):

1. **Table Editor** → open the materials table → **Export → Export as CSV** (button near the top right).
2. Do the same for the suppliers and owners tables.
3. On the new site, open **Material database → Import CSV** and choose the file. Then Suppliers and Owners.

The importer matches columns by name (e.g. "Name", "Unit", "Price", "Phone"; also "Unit price", "Cost", "Contact number").
It shows which columns it matched before importing. Import **suppliers before materials** if you want to link them.

## Step 6: Put the code on GitHub

1. Sign up at **github.com** and create a **new private repository** called `ramdan-site` (no README).
2. GitHub shows commands under "…or push an existing repository". Run them in this folder:

   ```bash
   cd "/Users/markjoseph/Claude Video Edits/ramdan-site"
   git add -A
   git commit -m "Ramdan site"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/ramdan-site.git
   git push -u origin main
   ```

   Or ask Claude to do it once you have the repository.

## Step 7: Go live on Vercel

1. Sign in at **vercel.com** (use **Continue with GitHub**).
2. **Add New → Project** → import `ramdan-site`.
3. Open **Environment Variables** and add the same two values from Step 3:
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Click **Deploy**. In about a minute you get a web address like `ramdan-site.vercel.app`.
5. Optional: **Settings → Domains** to use your own domain (e.g. `app.ramdanbuilders.com`).

From then on, every change pushed to GitHub updates the live site by itself.

---

## Where things are in the code

| To change… | File |
|---|---|
| Work items, material amounts per unit, default labor rates, Filipino search words | `src/lib/boq.ts` |
| Material prices | the **Material database** page (no code needed) |
| Colours and fonts | `src/app/globals.css` |
| Logos | `public/brand/` (keep the same file names) |
| Quotation layout | `src/components/estimate/tabs.tsx` (QuoteTab) |
| Excel export | `src/lib/excel.ts` |
| Database tables and security rules | `supabase/schema.sql` |
