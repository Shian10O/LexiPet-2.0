# LexiPet Community: independent offline EN + Chinese lexical candidate

**Not a release or a replacement authorization.** This dataset was independently built from three verified public source downloads. No ECDICT text, private learning records, model-generated definitions/pronunciations, paid dictionary API, external media, or software host was used. It does not establish semantic alignment between English and Chinese senses. The existing app is not modified. Missing Chinese or IPA remain missing.

## Rights and provenance

### `wordnet-en.json`
- Source: WordNet Release 3.0, copyright 2006 Princeton University, all rights reserved. Official archive: https://wordnetcode.princeton.edu/3.0/WordNet-3.0.tar.gz ; license: https://wordnet.princeton.edu/license-and-commercial-use . Full original `WORDNET-LICENSE.txt` is included and embedded in the JSON. Retain it, its disclaimer, and copyright statement with **every copy**, including modifications. Do not use Princeton/Princeton University in advertising or imply endorsement. This is a source attribution, not a product endorsement.
- Extracted original definitions, original logical synset identifiers (eight-digit offset plus `n/v/a/s/r`) and original `data.*` file. Headword index is derived from `index.*`; stable cross-POS ordering uses the original `index.sense` tagged-corpus count (descending), then sense number (ascending), then original index order. This is old corpus evidence, not current frequency/context ranking. All output senses have original sense-index rank evidence. Quoted usage-example suffixes were excluded; remaining definitions unchanged except trimming surrounding whitespace. Latin-script words/phrases and lowercase normalized keys, not all orthographies. No invented IPA.

### `wiktionary-zh.json`
- Attribution: Chinese Wiktionary contributors, via Wiktextract and Kaikki.org, source English sections `英語` and `英语`, extracted 2026-12-18 from the 2026-12-01 zhwiktionary dump. Each output sense/IPA source records the exact original entry title page link (see its revision history for contributing editors), immutable raw file SHA in the manifest, JSONL row and sense/gloss/sound sequence position (all 1-based), and sense ID where present. No per-page oldid was present in source; no oldid was fabricated. The dataset is a snapshot, not live wiki access.
- Sources: https://kaikki.org/zhwiktionary/ , https://kaikki.org/zhwiktionary/%E8%8B%B1%E8%AA%9E/index.html , https://kaikki.org/zhwiktionary/%E8%8B%B1%E8%AF%AD/index.html . Kaikki states distribution under Wiktionary licenses, see its copyright section. Source copyright: https://en.wiktionary.org/wiki/Wiktionary:Copyrights ; Wikimedia licensing terms: https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use ; CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/ . This adaptation elects CC BY-SA 4.0; include full `CC-BY-SA-4.0.txt`, attribution and source links, indicate our filtering/normalization changes, and redistribute adaptations of this data under CC BY-SA 4.0 (no additional legal/technological restrictions). The separately licensed app source need not be conflated with this lexical contribution. Keep this file distinct from WordNet. Attribution to Kaikki/Wiktextract welcomed as publisher/extractor; scholarly citation: Tatu Ylonen, *Wiktextract: Wiktionary as Machine-Readable Structured Data*, LREC 2022, pp. 1317–1325.
- Changes: merge two label-specific files from the same Chinese edition (their Chinese gloss text can independently use traditional or simplified writing; no script conversion). Retain only `lang_code=en` and exact expected language label, definitional Chinese glosses containing Han characters and actual slash/bracket-delimited IPA values. Deduplicate identical POS/gloss and identical IPA. Drop less relevant non-Latin headword formats, proper names/symbols/punctuation, `form_of`/`alt_of`/`no-gloss` and inline obvious example/quotation strings; do not copy examples, citations/attestations, media, external audio, etymological narratives or unrelated translation fields. POS mapping is in `build_lexicon.py`; unknown POS remains `unknown`. The original Chinese gloss is not rewritten, machine-translated, aligned to WordNet or corrected. Page-level source quality and copyright claims may vary; source license and deterministic filtering are verified, **not every individual page's legal authorship or dictionary correctness independently adjudicated**. Kaikki notes post-processing and occasional additional merged data; raw record provenance is retained and only the actual gloss/IPA fields are exported. Flag uncertain entries for review, never relabel data under an incompatible proprietary license.

