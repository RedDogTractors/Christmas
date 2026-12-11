# Wishbook

A private family Christmas list. Everyone keeps their own wish list; everyone else can claim
gifts from it, buy several of something, or split a big gift as a group. Nobody can see who
claimed or bought anything on their own list.

## How the surprise is protected

The server never sends claim data to the list's owner. "My list" queries only item details,
and opening your own person page redirects you back to "My list". This is enforced in the
server code (`lib/queries.js`, `app/person/[id]/page.js`), not just hidden in the browser.

The one way around it is social: someone with the family code could make a second account
under a fake name. Every account appears on the Family page, so a stranger would stand out.

## Deploy to Vercel (about 10 minutes, free)

1. Put this folder in a GitHub repository (or run `npx vercel` from the folder).
2. In Vercel, **Add New → Project** and import the repository. Keep the default Next.js settings.
3. In the project, open **Storage → Create Database → Neon** (Postgres), choose the free plan,
   and connect it to the project. This sets `DATABASE_URL` for you.
4. In **Settings → Environment Variables**, add:
   - `FAMILY_CODE`: the first family's code, e.g. `snowfall-2026` (used once to set up that family;
     after that, family admins change codes on the Manage tab)
   - `NEW_FAMILY_CODE` (optional): an invitation code that lets other families start their own
     private family at `/start`. Leave it out to keep the site to existing families.
   - `ADMIN_CODE`: your private code for resetting forgotten PINs at `/reset`
   - `SESSION_SECRET`: a long random string (`openssl rand -base64 32`)
5. Redeploy (Deployments → ⋯ → Redeploy) so the variables take effect.
6. Send the family the site link and the family code.

Tables are created automatically on the first visit.

## Using it

- **My list**: add gifts with a name, link, price, quantity, and notes. Edit or remove anytime.
- **Family**: pick someone to see their list. Claim one or more of an item, or choose
  "Split it with others" to start a group gift; others join with an optional dollar share.
  A group reserves one unit of the item, and its organizer marks it bought.
- **My shopping**: everything you've committed to, grouped by person, with "Mark bought"
  checkboxes and a running total. If someone removes an item you already claimed, it
  stays here with a note.
- **Forgot PIN**: go to `/reset` and use the admin code.

## Multiple families

One site can host many families. Each family has its own code, and families never see each
other's names, lists, claims, or budgets. Names only need to be unique within a family; if two
families use the same name, sign-in asks for the family code.

- **Family admins** get a **Manage** tab: family name and code, orchestrator/admin roles, and PIN resets.
  The person who starts a family is its admin. On existing sites, current orchestrators became admins
  (or, if there were none, the first person who signed up).
- **Site organizer tools** at `/reset` (admin code) can reset any PIN or change any role.

## Occasions and email reminders

Everyone has a Christmas list plus a list for each of their occasions (birthday, graduation, camp...).
Admins and orchestrators can add occasions and gift ideas for others. Once a day (8 AM Central),
Vercel runs `/api/cron/reminders`, which emails:

- the person, starting before their own occasion (default 60 days), to add ideas; repeats weekly
  until they add an idea to that list;
- everyone else, starting before someone's occasion (default 30 days), with a link to the list;
  repeats every 10 days until they open that list;
- everyone, before Christmas (60 and 30 days), on the same rules, unless a family admin turns it off.

Each person gets at most one email a day, combining whatever is due.

To turn on email, add these environment variables in Vercel, then redeploy:

- `RESEND_API_KEY`: from resend.com (free plan: 3,000 emails a month, 100 a day)
- `EMAIL_FROM`: e.g. `Wishbook <reminders@christmastreegifts.com>` (the domain must be verified in Resend)
- `SITE_URL`: e.g. `https://www.christmastreegifts.com` (used for links in emails)
- `CRON_SECRET` (recommended): any long random string; Vercel uses it so only Vercel can trigger reminders
- `SITE_TIMEZONE` (optional): defaults to `America/Chicago`

Family admins can send a test email and preview who would get a reminder today on the Manage tab.

## Home screen and help

People can add Wishbook to their home screen (Help tab explains how). The **Help** tab is an FAQ
covering everything, including gift orchestrators. A footer on every page carries the privacy
statement and the note about store links.

## Gift orchestrators

An orchestrator manages budgets, including for people who don't use the app, such as grandparents.

- **Granting the role**: go to `/reset` (Organizer tools), enter the admin code and the person's
  name, and choose "Make a gift orchestrator." They'll see a **Budgets** tab the next time a page loads.
- **Outside givers**: on Budgets, add each outside giver (e.g. "Grandma & Grandpa Russell").
- **Budgets**: each orchestrator has a "Your household" budget per family member, and each outside
  giver has its own budget per family member. Type an amount and click Set; clear it to remove.
- **Claiming for someone**: on a person's list, orchestrators see a "Claim for" menu (Me or any
  outside giver) and an optional "Price paid." Everyone except the recipient sees
  "Claimed for Grandma & Grandpa Russell," so nobody doubles up.
- **Off-list gifts**: add gifts a giver chose themselves from the Budgets page.
- **Bought / Repaid**: mark gifts bought, and mark outside-giver gifts repaid when you're reimbursed.
- **Spreadsheet**: "Download spreadsheet" gives an Excel file with a Budgets summary and a Gifts detail sheet.
- **Privacy**: gifts *for* an orchestrator never appear on their Budgets page, shopping list, or spreadsheet.
  If two orchestrators plan gifts for each other, each sees only their own side.
- Five wrong PINs locks that name for 15 minutes.

## Starting fresh next year

In the Neon console (Vercel → Storage → your database → Open in Neon → SQL Editor):

```sql
TRUNCATE claims, group_gifts, group_members, allocations;
UPDATE items SET removed_at = now() WHERE removed_at IS NULL;
```

That clears all claims and empties everyone's lists while keeping accounts, PINs, outside givers, and budgets.
To also clear budgets, add `TRUNCATE budgets;`.

## Local development

```bash
cp .env.example .env.local   # fill in the values; DATABASE_URL can be your Neon URL
npm install
npm run dev
```
