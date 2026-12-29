# LexiPet · 词灵

[English](README.md) · [简体中文](README.zh-CN.md)

**Ever saved a word you understood perfectly, only to go blank when you actually wanted to use it?**

That kept happening to me. I'd collect words, but without the sentences where I found them, I couldn't quite make them my own.

So I built LexiPet: a little language buddy to help me keep words in context, try saying things my own way, and get a bit better together.

**[Try LexiPet in your browser ↗](https://lexipet-public-demo.onrender.com/)** · [Run the community edition locally](#run-locally)

![Feeding: making a saved English sentence your own, with Classic Lexi](docs/images/feeding-rewrite.png)

*Screenshots from the local Classic community edition, using sample English text.*

## From a word you've read to something you can say

- **Forage** — When a word catches your eye while reading, keep it with the sentence where you found it.
- **Feeding** — Recall the word, type it out, then try expressing the same idea in your own words.
- **Digestion** — Come back to the words that still don't quite stick.

Classic Lexi keeps you company along the way. The local dictionary includes English definitions, with Chinese meanings and pronunciation where available. Even when a word isn't in the dictionary, you can still keep its sentence and practise. [Dictionary credits](THIRD-PARTY.md).

<details>
<summary>See how a word goes from your reading to Lexi's collection</summary>

![Forage extension: a dictionary lookup for gather, Chinese meanings revealed, and the original reading context saved](docs/images/forage-extension.png)

![Saved collections: a saved word and its original sentence are ready for Feeding](docs/images/saved-collections.png)

</details>

## I'm still building it

I first shared LexiPet 2.0 here on GitHub. This little project has kept growing alongside my own learning. This repository is the local Classic community edition; the official website is maintained separately.

Want to try more of LexiPet and see how it works? Start with the **[official website ↗](https://lexipet-public-demo.onrender.com/)**. That's where to explore the public experience and find new public versions as they roll out.

I'll also share bits of the development journey on Xiaohongshu (小红书). Search for **十元Shian**.

If something feels confusing or you've got an idea for a better way to practise, I'd love to hear it. [Open an issue](https://github.com/Shian10O/LexiPet-2.0/issues).

## Run locally

The community edition is the Classic browser app with its companion extension, not the separate desktop pet. Core practice is free for personal learning. It runs on your own computer, with no LexiPet account or cloud sync.

<details>
<summary>Local installation, browser extension and optional AI</summary>

The project targets Node.js 24.x and pnpm 11.19.0. Tested on Windows with Node.js 24.24.0 using an offline package cache.

From the community source folder:

```bash
pnpm install --frozen-lockfile
pnpm run build
pnpm start
```

Open **[http://127.0.0.1:4240](http://127.0.0.1:4240)**.

For the browser extension:

1. In **Forage → Browser Extension**, download and extract the ZIP.
2. In Chrome, open `chrome://extensions`, enable Developer mode, and choose **Load unpacked**. Select the extracted folder containing `manifest.json`.
3. Refresh LexiPet and click **Connect extension**. You can also paste text directly into Forage.

**Optional AI:** In **Settings → AI API Key**, choose OpenAI or Zhipu and enter your own model ID and API key once. The paired extension uses the same local connection. Keys are session-only unless secure storage is available. AI actions send selected input to your provider; its fees and limits may apply.

Your learning stays in this browser. Export a Learning Backup in Settings before clearing site data or changing devices.

</details>

## License

LexiPet is source-available, not open source. Personal noncommercial use and self-modification are free. Noncommercial source-only forks may be shared with notices intact and replacement branding and artwork. Commercial use or other package redistribution needs written permission; GitHub’s normal platform rights remain unchanged.

See [code license](LICENSE), [visuals and brand](ASSET-LICENSE), and [third-party notices](THIRD-PARTY.md). Third-party licenses are unaffected.