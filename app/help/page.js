import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth';
import Header from '@/components/Header';
import InstallPrompt from '@/components/InstallPrompt';

export const metadata = { title: 'Help · Wishbook' };

function Q({ q, children, open }) {
  return (
    <details className="faq" open={open}>
      <summary>{q}</summary>
      <div className="faq-body">{children}</div>
    </details>
  );
}

export default async function HelpPage() {
  const me = await getCurrentUser();
  return (
    <>
      <Header user={me} current="help" />
      <main className="page">
        <h1>How Wishbook works</h1>
        <p className="lede">
          Everyone keeps a wish list. Everyone else claims gifts from it. Nobody ever sees what’s been
          claimed or bought for them.
        </p>

        <nav className="toc" aria-label="On this page">
          <a href="#basics">The basics</a>
          <a href="#giving">Claiming gifts</a>
          <a href="#occasions">Occasions and reminders</a>
          <a href="#orchestrator">Gift orchestrators</a>
          <a href="#admin">Family admins</a>
          <a href="#install">Home screen</a>
          <a href="#privacy">Privacy and links</a>
          <a href="#trouble">Troubleshooting</a>
        </nav>

        <section id="basics" className="faq-group">
          <h2>The basics</h2>
          <Q q="How do I join my family?" open>
            <p>
              Go to <Link href="/register">Join your family</Link> and enter your family’s code, your name, and a
              4–8 digit PIN you’ll remember. You only need the family code once. After that you sign in with your
              name and PIN.
            </p>
            <p>Use the name your family knows you by, like “Grandma Jo” or “Ben R.”</p>
          </Q>
          <Q q="How do I make my wish list?">
            <p>
              Open <strong>My list</strong> and add each gift idea: a name, plus an optional store link, price,
              quantity, and notes such as size or color. You can edit or remove ideas anytime under <strong>Edit</strong>.
            </p>
            <p>
              Ask for more than one of something by setting <strong>How many</strong>, for example 3 books.
              Each can be claimed separately.
            </p>
          </Q>
          <Q q="What keeps the surprise?">
            <p>
              You never see claims on your own list: not who claimed something, not whether it was bought, and
              not gifts others planned for you that aren’t on your list. This is enforced on the server, so it
              can’t be revealed by peeking at the page.
            </p>
            <p>
              If you remove an idea someone already claimed, they still see it on their shopping list with a
              note that you took it off.
            </p>
          </Q>
          <Q q="Who can see my list?">
            <p>
              Only people in your family. Other families on this site can’t see your names, lists, or claims.
            </p>
          </Q>
        </section>

        <section id="giving" className="faq-group">
          <h2>Claiming gifts</h2>
          <Q q="How do I claim a gift for someone?">
            <p>
              On <strong>Family</strong>, pick a person and tap <strong>I’ll get this</strong> on an idea. If they
              asked for several, choose how many. Everyone except that person sees that it’s taken, so nobody buys
              a duplicate. Changed your mind? Tap <strong>Release my claim</strong>.
            </p>
          </Q>
          <Q q="How do group gifts work?">
            <p>
              For something big, open <strong>Split it with others</strong> and tap <strong>Start a group gift</strong>,
              with your share if you like. Others join from the same page and enter their own share. The page shows
              how much has been pledged against the price.
            </p>
            <p>
              The person who starts the group is its organizer and marks it bought. If the organizer leaves, the next
              person in the group takes over. When the last person leaves, the group closes.
            </p>
          </Q>
          <Q q="What is My shopping?">
            <p>
              Everything you’ve committed to, grouped by person, with a running total. Tap <strong>Mark bought</strong>{' '}
              as you go. Orchestrators also see gifts they arranged for grandparents or other outside givers here.
            </p>
          </Q>
        </section>

        <section id="occasions" className="faq-group">
          <h2>Occasions and reminders</h2>
          <Q q="Can I have lists for birthdays and other occasions?" open>
            <p>
              Yes. Everyone has a Christmas list, and you can add your <strong>birthday</strong> and any
              <strong> special occasions</strong>, such as a graduation, summer camp or a housewarming. Each occasion has
              its own list, and claims on one list don’t affect another.
            </p>
            <p>
              On <strong>My list</strong>, scroll to <strong>Your occasions</strong> and tap <strong>Add your birthday or an
              occasion</strong>. Choose <strong>One time</strong> (with a year) or <strong>Every year</strong>. Then use the
              chips at the top of My list to switch between your lists.
            </p>
          </Q>
          <Q q="Can parents set up occasions and lists for children?">
            <p>
              Yes. Family admins and gift orchestrators can add occasions for anyone in the family on the
              <strong> Occasions</strong> tab. They can also add gift ideas to someone’s list: open that person’s list from
              Family and use <strong>Add an idea</strong>. The person sees ideas added for them, but never who claims them.
            </p>
          </Q>
          <Q q="How do email reminders work?">
            <p>
              Add your email address under <strong>My list → Email reminders</strong>. Then Wishbook sends:
            </p>
            <ul>
              <li><strong>A reminder to you</strong> before your own occasions (starting 60 days before, by default) to add ideas
                to that list. It repeats once a week until you add an idea, then stops.</li>
              <li><strong>A heads-up to everyone else</strong> before someone’s occasion (starting 30 days before, by default),
                with a link to their list. It repeats every 10 days until you open that list, then stops.</li>
              <li><strong>Christmas reminders</strong> to everyone, on the same rules, starting 60 and 30 days before.</li>
            </ul>
            <p>
              You get at most one email a day, combining anything that’s due. Reminders for an occasion go to that
              person, so a child with an email address gets their own reminder to add ideas. Every email has a link to stop
              reminders, and you can turn them back on anytime.
            </p>
          </Q>
          <Q q="Can I change when reminders are sent?">
            <p>
              Yes. When adding or editing an occasion, open <strong>Reminder timing</strong> and change the number of days.
              Use 0 to skip a reminder. Family admins can turn Christmas reminders off on the Manage tab.
            </p>
          </Q>
          <Q q="What happens after an occasion?">
            <p>
              A one-time occasion moves to <strong>Past</strong>, and its list stays there for reference. For yearly
              occasions like birthdays, remove ideas you received so they don’t show as claimed next year.
            </p>
          </Q>
        </section>

        <section id="orchestrator" className="faq-group">
          <h2>Gift orchestrators</h2>
          <Q q="What is a gift orchestrator?" open>
            <p>
              An orchestrator is usually the parent who keeps track of the family’s gift spending. Orchestrators get
              a <strong>Budgets</strong> tab where they can:
            </p>
            <ul>
              <li>set a budget for each family member, for their own household and for each outside giver;</li>
              <li>add outside givers, such as grandparents, who don’t use the app;</li>
              <li>claim gifts from wish lists on an outside giver’s behalf;</li>
              <li>record gifts that aren’t on anyone’s list;</li>
              <li>track what’s bought and what grandparents have repaid; and</li>
              <li>see it all in a chart and download it as a spreadsheet.</li>
            </ul>
          </Q>
          <Q q="How do I become an orchestrator?">
            <p>
              A family admin turns it on for you in <strong>Manage</strong>. The person who starts a family is an
              orchestrator automatically. The Budgets tab appears the next time a page loads.
            </p>
          </Q>
          <Q q="How do I set up outside givers like grandparents?">
            <ol>
              <li>Open <strong>Budgets</strong> and scroll to <strong>Outside givers</strong> at the bottom.</li>
              <li>Type a name, such as “Grandma &amp; Grandpa Russell,” and tap <strong>Add giver</strong>.</li>
              <li>A new section for them appears, listing every family member.</li>
            </ol>
            <p>Outside givers don’t need an account, a code, or a PIN. They exist only for budgeting.</p>
          </Q>
          <Q q="How do budgets work?">
            <p>
              Each giver section lists every family member with a budget box. Type an amount and tap
              <strong> Set</strong>. Clear the box and tap Set to remove a budget.
            </p>
            <ul>
              <li><strong>Your household</strong> is your own spending. Gifts you claim with “I’ll get this” and your
                group-gift shares count against it automatically.</li>
              <li>Each <strong>outside giver</strong> has a separate budget per family member, for example $150 per
                grandchild from each set of grandparents.</li>
            </ul>
            <p>
              The bars show <strong>bought</strong> (dark), <strong>planned</strong> (light), and
              <strong> over budget</strong> (red). The numbers show how much is left, or how much you’re over.
            </p>
          </Q>
          <Q q="How do I claim a gift for the grandparents?">
            <ol>
              <li>Open the child’s list from <strong>Family</strong>.</li>
              <li>On the gift, choose the grandparents in the <strong>Claim for</strong> menu.</li>
              <li>Optionally enter the <strong>Price paid</strong>. Leave it blank to use the listed price.</li>
              <li>Tap <strong>Claim</strong>.</li>
            </ol>
            <p>
              Everyone except the child sees “Claimed for Grandma &amp; Grandpa Russell,” so nobody doubles up. The gift
              counts against that giver’s budget for that child. Orchestrators can <strong>Release</strong> it from the
              same page.
            </p>
          </Q>
          <Q q="What if the grandparents picked something themselves?">
            <p>
              On <strong>Budgets</strong>, use <strong>Add a gift that isn’t on a list</strong>. Choose who it’s from and
              who it’s for, describe it, and enter the amount. Tick <strong>Already bought</strong> if it is. It shows
              under that giver’s budget, and on the child’s page for other givers as “Also planned,” never for the child.
            </p>
          </Q>
          <Q q="How do Bought and Repaid work?">
            <p>
              Each gift in a budget has a <strong>Bought</strong> button. Gifts for outside givers also have a
              <strong> Repaid</strong> button. Use it if you buy the gift and the grandparents pay you back. The giver’s
              heading shows how much is still <strong>to be reimbursed</strong>. You can correct any amount in its box
              and tap <strong>Save</strong>.
            </p>
          </Q>
          <Q q="How do I download the spreadsheet?">
            <p>
              Tap <strong>Download spreadsheet</strong> at the top of Budgets. You get an Excel file with two sheets:
              <strong> Budgets</strong>, a summary for each giver and family member with totals, and <strong>Gifts</strong>,
              every planned gift with its amount, bought, and repaid status. It opens in Excel, Numbers, or Google Sheets.
            </p>
          </Q>
          <Q q="Can two people both be orchestrators?">
            <p>
              Yes. Each has their own “household” budget and they share the outside givers. Gifts for an orchestrator
              never appear on their own Budgets page, shopping list, or spreadsheet. If you plan something for your
              spouse, they won’t see it.
            </p>
          </Q>
          <Q q="Can I remove an outside giver?">
            <p>
              Yes, once they have no gifts. Remove or release their gifts first, then tap <strong>Remove</strong> next
              to their name. You can rename them anytime.
            </p>
          </Q>
        </section>

        <section id="admin" className="faq-group">
          <h2>Family admins</h2>
          <Q q="What does a family admin do?">
            <p>
              Admins get a <strong>Manage</strong> tab to change the family name and code, turn the orchestrator and
              admin roles on or off for anyone in the family, and set a new PIN for someone who forgot theirs. A family
              always keeps at least one admin. Manage never shows claims or gifts.
            </p>
          </Q>
          <Q q="How do I start a new family?">
            <p>
              Go to <Link href="/start">Start a family</Link>. You’ll need an invitation code from the person who runs
              this site. Choose your family’s name and a family code that’s hard to guess, then share the site link and
              your family code with your relatives. You become the family’s admin and orchestrator.
            </p>
          </Q>
        </section>

        <section id="install" className="faq-group">
          <h2>Put Wishbook on your home screen</h2>
          <InstallPrompt variant="help" />
          <Q q="iPhone or iPad">
            <p>Open the site in <strong>Safari</strong>, tap the <strong>Share</strong> button (a square with an arrow),
              scroll down, and tap <strong>Add to Home Screen</strong>.</p>
          </Q>
          <Q q="Android">
            <p>Open the site in <strong>Chrome</strong>, tap the menu (⋮), and choose <strong>Add to Home screen</strong>{' '}
              or <strong>Install app</strong>.</p>
          </Q>
          <Q q="Computer">
            <p>In Chrome or Edge, click the install icon at the right end of the address bar.</p>
          </Q>
          <p className="hint">The home-screen version is the same Wishbook, always up to date. There’s nothing to update.</p>
        </section>

        <section id="privacy" className="faq-group">
          <h2>Privacy and links</h2>
          <Q q="What do you do with my information?" open>
            <p>
              What you enter (names, wish lists, claims, budgets, occasion dates and email addresses) is used only to
              run Wishbook for your family. We don’t sell it, share it, or use it for advertising or any other purpose.
              It’s stored with the site’s hosting providers so the app can work, and reminder emails are sent through an
              email delivery service.
            </p>
            <p>PINs are stored scrambled (hashed), so no one, including the site owner, can read them. Your email address is
              visible only to you, and birthdays are saved without a birth year.</p>
          </Q>
          <Q q="Do links earn money?" open>
            <p>
              Some links to stores may earn the site owner a small commission when you buy something. It costs you
              nothing extra and doesn’t change what you see or which gifts anyone claims.
            </p>
          </Q>
        </section>

        <section id="trouble" className="faq-group">
          <h2>Troubleshooting</h2>
          <Q q="I forgot my PIN">
            <p>Ask your family admin. They can set a new PIN from <strong>Manage</strong>. Then change it to one you’ll
              remember under <strong>My list → Change your PIN</strong>.</p>
          </Q>
          <Q q="It says “Too many wrong PINs”">
            <p>After five wrong tries, that name is paused for 15 minutes. Wait, then try again, or ask your admin to set a new PIN.</p>
          </Q>
          <Q q="It asks for my family code when I sign in">
            <p>Someone in another family on this site has the same name as you. Enter your family code once to sign in.</p>
          </Q>
          <Q q="I got a new phone">
            <p>Just open the site and sign in with your name and PIN. Everything is still there.</p>
          </Q>
          <Q q="Someone already has my name">
            <p>Names must be different within a family. Add a last initial, like “Ben R.”</p>
          </Q>
        </section>
      </main>
    </>
  );
}
