# Data attribution

- **ConceptNet 5.7** — Speer, Chin, Havasi. "ConceptNet 5.5: An Open Multilingual Graph of General Knowledge." Licensed CC BY-SA 4.0. https://conceptnet.io — https://creativecommons.org/licenses/by-sa/4.0/
- **List of Dirty, Naughty, Obscene, and Otherwise Bad Words (LDNOOBW)** — licensed CC BY 4.0. https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words — https://creativecommons.org/licenses/by/4.0/ — copied as `data/blocked-words.txt`.
- **wordfreq** — Robyn Speer. Code Apache-2.0, data CC BY-SA 4.0. https://github.com/rspeer/wordfreq — used to build `data/common-words.txt`.

`data/bridge/*` (`links.tsv.gz`, `words.txt`) is a derived work of ConceptNet and is shared under CC BY-SA 4.0. `data/common-words.txt` is a derived work of wordfreq's data and ConceptNet and is shared under CC BY-SA 4.0.

How they are built:

- `tools/conceptnet/build.ts` keeps English single words (3 to 12 letters) linked by selected relations with weight >= 1, drops words in `data/blocked-words.txt` (whole-word match) and words containing an entry of `data/strong-substrings.txt` (substring match), then repeatedly drops words with fewer than 8 links. The degree floor is 8, not the 5 first planned: 5 gave about 61,000 words, 12 about 11,000; 8 gives 25,076 words and 288,494 links.
- `tools/common-words.py` keeps wordfreq's top 20,000 English words that are in `data/bridge/words.txt`, with the same two filters: 10,414 words.
- `data/strong-substrings.txt` is our own short list of strong slurs and profanity that are never innocent inside another word. It also removes a few rare innocent words (for example niggard, retardation, shittah); that cost is accepted.
