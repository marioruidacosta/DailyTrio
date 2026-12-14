const BASE = 'https://marioruidacosta.github.io/DailyTrio'

const HOW_TO_PLAY = [
  ['Secret Rule', 'A hidden rule decides which words or numbers fit. Test items to see if they fit, then say which of the check items fit.'],
  ['Glyph', 'Invented symbols stand for words. Study the examples, work out the dictionary, then translate the target by tapping words.'],
  ['Bridge', 'Connect the start word to the target word with a chain of related words, at most 4 links. Rejected links cost nothing.'],
  ['First Line', 'Name the book from its opening line. Clues unlock as you miss: the initials, the decade, the country. You have 6 guesses.'],
  ['Shelf Order', 'Put five books in the order they were first published. You have 4 tries, and each try shows which books sit in the right place.'],
] as const

const CREDITS = [
  'ConceptNet 5.7, by Speer, Chin and Havasi, licensed CC BY-SA 4.0 (conceptnet.io).',
  'wordfreq, by Robyn Speer, data licensed CC BY-SA 4.0.',
  'List of Dirty, Naughty, Obscene, and Otherwise Bad Words (LDNOOBW), licensed CC BY 4.0.',
  'Photo check: nsfw_model by GantMan and contributors, MobileNetV2 224, MIT licence (github.com/GantMan/nsfw_model).',
  'Book titles, authors and publication years: Wikidata (CC0).',
  'Opening lines of public-domain books, checked against Project Gutenberg texts.',
]

const LINKS = [
  ['Privacy policy', `${BASE}/privacy.html`],
  ['Terms of use', `${BASE}/terms.html`],
  ['How to delete your account', `${BASE}/delete-account.html`],
] as const

/** Same content as the Android About screen, plus the iPhone sign-in note. */
export function AboutScreen() {
  return (
    <main className="screen about">
      <h1>About</h1>
      <h2>How to play</h2>
      {HOW_TO_PLAY.map(([title, body]) => (
        <section key={title}>
          <h3>{title}</h3>
          <p>{body}</p>
        </section>
      ))}
      <p>New puzzles appear every day at 00:00 UTC. The server checks every answer and scores it.</p>
      <p>On iPhone, the Home Screen app keeps its own sign-in: sign in once inside it.</p>
      <h2>Credits</h2>
      {CREDITS.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <nav aria-label="Legal" className="about-links">
        {LINKS.map(([label, href]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-block">
            {label}
          </a>
        ))}
      </nav>
    </main>
  )
}
