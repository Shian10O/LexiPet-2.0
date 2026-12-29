import { tUi } from "../services/interfaceLanguage";
import { splitSentences } from "../services/learning";
import { savedContextsFor } from "../services/savedContexts";
import React, { useState, useRef, useEffect } from "react";
import {
  quickLookup,
  speakText,
  generatePassageTitle,
} from "../services/geminiService";
import { CapturedWord, WordAnalysis, Passage } from "../types";
import WordAnalysisModal from "./WordAnalysisModal";

import type { LexicalEntry } from "../services/lexical";

interface Props {
  initialPassage?: Passage;
  onCapture: (word: CapturedWord) => void;
  onSavePassage: (title: string, content: string) => Passage;
  onFeast:(p:Passage)=>void;onWriting:(p:Passage)=>void;
  capturedWords: CapturedWord[];
  onOpenConnections: () => void;
  onBackup: () => void;
}

const Reader: React.FC<Props> = ({
  initialPassage,
  onCapture,
  onSavePassage,
  onFeast,onWriting,
  capturedWords,
  onOpenConnections,
  onBackup,
}) => {
  const lookupGeneration = useRef(0);
  useEffect(() => { if (initialPassage) { lookupGeneration.current++; setContent(splitSentences(initialPassage.content)); setSavedPassage(initialPassage); setSelectedQuickView(null); setIsAnalyzing(false); setLookupError(""); setInputText(""); } }, [initialPassage?.id]);
  const [savedPassage,setSavedPassage]=useState<Passage>();
  const [lookupError, setLookupError] = useState("");
  const [inputText, setInputText] = useState("");
  const [content, setContent] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedQuickView, setSelectedQuickView] = useState<{
    word: string;
    definition: string;
    phonetic: string;
    lexical: LexicalEntry;
  } | null>(null);
  const [selectedText, setSelectedText] = useState("");
  const [activeSentence, setActiveSentence] = useState("");
  const privateBeta = import.meta.env.VITE_PRIVATE_BETA === "1";
  const handleProcessText = async () => {
    if (!inputText.trim()) return;
    setIsAnalyzing(true);
    try {
      const title = await generatePassageTitle(inputText);
      const sentences = splitSentences(inputText);
      setContent(sentences);
      setSavedPassage(onSavePassage(title, inputText));
      setInputText("");
    } catch (e) {
      console.warn("Local reader could not process this input.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleProcessText();
    }
  };

  const handleWordClick = async (word: string, sentence: string) => {
    const cleanWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
    if (!cleanWord || cleanWord.length < 2) return;

    const run = ++lookupGeneration.current;
    setLookupError("");
    setIsAnalyzing(true);
    setActiveSentence(sentence);
    setSelectedText(cleanWord);
    speakText(cleanWord);

    try {
      const result = await quickLookup(cleanWord);
      if (run === lookupGeneration.current) setSelectedQuickView(result);
    } catch (error) {
      if (run === lookupGeneration.current)
        setLookupError(
          error instanceof Error ? error.message : tUi("Dictionary lookup failed"),
        );
    } finally {
      if (run === lookupGeneration.current) setIsAnalyzing(false);
    }
  };

  const handleConfirmCapture = (details?: WordAnalysis) => {
    if (!selectedQuickView) return;
    onCapture({
      id: crypto.randomUUID(),
      word: selectedQuickView.word,
      originalForm: selectedQuickView.word,
      source: "reader",
      sourceTitle: "Forager",
      contextSentence: activeSentence,
      definition: selectedQuickView.definition,
      analysis: details || {
        word: selectedQuickView.word,
        definition: selectedQuickView.definition,
        phonetic: selectedQuickView.phonetic,
        lexical: selectedQuickView.lexical,
        morphology: "",
        usageNuance: "",
        relatedWords: [],
        exampleSentence: "",
        synonyms: [],
        antonyms: [],
      },
      capturedAt: Date.now(),
      isReviewed: false,
    });
    setSelectedQuickView(null);
  };

  return (
    <div className="w-full space-y-6">
      {lookupError && (
        <p role="alert" className="text-red-700 bg-red-50 p-4 rounded-xl">
          {tUi(lookupError)}
        </p>
      )}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
        <h2 className="text-xl font-bold text-indigo-900 mb-4 flex items-center gap-2">
          <i className="fas fa-feather-alt text-indigo-400"></i> {tUi("Paste a Passage")} </h2>
        {content.length === 0 ? (
          <div className="space-y-4">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={tUi("Paste article text here... (Enter to Process)")}
              className="w-full h-40 p-5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all text-slate-700 leading-relaxed"
            />
            <div className="flex justify-end">
              <button
                onClick={handleProcessText}
                disabled={!inputText.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-xl font-bold transition-all shadow-lg shadow-indigo-100 disabled:opacity-50"
              > {tUi("Start Foraging")} </button>
            </div>
          </div>
        ) : (
          <div className="relative group">
            <div className="absolute -top-4 -right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={() => setContent([])}
                className="bg-white border border-slate-200 text-red-500 w-10 h-10 rounded-full shadow-sm flex items-center justify-center hover:bg-red-50"
              >
                <i className="fas fa-trash"></i>
              </button>
            </div>
            <div
              data-lookup-region
              className="bg-white rounded-2xl leading-loose text-xl text-slate-700 selection:bg-indigo-100"
            >
              <ReadingText sentences={content} capturedWords={capturedWords} onWordClick={(word,sentence)=>void handleWordClick(word,sentence)} />
            </div>
          </div>
        )}
      </div>

      {isAnalyzing && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white px-10 py-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4">
            <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="font-bold text-indigo-900">{tUi("Loading Dictionary...")}</p>
          </div>
        </div>
      )}

      {selectedQuickView && (
        <WordAnalysisModal
          mode="FORAGE"
          selectedText={selectedText}
          savedContexts={savedContextsFor(
            capturedWords,
            selectedQuickView.word,
            selectedQuickView.lexical.lemma,
          )}
          contextSentence={activeSentence}
          analysis={{
            word: selectedQuickView.word,
            definition: selectedQuickView.definition,
            phonetic: selectedQuickView.phonetic,
            lexical: selectedQuickView.lexical,
            morphology: "",
            usageNuance: "",
            relatedWords: [],
            exampleSentence: activeSentence,
            synonyms: [],
            antonyms: [],
          }}
          onCapture={handleConfirmCapture}
          onClose={() => setSelectedQuickView(null)}
        />
      )}
    </div>
  );
};

