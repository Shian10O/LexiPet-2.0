import { tUi } from "../services/interfaceLanguage";
import React, { useState, useEffect } from "react";
import { CapturedWord, WordAnalysis } from "../types";
import { LexicalDefinition } from "./LexicalCard";
import ManualCollection from "./ManualCollection";
import WordAnalysisModal from "./WordAnalysisModal";
import DeleteContextButton, { DeleteContext } from "./DeleteContextButton";
import { collectionGroups } from "../services/collectionBrowsing";
import { contextsOf } from "../services/learning";

interface Props {
  onSaveInsight?: (
    wordId: string,
    contextId: string | undefined,
    analysis: WordAnalysis,
  ) => void;
  onDeleteContext: DeleteContext;
  words: CapturedWord[];
  // Added onReviewWord to Props to satisfy the component usage in App.tsx
  onReviewWord?: (word: CapturedWord) => void;
  onStartFeeding?: (ids: string[]) => void;
}

const Collection: React.FC<Props> = ({
  words,
  onReviewWord,
  onDeleteContext,
  onSaveInsight,
  onStartFeeding,
}) => {
  const [query, setQuery] = useState("");
  const [notesOnly, setNotesOnly] = useState(false);
  const [grouping, setGrouping] = useState<"cards" | "date" | "letter">(
    "cards",
  );
  const [chosen, setChosen] = useState<string[]>([]);
  const [selecting,setSelecting]=useState(false);
  const groups = collectionGroups(words, query, notesOnly, grouping);
  const visibleIds = [
    ...new Set(groups.flatMap(([, ws]) => ws.map((w) => w.id))),
  ];
  const selectedIds = chosen.filter((id) => words.some((w) => w.id === id));
  const selectGroup = (ids: string[], value: boolean) =>
    setChosen((old) =>
      value
        ? [...new Set([...old, ...ids])]
        : old.filter((id) => !ids.includes(id)),
    );
  const [selectedSnapshot, setSelectedWord] = useState<CapturedWord | null>(
    null,
  );
  const selectedWord = words.find((w) => w.id === selectedSnapshot?.id) || null;
  useEffect(() => {
    if (selectedSnapshot && !selectedWord) setSelectedWord(null);
  }, [selectedSnapshot, selectedWord]);
  const detailContext = selectedWord
    ? contextsOf(selectedWord).find(
        (context) => context.sentence === selectedWord.contextSentence,
      ) || contextsOf(selectedWord)[0]
    : undefined;

  if (words.length === 0) {
    return (
      <div>
        <ManualCollection />
        <div className="h-[60vh] flex flex-col items-center justify-center text-center max-w-md mx-auto">
          <div className="w-20 h-20 bg-slate-100 rounded-3xl flex items-center justify-center text-slate-300 mb-6">
            <i className="fas fa-box-open text-4xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-2"> {tUi("No saved words yet")} </h2>
          <p className="text-slate-500"> {tUi("Collect words in Forage or with the browser extension. Your original saved contexts will appear here.")} </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full collections-browser">
      <header className="collections-heading"><h2>{tUi("Saved collections")} <span>{words.length}</span></h2></header>
      <ManualCollection />
      <section aria-label={tUi("Browse collections")} className="collections-toolbar">
        <input
          aria-label={tUi("Search collections")}
          placeholder={tUi("Search words, notes or contexts")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full border rounded-xl p-3"
        />
        <div className="collection-filters">
          <label> {tUi("View")}{" "}
            <select
              aria-label={tUi("Collection view")}
              value={grouping}
              onChange={(e) => setGrouping(e.target.value as typeof grouping)}
              className="border rounded-lg p-2"
            >
              <option value="cards">{tUi("Cards")}</option>
              <option value="date">{tUi("By date")}</option>
              <option value="letter">{tUi("By letter")}</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={notesOnly}
              onChange={(e) => setNotesOnly(e.target.checked)}
            />{" "} {tUi("Words with Notes")} </label>
          <button type="button" aria-pressed={selecting} onClick={()=>{setSelecting(!selecting);setChosen([]);}}>{selecting?tUi("Done selecting"):tUi("Select words")}</button>
          {selecting && <button onClick={()=>selectGroup(visibleIds,true)}>{tUi("Select filtered (")}{visibleIds.length})</button>}
          {selectedIds.length>0 && <div className="collections-bulk" role="region" aria-label={tUi("Selected words")}><span>{selectedIds.length} {tUi("selected")}</span><button onClick={()=>setChosen([])}>{tUi("Clear selection")}</button>{onStartFeeding&&<button onClick={()=>onStartFeeding(selectedIds)}>{tUi("Start Feeding (")}{selectedIds.length})</button>}</div>}
        </div>
        {grouping !== "cards" && (
          <nav
            aria-label={
              grouping === "date" ? tUi("Date navigation") : tUi("Letter navigation")
            }
            className="flex flex-wrap gap-3"
          >
            {groups.map(([key]) => (
              <a key={key} href={"#collection-" + key}
                  onClick={()=>{const group=document.getElementById("collection-"+key);if(group instanceof HTMLDetailsElement)group.open=true;}} className="underline">
                {key}
              </a>
            ))}
          </nav>
        )}
        {!groups.length && <p role="status">{tUi("No collections match.")}</p>}
      </section>
      {groups.map(([group, groupWords]) => (
        <details
          key={grouping + group}
          id={"collection-" + group}
          open
          className="mb-5"
          data-collection-group={group}
        >
          {(
            <summary hidden={grouping === "cards"} className="font-semibold py-3">
              {group} · {groupWords.length} {tUi("words")} </summary>
          )}
          {grouping !== "cards" && (
            <label className="text-sm collection-group-select">
              <input
                type="checkbox"
                checked={groupWords.every((w) => selectedIds.includes(w.id))}
                onChange={(e) =>
                  (setSelecting(true),selectGroup(
                    groupWords.map((w) => w.id),
                    e.target.checked,
                  ))
                }
              />{" "} {tUi("Select all")} {groupWords.length} {tUi("words in")} {group}
            </label>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groupWords.map((word) => {
              const contexts = contextsOf(word);
              return (
                <div
                  key={word.id}
                  onClick={() => setSelectedWord(word)}
                  className="collection-word-card group bg-white p-6 rounded-3xl border border-slate-100 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-50/50 transition-all cursor-pointer relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-1 h-full bg-indigo-100 group-hover:bg-indigo-500 transition-colors"></div>
                  <div className="flex justify-between items-start mb-2">
                    {selecting && <input
                      type="checkbox"
                      aria-label={"Select " + word.word}
                      checked={selectedIds.includes(word.id)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => selectGroup([word.id], e.target.checked)}
                    />}
                    <h3 className="text-xl font-bold text-indigo-900">
                      {word.word}
                    </h3>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider text-right"> {tUi("Seen")} {word.encounterCount || contexts.length}×<br />
                      {new Date(
                        word.lastEncounteredAt || word.capturedAt,
                      ).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mb-4 line-clamp-1">
                    <LexicalDefinition
                      word={word.word}
                      initial={word.analysis.lexical}
                    />
                  </p>
                  <details className="collection-metadata"><summary>{tUi("Collection details")}</summary><div className="text-[10px] text-slate-400 mb-3"> {tUi("First collected")}{" "}
                    {new Date(
                      word.firstCollectedAt || word.capturedAt,
                    ).toLocaleDateString()}{" "} {tUi("· Last encountered")}{" "}
                    {new Date(
                      word.lastEncounteredAt || word.capturedAt,
                    ).toLocaleDateString()}
                  </div>
                  </details>{word.notes && (
                    <p className="text-sm mb-2">{tUi("Note:")} {word.notes}</p>
                  )}
                  {onStartFeeding && (
                    <button
                      className="collection-feed-link"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartFeeding([word.id]);
                      }}
                    > {tUi("Start Feeding")} </button>
                  )}
                  <div className="space-y-2">
                    {contexts.map((context,index) => (
                      <details key={context.id} open={index===0} className="collection-context"><summary>{index===0?tUi("Original context"):tUi("Another context · {date}",{date:new Date(context.collectedAt).toLocaleDateString()})}</summary><div
                        className="bg-slate-50 p-3 pr-12 relative rounded-xl border border-slate-100 group-hover:bg-indigo-50/50 transition-colors"
                      >
                        <p className="text-xs text-slate-500 italic leading-relaxed">
                          {context.sentence ||
                            tUi("Word only · add context before Feeding")}
                          {context.notes && (
                            <span className="block not-italic"> {tUi("Note:")} {context.notes}
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-2 not-italic">
                          {context.sourceKind === "generated"
                            ? tUi("Generated content")
                            : context.sourceKind === "manual"
                              ? tUi("User-provided context")
                              : context.sourceTitle || tUi("No source")}{" "}
                          · {new Date(context.collectedAt).toLocaleDateString()}
                        </p>
                        <span className="absolute right-2 top-2">
                          <DeleteContextButton
                            iconOnly
                            wordId={word.id}
                            contextId={context.id}
                            onDelete={onDeleteContext}
                          />
                        </span>
                      </div></details>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      ))}

      {selectedWord && (
        <WordAnalysisModal
          key={selectedWord.id + ":" + (detailContext?.id || "")}
          contextManagement={{
            wordId: selectedWord.id,
            onDelete: onDeleteContext,
          }}
          sourceTitle={detailContext?.sourceTitle || selectedWord.sourceTitle}
          sourceUrl={detailContext?.sourceUrl || selectedWord.sourceUrl}
          collectedAt={detailContext?.collectedAt || selectedWord.capturedAt}
          contextSentence={
            detailContext?.sentence || selectedWord.contextSentence
          }
          onSave={(analysis) =>
            onSaveInsight?.(selectedWord.id, detailContext?.id, analysis)
          }
          analysis={detailContext?.analysis || selectedWord.analysis}
          savedContexts={contextsOf(
            words.find((word) => word.id === selectedWord.id) || selectedWord,
          )}
          onClose={() => setSelectedWord(null)}
          // Link the review action to the provided onReviewWord prop
          onReview={() =>
            onStartFeeding
              ? onStartFeeding([selectedWord.id])
              : onReviewWord?.(selectedWord)
          }
          mode="COLLECTION"
        />
      )}
    </div>
  );
};

export default Collection;
