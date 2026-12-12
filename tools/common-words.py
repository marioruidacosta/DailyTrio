# One-off: data/common-words.txt = top 20k English words (wordfreq) that are in data/bridge/words.txt
from wordfreq import top_n_list

with open("data/bridge/words.txt", newline="", encoding="utf-8") as f:
    vocab = set(f.read().split("\n")) - {""}
words = sorted(w for w in top_n_list("en", 20000) if w in vocab)
with open("data/common-words.txt", "w", newline="", encoding="utf-8") as f:
    f.write("\n".join(words) + "\n")
print(len(words))