### `community-pos.json`
Compact deterministic union of POS of the actual exported English and Chinese senses per normalized headword. This derivative index contains both source contributions; keep WordNet notice and CC BY-SA 4.0 attribution/license with it. Preserve `sourceLicenses` metadata and do not treat index as contextual sense alignment. It has 189,297 lookup keys. The EN and ZH JSON files remain distinctly licensed.

## Measured coverage (actual local output)
| Metric | Count |
|---|---:|
| WordNet headwords | 146,542 |
| WordNet senses | 206,107 (117,659 original synsets) |
| Chinese dictionary keys | 67,747 (65,389 have Chinese gloss; 11,744 have IPA) |
| Chinese glosses | 95,345 |
| IPA values | 21,392 (actual source, not synthesized) |
| English + Chinese overlap | 22,634 words |
| English + IPA overlap | 8,309 words |
| Chinese gloss without English WordNet entry | 42,755 words |
| Unique keys including IPA-only | 190,775 |

The fixed 42-word representative panel is declared in parser source before evaluation. It is a basic presence check, **not a comparison against ECDICT, modern-frequency coverage estimate, or quality benchmark**: English 42/42; Chinese 33/42; IPA 38/42. Missing Chinese in this panel: bad, hesitant, know, lantern, make, play, resilient, rival, use. Missing IPA: hesitant, lantern, read, resilient. The prior app's separately reviewed sources may complement these, but no unsupported fill is added here.

| User-tested word | WordNet senses | Chinese glosses | IPA values |
|---|---:|---:|---:|
| hesitant | 1 | 0 | 0 |
| resilient | 2 | 0 | 0 |
| fragile | 3 | 1 | 2 |
| gather | 11 | 1 | 2 |
| lantern | 1 | 0 | 0 |
| rival | 3 | 0 | 1 |
| versatile | 4 | 6 | 6 |

Example actual Chinese gloss: [fragile](https://zh.wiktionary.org/wiki/fragile) has a Chinese source definition and two actual source IPA values in this dataset; [versatile](https://zh.wiktionary.org/wiki/versatile) has several actual senses. These source entries are not hand-corrected; e.g. `gather` has an apparent typo in the extracted Chinese gloss, retained to avoid inventing source content. WordNet actual synset `03640988-n` defines `lantern`, but no Chinese/IPA data are present in the two selected Chinese files. Display missing as missing; never invent or imply English first sense equals Chinese first sense.

## Rebuild and verify
1. Place four source files in `raw/` using exact URLs/filenames in `manifest.json` or `build_lexicon.py` (three data downloads plus full CC license). Raw sources are omitted from this ZIP to reduce transfer size; exact SHA256/byte counts attached. As Kaikki URLs are rolling, later downloads may differ: parser intentionally refuses changed raw hashes. Preserve the frozen snapshot if rebuilding exactly; do not relax hashes or conflate a new snapshot.
2. `python3 build_lexicon.py --raw raw --out rebuilt`
3. `python3 qa_lexicon.py --raw raw --out rebuilt`

`qa-result.json` is the actual full replay result: 206,107 WordNet senses, all source ranking order; 95,345 Chinese glosses; 21,392 IPA values; 189,297 POS keys; every output definition/IPA traced back verbatim (trim) to exact downloaded record and position; raw and packaged license SHA checked; 12 malformed/unknown input checks; no fake entry for unknown. Does not claim browser/UI or all dictionary semantics are correct. Parent independent UI/node candidate decides integration. Uncompressed files are ~69.5MB; consider direct server-side local loading/caching rather than sending entire maps to browser. Data-only candidate has no runtime backend or network request.
