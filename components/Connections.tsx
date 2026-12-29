import CommunityAiSettings from "./CommunityAiSettings";
import {PUBLIC_DEMO} from "../services/deploymentPolicy";
import InterfaceLanguageSettings from "./InterfaceLanguageSettings";
import detailedGuide from "../docs/guides/LexiPet-v4.0-User-Guide.md?url";
import { tUi } from "../services/interfaceLanguage";
import React, { useState } from "react";
import { CapturedWord } from "../types";
import { parseBackup, Backup } from "../services/backup";

export default function Connections({onBackup,onRestore,relationshipPreview,onRestartTutorial}:{words:CapturedWord[];onImport:(words:CapturedWord[])=>void;onClose:()=>void;onBackup:()=>void;onRestore:(backup:Backup)=>void;relationshipPreview?:React.ReactNode;dataOnly?:boolean;onRestartTutorial?:()=>void}) {
 const [message,setMessage]=useState("");const [error,setError]=useState("");const [backup,setBackup]=useState<Backup|null>(null);const dataOnly=true;
  const restoreTools = (
    <>
      {" "}
      <label className="block text-sm"> {tUi("Restore a Learning Backup")} <input
          type="file"
          accept="application/json,.json"
          onChange={async (e) => {
            setBackup(null);
            setError("");
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 20 * 1024 * 1024) {
              setError(tUi("The backup is larger than 20 MB."));
              return;
            }
            try {
              setBackup(parseBackup(await file.text()));
            } catch {
              setError(
                tUi("This is not a valid LexiPet backup. Existing data was not changed."),
              );
            }
          }}
          className="block mt-2"
        />
      </label>
      {backup && (
        <div className="bg-amber-50 p-4 rounded-xl space-y-3">
          <p> {tUi("This backup contains")} {backup.words.length} {tUi("collected items and")}{" "}
            {backup.passages.length} {tUi("passages. Restoring it replaces current learning data. Export the current data first.")} </p>
          <button
            onClick={() => {
              onRestore(backup);
              setBackup(null);
              setMessage(tUi("Backup restored."));
            }}
            className="border px-4 py-2 rounded-xl"
          > {tUi("Restore This Backup")} </button>
        </div>
      )}
    </>
  );
  const backupTools = (
    <section className="border-t pt-4 space-y-3">
      <p className="text-sm text-slate-500"> {tUi("Save your words, contexts, practice history and pet progress as a local file. Use it to restore learning data or move browsers; this is not a progress report.")} </p>
      <button onClick={onBackup} className="text-indigo-600 underline">
        {dataOnly ? tUi("Export Learning Backup") : tUi("Download Learning Backup")}
      </button>
      {dataOnly ? (
        <details className="backup-advanced">
          <summary>{tUi("Advanced / Restore from Backup")}</summary>
          {restoreTools}
          {relationshipPreview}
        </details>
      ) : (
        restoreTools
      )}
    </section>
  );
    return (
      <section className="personal-settings" aria-label={tUi("Settings")}>
        <header>
          <h2>{tUi("Settings")}</h2>
        </header>
        <InterfaceLanguageSettings/><CommunityAiSettings/><h3>{tUi("Data & Backup")}</h3>
        {message && <p role="status">{tUi(message)}</p>}
        {error && <p role="alert">{tUi(error)}</p>}
        {backupTools}
        {onRestartTutorial && (
          <section aria-label={tUi("Usage Help")}>
            <h3>{tUi("Usage Help")}</h3>
            <div className={PUBLIC_DEMO ? "mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" : "mt-3 grid grid-cols-2 gap-2"}>
              <button type="button" className="rounded-xl border px-2 py-3 text-center text-sm" onClick={onRestartTutorial}>
                {tUi("Restart Tutorial")}
              </button>
              <a className="rounded-xl border px-2 py-3 text-center text-sm" href={detailedGuide} target="_blank" rel="noopener noreferrer">
                {tUi("Detailed Guide")}
              </a>

            </div>
          </section>
        )}
      </section>
    );
}
