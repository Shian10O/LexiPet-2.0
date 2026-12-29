import {LocalCaptureContext}from "../services/localCapture";
import {useContext}from "react";
import { tUi } from "../services/interfaceLanguage";
import React, { useState } from "react";
/** Uses the same validated collection bridge. A click is explicit save consent. */
export default function ManualCollection() {
  const localCapture=useContext(LocalCaptureContext);
  const [word, setWord] = useState(""),
    [sentence, setSentence] = useState(""),
    [notes, setNotes] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || busy) return;
    setBusy(true);
    setStatus("");
    try {
      const lookup = await fetch(
        "/api/extension/lookup?word=" + encodeURIComponent(word.trim()),
      );
      const entry = await lookup.json();
      if (!lookup.ok)
        throw Error(entry.error || tUi("Dictionary unavailable. Please retry."));
      if (entry.validation?.status === "invalid")
        throw Error(entry.validation.message);
      if(localCapture){const at=Date.now(),id=crypto.randomUUID(),text=sentence.trim(),form=word.trim();localCapture({id,word:entry.lemma||form,originalForm:form,definition:entry.definition||"",phonetic:entry.phonetic||"",contextSentence:text,notes:notes.trim(),capturedAt:at,isReviewed:false,learningState:"foraged",analysis:{word:entry.lemma||form,definition:entry.definition||"",phonetic:entry.phonetic||"",lexical:entry.lexical,morphology:"",usageNuance:"",exampleSentence:text,relatedWords:[],synonyms:[],antonyms:[]},contexts:text?[{id:crypto.randomUUID(),sentence:text,collectedAt:at,sourceKind:"manual",sourceTitle:"User-provided context",notes:notes.trim()}]:[]});setStatus(tUi("Saved. This collection will appear below after sync."));setWord("");setSentence("");setNotes("");return;}
      const response = await fetch("/api/extension/captures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: crypto.randomUUID(),
          word: entry.lemma || word.trim(),
          originalForm: word.trim(),
          definition: entry.definition || "",
          phonetic: entry.phonetic || "",
          contextSentence: sentence.trim(),
          notes: notes.trim(),
          sourceTitle: sentence.trim() ? tUi("User-provided context") : "",
          sourceUrl: "",
          sourceKind: sentence.trim() ? "manual" : "word-only",
          capturedAt: Date.now(),
          confirmUncertain: true,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || tUi("Save failed. Your text is kept."));
      setStatus(tUi("Saved. This collection will appear below after sync."));
      setWord("");
      setSentence("");
      setNotes("");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : tUi("Save failed. Your text is kept."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="border rounded-2xl p-4 mb-5">
      <summary>{tUi("Add a word, context or note")}</summary>
      <form onSubmit={save} className="space-y-2 mt-3">
        <input
          aria-label={tUi("Word to collect")}
          required
          maxLength={100}
          value={word}
          onChange={(e) => setWord(e.target.value)}
          placeholder={tUi("Word")}
          className="border rounded-xl p-2 w-full"
        />
        <textarea
          aria-label={tUi("Your collection context")}
          maxLength={5000}
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder={tUi("Your context · optional")}
          className="border rounded-xl p-2 w-full"
        />
        <textarea
          aria-label={tUi("Collection note")}
          maxLength={5000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={tUi("Private note · optional")}
          className="border rounded-xl p-2 w-full"
        />
        <button
          type="submit"
          disabled={busy}
          className="border rounded-xl px-4 py-2"
        >
          {busy ? tUi("Saving…") : tUi("Save collection")}
        </button>
      </form>
      {status && (
        <p role="status" className="text-sm mt-2">
          {status}
        </p>
      )}
    </details>
  );
}
