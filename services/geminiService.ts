
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { ErrorRecord, WordAnalysis } from '../types';

let isQuotaExceeded = false;

export const checkQuotaStatus = () => isQuotaExceeded;

export const stopAllAudio = () => {
  window.speechSynthesis.cancel();
};

export const speakText = (text: string) => {
  stopAllAudio();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
};

// Helper for retries
async function fetchWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    if (error?.toString().includes('429') || error?.status === 429) {
      isQuotaExceeded = true;
    }
    if (retries > 0 && !isQuotaExceeded) {
      await new Promise(r => setTimeout(r, 1000));
      return fetchWithRetry(fn, retries - 1);
    }
    throw error;
  }
}

const getAI = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

export const quickLookup = async (word: string): Promise<{ word: string, definition: string, phonetic: string }> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Define "${word}" for a vocabulary learner. Return JSON with "word", "definition" (short), and "phonetic".`;
    
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            definition: { type: Type.STRING },
            phonetic: { type: Type.STRING }
          },
          required: ["word", "definition", "phonetic"]
        }
      }
    });
    
    const text = response.text;
    if (!text) throw new Error("No response from AI");
    return JSON.parse(text);
  });
};

export const generatePassageTitle = async (text: string): Promise<string> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Generate a short title (max 5 words) for this text: "${text.substring(0, 300)}..."`;
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text?.trim() || "Untitled Passage";
  });
};

export const analyzeWord = async (word: string, context: string, deep: boolean = false): Promise<WordAnalysis> => {
   return await fetchWithRetry(async () => {
    const ai = getAI();
    const model = deep ? 'gemini-3-pro-preview' : 'gemini-3-flash-preview';
    const prompt = `Analyze "${word}" in context: "${context}". 
    Provide: definition, phonetic, morphology, usageNuance, relatedWords (array), exampleSentence, synonyms (array), antonyms (array).
    Return JSON.`;

    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            definition: { type: Type.STRING },
            phonetic: { type: Type.STRING },
            morphology: { type: Type.STRING },
            usageNuance: { type: Type.STRING },
            relatedWords: { type: Type.ARRAY, items: { type: Type.STRING } },
            exampleSentence: { type: Type.STRING },
            synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
            antonyms: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["word", "definition", "phonetic", "morphology", "usageNuance", "relatedWords", "exampleSentence", "synonyms", "antonyms"]
        }
      }
    });
    
    const text = response.text;
    if (!text) throw new Error("No response from AI");
    return JSON.parse(text) as WordAnalysis;
   });
};

export interface ErrorAnalysisResponse {
  strugglingPattern: string;
  healingWords: string[];
  healingContent: string;
}

export const analyzeErrorPatterns = async (errors: ErrorRecord[]): Promise<ErrorAnalysisResponse> => {
   return await fetchWithRetry(async () => {
    const ai = getAI();
    const errorLog = errors.slice(0, 30).map(e => `Target: ${e.targetChar}, Typed: ${e.userTyped}, Word: ${e.targetWord}`).join("; ");
    const prompt = `Analyze typing errors: "${errorLog}". Identify the main struggling pattern (e.g. "Vowel Confusion", "QWERTY Proximity"). Provide 5 practice words and 1 sentence. Return JSON.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            strugglingPattern: { type: Type.STRING },
            healingWords: { type: Type.ARRAY, items: { type: Type.STRING } },
            healingContent: { type: Type.STRING }
          },
          required: ["strugglingPattern", "healingWords", "healingContent"]
        }
      }
    });
    
    const text = response.text;
    if (!text) throw new Error("No response from AI");
    return JSON.parse(text) as ErrorAnalysisResponse;
   });
}

export interface MorphologyOption {
  root: string;
  rootMeaning: string;
  words: Array<{ word: string, definition: string }>;
}

export const analyzeMorphology = async (errors: ErrorRecord[]): Promise<MorphologyOption[]> => {
  try {
    return await fetchWithRetry(async () => {
      const ai = getAI();
      const errorData = errors.map(e => `target:${e.targetChar}, typed:${e.userTyped}, word:${e.targetWord}`).join("; ");
      
      const prompt = `Analyze these typing errors: "${errorData}". 
      Identify 3 distinct, REAL English Roots, Affixes, or Letter Combinations related to these errors.
      STRICT RULE: Do not invent roots. Use standard linguistic etymology (e.g., "struct", "ion", "pre", "th").
      For each, provide 5 practice words containing that root.
      Return JSON with "options".`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              options: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    root: { type: Type.STRING },
                    rootMeaning: { type: Type.STRING },
                    words: { 
                      type: Type.ARRAY, 
                      items: { 
                        type: Type.OBJECT,
                        properties: {
                          word: { type: Type.STRING },
                          definition: { type: Type.STRING }
                        },
                        required: ["word", "definition"]
                      } 
                    },
                  },
                  required: ["root", "rootMeaning", "words"]
                }
              }
            },
            required: ["options"]
          }
        }
      });
      const parsed = JSON.parse(response.text || "{}");
      return parsed.options || [];
    });
  } catch (e) {
    return [
      {
        root: "struct",
        rootMeaning: "to build",
        words: [
          { word: "structure", definition: "organization" },
          { word: "construct", definition: "to build" },
          { word: "instruct", definition: "to teach" },
          { word: "destruct", definition: "to destroy" },
          { word: "obstruct", definition: "to block" }
        ]
      }
    ];
  }
};

export const generateContextDrill = async (words: string[]): Promise<Array<{ text: string, wordsUsed: string[] }>> => {
  try {
    return await fetchWithRetry(async () => {
      const ai = getAI();
      const wordList = words.slice(0, 15).join(", ");
      const prompt = `Create 3 coherent, natural English sentences (10-15 words each). 
      Each sentence MUST incorporate at least 2 words from this list: [${wordList}].
      Return JSON: { sentences: [{ text: "...", wordsUsed: ["..."] }] }`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    wordsUsed: { type: Type.ARRAY, items: { type: Type.STRING } }
                  },
                  required: ["text", "wordsUsed"]
                }
              }
            },
            required: ["sentences"]
          }
        }
      });
      const parsed = JSON.parse(response.text || "{}");
      return parsed.sentences || [];
    });
  } catch (e) {
    return [{ text: "Practice makes perfect when learning new words.", wordsUsed: [] }];
  }
};

export const checkPassageLogic = async (text: string): Promise<{ isLogical: boolean, reason: string }> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Analyze the following passage and determine if it possesses a clear logical structure typical of argumentative or expository writing (e.g., has a core argument, supporting details, contrasts, or data). 
    Passage: "${text}"
    Return JSON with "isLogical" (boolean) and a polite "reason" explaining why it is or isn't suitable for structural writing practice.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isLogical: { type: Type.BOOLEAN },
            reason: { type: Type.STRING }
          },
          required: ["isLogical", "reason"]
        }
      }
    });
    
    const resText = response.text;
    if (!resText) throw new Error("No response");
    return JSON.parse(resText);
  });
};

export interface LabeledSentence {
  original: string;
  label: string;
  keywords: string[];
}

export const deconstructPassage = async (text: string): Promise<LabeledSentence[]> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Break down the following passage into its component sentences. For each sentence, assign a logical label such as "Core Argument", "Supporting Detail", "Contrast/Concession", "Data/Evidence", or "Conclusion". Also extract 2-4 key vocabulary words or phrases (keywords) from each sentence.
    Passage: "${text}"
    Return JSON with an array "sentences".`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  label: { type: Type.STRING },
                  keywords: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["original", "label", "keywords"]
              }
            }
          },
          required: ["sentences"]
        }
      }
    });
    
    const resText = response.text;
    if (!resText) throw new Error("No response");
    return JSON.parse(resText).sentences;
  });
};

