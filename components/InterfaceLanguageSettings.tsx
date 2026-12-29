import React from "react";
import {
  getInterfaceLanguage,
  setInterfaceLanguage,
  tUi,
  useInterfaceLanguage,
} from "../services/interfaceLanguage";
export default function InterfaceLanguageSettings() {
  useInterfaceLanguage();
  return (
    <section className="space-y-3" aria-label={tUi("General")}>
      <h3>{tUi("General")}</h3>
      <label className="block text-sm">
        {tUi("Interface Language")}
        <select
          className="block border rounded-xl p-3 mt-2"
          value={getInterfaceLanguage()}
          onChange={(event) =>
            setInterfaceLanguage(event.target.value as "en" | "zh-CN")
          }
        >
          <option value="zh-CN">简体中文</option>
          <option value="en">English</option>
        </select>
      </label>
    </section>
  );
}
