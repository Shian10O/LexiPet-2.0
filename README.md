# LexiPet · 词灵

**Turn words you find into language you can use — one bite at a time.**

![The public v2.0 Feeding interface: sentence typing, a companion pet, and a visual keyboard](assets/feeding-v2.png)

## What is LexiPet?

Looking up a word is easy. Coming back to practise it is harder — and vocabulary notebooks can quietly gather dust.

LexiPet turns passages you actually read into material for active practice. Collect a word with its original sentence, type the sentence, and explore new ways to express its meaning. A little pet gives the process a playful metaphor: forage for language, feed it through practice, and digest the difficult parts.

## How public v2.0 works

**Paste a passage → click a word → Forage Word → Feeding → practise again**

1. Open **Forager** and paste something you want to read.
2. Click a word for a quick definition and pronunciation; choose **Forage Word** to keep it with its sentence.
3. Visit **Feeding & Digestion** and type the original sentence. Letters change colour as you go.
4. Revisit practised words in **Exercise Room** and **Archive**, or try longer writing in **Writing Clinic**.

Your words, passages, and pet state are saved in this browser. Public v2.0 does not provide accounts or cloud sync.

## Main features

| Place | What you can do in v2.0 |
| --- | --- |
| **Forager** | Read pasted text, look up words, hear pronunciation, and save words with their original sentences. |
| **Feeding / Digestion** | Type collected sentences; see a typing-error heatmap and explore AI-generated root/affix practice. |
| **Exercise Room** | Practise reviewed words through copying, recall, context and listening; practise sentences and troublesome letter patterns. |
| **Archive** | Reopen practised words and saved passages, including longer passage-typing practice. |
| **Writing Clinic** | Use an optional AI-assisted workflow to deconstruct, rephrase, reconstruct and apply longer writing. |

AI-generated definitions, morphology and writing feedback can be imperfect; treat them as assistance rather than authoritative references.

## A look inside

![The public v2.0 Forager with a word collected from a sample passage](assets/forage-v2.png)

These screenshots show the actual public v2.0 interface with sample material. They are not mockups of the newer version.

## Try v2.0 locally

This public version runs as a local web app. You need Node.js/npm and your own [Gemini API key](https://ai.google.dev/gemini-api/docs/api-key) for its AI-backed lookup and writing functions.

```sh
npm install
```

Create a `.env.local` file in the project folder:

```dotenv
GEMINI_API_KEY=your_own_key_here
```

Then start the app:

```sh
npm run dev
```

Open **http://localhost:3000**. Keep `.env.local` private. In v2.0, Vite embeds the key into browser code: use this setup for your own local testing, and do not publish a build containing your key. The existing AI integration uses Gemini preview models, so availability depends on your provider access.

## Public version notice

**This repository contains the public v2.0 version of LexiPet.**  
**LexiPet is still actively evolving.**

Current development and testing explore browser-based word capture through an extension, spaced review and memory support, deeper rewrite practice, and richer companion interaction. Those capabilities are not all part of this public v2.0 snapshot.

## Follow the project

For now, development updates are shared on [小红书 / Xiaohongshu](https://www.xiaohongshu.com/user/profile/5fd37e64000000000100a52b). Future website, public app and community links will be added here when they are available.

## License

No `LICENSE` file is currently included in this repository. The author has not yet specified code reuse permissions.