export interface RephraseEvaluation {
  grammarCorrection: string | null;
  diversityScore: number;
  advancedExamples: string[];
}

export const evaluateRephrase = async (original: string, userText: string): Promise<RephraseEvaluation> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Evaluate the user's rephrasing of the original sentence.
    Original: "${original}"
    User Rephrase: "${userText}"
    
    Provide:
    1. "grammarCorrection": If there are grammar errors, provide the corrected version. If perfect, return null.
    2. "diversityScore": A score from 0 to 100 on how well they varied the vocabulary and sentence structure while preserving the original meaning.
    3. "advancedExamples": Provide 1-2 advanced, native-sounding alternative ways to rephrase the original sentence.
    Return JSON.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            grammarCorrection: { type: Type.STRING, nullable: true },
            diversityScore: { type: Type.NUMBER },
            advancedExamples: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["diversityScore", "advancedExamples"]
        }
      }
    });
    
    const resText = response.text;
    if (!resText) throw new Error("No response");
    return JSON.parse(resText);
  });
};

export interface ReconstructionEvaluation {
  score: number;
  feedback: string;
}

export const evaluateReconstruction = async (originalPassage: string, userText: string): Promise<ReconstructionEvaluation> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Evaluate the user's attempt to rewrite the entire paragraph from memory.
    Original Passage: "${originalPassage}"
    User Rewrite: "${userText}"
    
    Provide:
    1. "score" (0-100): How well they captured the core meaning and logical flow of the entire original passage.
    2. "feedback": A short paragraph of feedback on their rewrite, noting any major omissions or areas for improvement.
    Return JSON.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER },
            feedback: { type: Type.STRING }
          },
          required: ["score", "feedback"]
        }
      }
    });
    
    const resText = response.text;
    if (!resText) throw new Error("No response");
    return JSON.parse(resText);
  });
};

export const generateApplicationPrompt = async (originalPassage: string, logicStructure: string[]): Promise<string> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const prompt = `Create a short writing prompt (1-2 sentences) that is thematically related to the original passage, but asks a slightly different, new question. The goal is that the user can reuse some of the vocabulary from the original text while following this exact logical structure: [${logicStructure.join(", ")}].
    Original passage context: "${originalPassage}"
    Return JSON with a single string "writingPrompt".`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            writingPrompt: { type: Type.STRING }
          },
          required: ["writingPrompt"]
        }
      }
    });
    
    const resText = response.text;
    if (!resText) throw new Error("No response");
    return JSON.parse(resText).writingPrompt;
  });
};

export interface FinalEvaluation {
  logicScore: number;
  languageScore: number;
  feedback: string;
}

export const evaluateApplication = async (prompt: string, userText: string, expectedLogic: string[]): Promise<FinalEvaluation> => {
  return await fetchWithRetry(async () => {
    const ai = getAI();
    const evaluationPrompt = `Evaluate the user's short essay.
    Prompt: "${prompt}"
    Expected Logical Structure: [${expectedLogic.join(", ")}]
    User Essay: "${userText}"
    
    Provide:
    1. "logicScore" (0-100): How well they followed the expected logical structure.
    2. "languageScore" (0-100): The quality of grammar, vocabulary, and phrasing.
    3. "feedback": A short, encouraging feedback paragraph explaining the scores and how to improve.
    Return JSON.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: evaluationPrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            logicScore: { type: Type.NUMBER },
            languageScore: { type: Type.NUMBER },
            feedback: { type: Type.STRING }
          },
          required: ["logicScore", "languageScore", "feedback"]
        }
      }
    });
    
    const resText = response.text;
    if (!resText) throw new Error("No response");
    return JSON.parse(resText);
  });
};
