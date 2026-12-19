# Font licences

Every font Doshy ships is under the SIL Open Font License 1.1 (OFL), which allows use, embedding, subsetting and redistribution with software. Nothing here is loaded from a CDN: the files are served by the app itself and cached by the offline worker.

| Font | Used for | Where it comes from | Licence |
|---|---|---|---|
| Newsreader (Production Type) | the display serif: titles, big numerals, the wordmark | `newsreader-subset.woff2` in this folder, loaded in `src/app/layout.tsx` with `next/font/local` | OFL 1.1, text in `OFL-Newsreader.txt`; no Reserved Font Name |
| Geist Sans and Geist Mono (Vercel) | the UI face and the data face | the `geist` npm package, loaded by `geist/font/sans` and `geist/font/mono` | OFL 1.1, `node_modules/geist/LICENSE.txt` |

## How `newsreader-subset.woff2` was made

From the upstream `Newsreader[opsz,wght].ttf` of the google/fonts repository (OFL), with fontTools 4.63:

```sh
fonttools varLib.instancer Newsreader.ttf wght=400:600 opsz=24 -o newsreader-opsz24.ttf
pyftsubset newsreader-opsz24.ttf \
  --unicodes="U+0020-007E,U+00A0-00FF,U+0100-017F,U+0218-021B,U+2013-2014,U+2018-201E,U+2022,U+2026,U+2032-2033,U+2212,U+2009,U+202F,U+20AC,U+2116" \
  --layout-features="kern,liga,tnum,pnum,case,locl,ccmp,mark,mkmk" \
  --flavor=woff2 --no-hinting --desubroutinize --output-file=newsreader-subset.woff2
```

The weight axis is kept from 400 to 600 and the optical size is fixed at 24 (the size of a panel title and a big reading), which is what the display text needs: 51 KB instead of the 132 KB of the full Latin file. Coverage: Basic Latin, Latin-1, Latin Extended-A, the Romanian comma-below letters (the Romanian letters a-breve, s-comma, t-comma included), general punctuation, quotes, the euro sign and the minus sign. Tabular figures (`tnum`) are kept for clocks and readings. A letter outside this set falls back to the serif of the system.

OFL 1.1 asks that a modified font keeps the licence and does not use a Reserved Font Name; Newsreader reserves none.
