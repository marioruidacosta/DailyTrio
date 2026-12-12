# One-off: data/common-words.txt = top 20k English words (wordfreq) that are in data/bridge/words.txt
from wordfreq import top_n_list

with open("data/bridge/words.txt", newline="", encoding="utf-8") as f:
    vocab = set(f.read().split("\n")) - {""}


def read_list(path):
    with open(path, newline="", encoding="utf-8") as f:
        return [w.strip().lower() for w in f.read().split("\n") if w.strip()]


# Same rules as tools/conceptnet/build.ts: blocked words match whole words, strong substrings match anywhere.
blocked = set(read_list("data/blocked-words.txt"))
strong = read_list("data/strong-substrings.txt")
words = sorted(
    w for w in top_n_list("en", 20000)
    if w in vocab and w not in blocked and not any(s in w for s in strong)
)
with open("data/common-words.txt", "w", newline="", encoding="utf-8") as f:
    f.write("\n".join(words) + "\n")
print(len(words))
