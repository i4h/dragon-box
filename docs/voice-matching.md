# How well the voice matching works

Measured on open recordings of real people (Google Speech Commands v0.02, CC BY 4.0,
not included here): 80 people who were not used for tuning, 240 phrases of three
words. Four recordings teach the voice, a fifth is the try. "Noisy" adds room noise,
about 12 dB below the voice, to the try only. The people are mostly adults, so for a
child these numbers are a guide, not a promise.

Share of tries that open the box:

| | before, at 40 | now, at 45 | now, noisy, at 45 |
|---|---|---|---|
| right person, right words | 95% | 97% | 81% |
| right person, wrong words | 74% | 3% | 3% |
| other person, right words | 70% | 13% | 7% |

What changed:

- Each recording's features are brought to the same scale, and how the sound changes
  counts as well as the sound itself.
- His words played backwards serve as a yardstick for "something else".
- The voice is judged by its overall sound as well as its pitch.
- "Louder, please" for a normal voice became rarer: refused setups fell from 60 to 9 of 240.
- Scores are spread out. **They cannot be compared with earlier ones.**
