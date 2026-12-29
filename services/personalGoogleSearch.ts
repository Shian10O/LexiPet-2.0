import {googleContext,isGoogleSearchKey} from "./googleSearch";
export {googleContext,isGoogleSearchKey};
export const personalPresets=[{id:"roots",label:"Roots & Core Meaning"},{id:"context",label:"Meaning in Context"},{id:"usage",label:"Usage & Alternatives"},{id:"background",label:"Background & Facts"}] as const;
export type PersonalPreset=(typeof personalPresets)[number]["id"];
export function personalQuery(_selection:string,_question="",_context="",_preset?:PersonalPreset):never{throw Error("External Google AI is unavailable in Community.")}
export function googleSearchUrl(_selection:string,_question="",_context=""):never{throw Error("External Google AI is unavailable in Community.")}
export function presetUrl(_preset:PersonalPreset,_selection:string,_context="",_question=""):never{throw Error("External Google AI is unavailable in Community.")}
