---
name: dictionary-duplicate-lemmas
description: Before adding a new dictionary word, grep the seed for the lemma — many "tech/everyday" words already exist at earlier levels and a duplicate `fi` entry silently double-counts in the deck
metadata:
  type: reference
---

When extending `data/dictionary.seed.json` with a new level, the integrity tests
do NOT catch duplicate `fi` lemmas (two entries with the same Finnish word at
different ids/levels). A duplicate quietly creates two deck items for one word —
bad for SRS and the verb-form generator. ALWAYS grep the seed for each candidate
lemma before authoring it.

**Caught at L20 (communication theme):** `avata`(v51), `sulkea`(v52),
`toimia`(v122), `kuva`(n160), `hidas`(a50), `nopea`(a19), `tyhjä`(a56) already
existed. Fix: drop the new duplicate, reuse the existing id in sentences/texts
`uses`, and leave a gap in the id sequence (gaps are fine; collisions are not).

**Structural trap, same session:** the seed is split into named sections
(`pronouns` / `verbs` / `nouns` / `adjectives` / `function_words`), each a
separate array — NOT one flat list. New words must go in their POS section or the
loader (`flattenDictionary`, reads each named section) drops them. It still parses
as JSON, so the only signal is the curriculum/coverage tests. Insert verbs before
the verbs `]`, adjectives before the adjectives `]`, etc.

Related: [[prompt-answer-coverage]], [[wrong-match-collisions]].
