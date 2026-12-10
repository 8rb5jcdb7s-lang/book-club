import type { Metadata } from 'next'
import Link from 'next/link'

const DESCRIPTION =
  'Personals, Goodreads import, reader stats, a Club page and smarter search: everything new in Book Club v2.0.'

export const metadata: Metadata = {
  title: 'What’s new in v2.0',
  description: DESCRIPTION,
  openGraph: {
    title: '📚 Book Club v2.0 — “Personals”',
    description: DESCRIPTION,
    type: 'article',
  },
}

type Group = { emoji: string; title: string; items: string[] }

const NEW: Group[] = [
  {
    emoji: '📖',
    title: 'Personals',
    items: [
      'Every profile has a Personals shelf for books read outside the club, completely separate from club history, stats and picks.',
      'Add a book with the built-in search, then set finished or reading, a star rating, a finish date and a note.',
      'Each personal book has its own page: cover, synopsis, genre, the reader’s rating and note, and who else in the club has read it.',
      'Hover a cover for a quick preview; click it to open the page and edit your rating or note right there.',
      'Sort by recently finished, highest rated, title or author.',
    ],
  },
  {
    emoji: '📥',
    title: 'Goodreads import',
    items: [
      'Upload your library export (Goodreads → My Books → Import and export → Export Library) and your read and currently-reading shelves come in with ratings and finish dates.',
      'Reviews are opt-in, since everyone in the club can read them.',
      'Re-uploading a fresh export updates existing books instead of duplicating them.',
      'Each book is matched to our own catalogue for cover art, page count, synopsis and genre.',
      'Books read with the club are left out automatically; an earlier solo read of the same book stays.',
      'Anything that couldn’t be matched is marked “Needs a match”, with a one-step Fix match.',
    ],
  },
  {
    emoji: '🧠',
    title: 'Reader stats',
    items: [
      'A “What kind of reader you are” card: reader traits, total books and pages, average length and average rating.',
      'Charts for star spread, the decades your books were written in and most-read authors, plus your longest, shortest, oldest and newest.',
      'Hover or tap any bar, trait or extreme to see the covers behind it.',
      'Nothing depends on when a book was logged, so late or bulk-entered history doesn’t skew the numbers.',
    ],
  },
  {
    emoji: '👥',
    title: 'Club page',
    items: [
      'A new Club tab with a card for every member: what they’re reading on the side, reader traits, recent covers, club favourite and badges.',
      'A “Lately” feed of recent finishes, personal and club.',
    ],
  },
]

const IMPROVED: Group[] = [
  {
    emoji: '🔍',
    title: 'Search',
    items: [
      'Forgives spacing: “green lights” finds Greenlights.',
      'Typing an author’s full name lists their most-read books first.',
      'Handles authors and titles from other languages: Haruki Murakami, Jo Nesbø and Liu Cixin now match and show in English.',
      'Translated books get their English cover.',
    ],
  },
  {
    emoji: '🙋',
    title: 'Profiles',
    items: [
      'Personals take centre stage, directly under the header.',
      'Badges are compact tokens with a drop-down for the full list; hover one to see what earned it.',
      'Club sections fold away under an “In the club” heading.',
    ],
  },
  {
    emoji: '🗳️',
    title: 'Want to Read',
    items: [
      'Sort menu, with page count under each book.',
      'Upvote from a book’s own page as well as the list.',
      'You can’t upvote your own suggestion, and only the suggester can remove one.',
      'The home page button is now “Random from Want to Read”.',
    ],
  },
  {
    emoji: '✨',
    title: 'Everywhere',
    items: [
      'One house style for titles and author names, whatever source they came from.',
      'Pages lead with content: “add” forms sit behind a single + button.',
      'Two-column book page, a table view for History, a user menu and a footer on desktop.',
      'Reaction picker with a bigger grid and word search across all emojis.',
      'The home-screen icon badge counts new-book, someone-finished and deadline notifications.',
      'Profile pictures load faster.',
    ],
  },
]

const FIXED = [
  'Missing, broken and wrong-language cover art on imported books.',
  'A stale “you haven’t rated” banner on the home page.',
  'Covers cropped in the History table view.',
  'A shadow band under the most-liked quote, and covers cut off on hover, on Stats.',
  'Upvote buttons sitting at different heights on Want to Read.',
  'A vague “couldn’t save your vote” message, which now explains why.',
]

const NOTES = [
  'Goodreads offers no live sync. Re-upload your export to refresh your shelf.',
  'Finish dates only come across where Goodreads recorded one; you can set the rest by hand.',
]

function Cards({ groups }: { groups: Group[] }) {
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.title} className="card p-5 sm:p-6">
          <h3 className="font-serif text-xl font-semibold text-ink">
            <span aria-hidden className="mr-2">
              {group.emoji}
            </span>
            {group.title}
          </h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-stone-700 marker:text-accent">
            {group.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Heading({ tag, tone, children }: { tag: string; tone: string; children: string }) {
  return (
    <h2 className="section-title mb-3 flex items-center gap-2.5">
      <span className={`chip px-2.5 py-0.5 text-[11px] tracking-wider uppercase ${tone}`}>
        {tag}
      </span>
      {children}
    </h2>
  )
}

/** The release notes. Public, so the link opens from a text message. */
export default function WhatsNewPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="eyebrow">Release notes · December 10, 2026</p>
        <h1 className="page-title mt-1">📚 Book Club v2.0: “Personals”</h1>
        <p className="mt-2 text-lg text-stone-600">
          The biggest update since launch. Book Club now covers everything you read, not just what
          we read together.
        </p>
        <Link href="/" className="btn btn-primary mt-4">
          Open Book Club
        </Link>
      </header>

      <section>
        <Heading tag="New" tone="bg-sun">
          Features
        </Heading>
        <Cards groups={NEW} />
      </section>

      <section>
        <Heading tag="Improved" tone="bg-sky-200">
          Changes
        </Heading>
        <Cards groups={IMPROVED} />
      </section>

      <section>
        <Heading tag="Fixed" tone="bg-red-200">
          Bugs
        </Heading>
        <div className="card p-5 sm:p-6">
          <ul className="list-disc space-y-1.5 pl-5 text-stone-700 marker:text-accent">
            {FIXED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <Heading tag="Note" tone="bg-stone-200">
          Good to know
        </Heading>
        <div className="card p-5 sm:p-6">
          <ul className="list-disc space-y-1.5 pl-5 text-stone-700 marker:text-accent">
            {NOTES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="hint mt-3">To get started, open your profile and tap “+ Add a book”.</p>
        </div>
      </section>
    </div>
  )
}