export default Reader;

export function ReadingText({sentences,capturedWords=[],onWordClick}:{sentences:string[];capturedWords?:CapturedWord[];onWordClick:(word:string,sentence:string)=>void}) {
 const selectedText=()=>{const selection=window.getSelection();return(selection?.rangeCount?selection.getRangeAt(0).cloneContents().textContent||"":"").replace(/\s+/g," ").trim();};
 return <>
              {sentences.map((sentence, sIdx) => (
                <span
                  key={sIdx}
                  className="mr-1"
                  onMouseUp={(event) => {
                    const selection = window.getSelection();
                    const selected = selectedText();
                    if (
                      document.documentElement.dataset.lexipetSiteLookup ===
                        "true" &&
                      selected
                    )
                      return;
                    if (
                      selected.includes(" ") &&
                      selected.length <= 160 &&
                      selection?.anchorNode &&
                      selection?.focusNode &&
                      event.currentTarget.contains(selection.anchorNode) &&
                      event.currentTarget.contains(selection.focusNode)
                    ) {
                      onWordClick(selected, sentence);
                    }
                  }}
                >
                  {sentence.split(/\s+/).map((word, wIdx) => {
                    const clean = word
                      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "")
                      .toLowerCase();
                    const captured = capturedWords.some(
                      (cw) => cw.word.toLowerCase() === clean,
                    );
                    return (
                      <button type="button"
                        key={wIdx}
                        onClick={() => {
                          if (!selectedText().includes(" "))
                            onWordClick(word, sentence);
                        }}
                        className={`cursor-pointer px-1 rounded transition-colors inline-block ${captured ? "bg-indigo-100 text-indigo-700 font-bold" : "hover:bg-indigo-50 hover:text-indigo-600"}`}
                      >
                        {word}{" "}
                      </button>
                    );
                  })}
                </span>
              ))}

</>;
}
