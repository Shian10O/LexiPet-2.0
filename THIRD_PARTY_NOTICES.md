# Third-party notices — source release

The source archive contains application source, a dependency lockfile, licensed lexical data, fonts and icons, and an existing prebuilt Mini Lexi browser-extension pet. It does not ship `node_modules`, compiled application JS/CSS, the Node runtime installation, the generated local service, or the Windows helper executable. Downstream distributions must preserve notices for what they actually redistribute.

## Code and generated artifacts

The prebuilt `community-extension-base/pet.js` contains React and React DOM 19.3.0 and Scheduler 0.28.0 per the embedded React version, preserved upstream comments and the historical release lock; esbuild 0.25.0's generated helpers are also covered. See the self-contained [standalone extension notices](community-extension-base/THIRD_PARTY_NOTICES.txt); this notice accompanies that prebuilt source member and the generated extension ZIP. The embedded original visual material is not licensed by the upstream React or esbuild terms.

The inspected community application's browser JS includes React 19.3.0, React DOM 19.3.0, Scheduler 0.28.0, Zod 4.6.6, ts-fsrs 5.4.2, and generated Vite 6.4.6 / CommonJS and esbuild 0.25.0 helpers. Tailwind CSS 3.4.19 preflight and utilities are included in generated CSS. Exact upstream license texts are [here](public/third-party-licenses/NOTICE.txt), including the separate Tailwind preflight attribution. The local Node service imports external Zod; it does not embed the installed dependency modules. Node and pnpm are installed separately by the user. When shipping any other packaged build or installed dependency tree, inspect and include all applicable additional notices.

## Lexical data

- The alternate candidate excludes legacy ECDICT bytes. Princeton WordNet 3.0 English definitions retain the [full original license](public/WORDNET-LICENSE.txt).
- Chinese Wiktionary via Kaikki/Wiktextract, adapted English structured lexical data, two bilingual supplement entries, and the relevant contributions to the derived part-of-speech index preserve [CC BY-SA 4.0](public/CC-BY-SA-4.0.txt), source/contributor attribution, records and transformations. The POS index also retains WordNet applicable terms. See [lexical data notices](public/LEXICAL-DATA-LICENSES.txt) and the [source data attribution and reproducibility record](docs/licensed-dictionary/ATTRIBUTION-AND-QA.md). The built browser distribution also retains the attribution/manifest in its third-party-notice directory. Neither application NC nor reserved asset terms override these data licenses.

## Fonts and icons

- Nunito Sans: [existing original OFL notice](public/fonts/nunitosans-OFL.txt).
- Source Sans 3 Regular 3.052R: official unmodified Adobe release TTF, [original OFL](public/fonts/SourceSans3-3.052R-upstream-LICENSE.md) and [source/hash record](public/fonts/SourceSans3-3.052R-PROVENANCE.json). The older notice is preserved for historical reference; the exact upstream release notice travels with this font. The reserved font name and upstream terms remain in effect.
- Font Awesome Free 6.4.0: [original license](public/vendor/fontawesome-6.4.0/LICENSE.txt) and [package provenance](public/vendor/fontawesome-6.4.0/PROVENANCE.json), distinguishing icon artwork (CC BY 4.0), font files (SIL OFL 1.1) and code (MIT). The app's generic paw glyph from Font Awesome is not a claim of exclusive ownership by LexiPet.

Original project artwork and brand are addressed separately in the reserved material terms. A project name or design's presence here does not establish registered trademark status or independently establish ownership. These third-party rights remain unchanged by any application-specific restrictions.