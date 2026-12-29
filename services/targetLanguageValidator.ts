/** Language tags and policies are independent of the extension presentation. */
export type TargetLanguage = "en" | "es" | "zh" | (string & {});
export type ValidationStatus = "valid" | "invalid" | "uncertain";
export interface TargetLanguageValidation {
  targetLanguage: TargetLanguage;
  status: ValidationStatus;
  reason:
    | "empty"
    | "no_letters"
    | "incompatible_script"
    | "meaningless_selection"
    | "lexical_match"
    | "unconfirmed"
    | "unsupported_language";
  message: string;
  lemma?: string;
}
export interface LexicalEvidence {
  found: boolean;
  lemma: string;
}
export interface TargetLanguagePolicy {
  label: string;
  compatibleLetter: RegExp;
  lookup: (selection: string) => LexicalEvidence;
}

export class TargetLanguageValidator {
  constructor(
    private readonly policies: Readonly<Record<string, TargetLanguagePolicy>>,
  ) {}

  validate(
    selection: string,
    targetLanguage: TargetLanguage,
  ): TargetLanguageValidation {
    const value = selection.normalize("NFKC").trim();
    const policy = this.policies[targetLanguage];
    const result = (
      status: ValidationStatus,
      reason: TargetLanguageValidation["reason"],
      lemma?: string,
    ): TargetLanguageValidation => ({
      targetLanguage,
      status,
      reason,
      ...(lemma ? { lemma } : {}),
      message:
        status === "valid"
          ? ""
          : status === "invalid"
            ? `This doesn't look like ${policy?.label || targetLanguage}.`
            : `Not recognized as ${policy?.label || targetLanguage}.`,
    });
    if (!value) return result("invalid", "empty");
    const letters = value.match(/\p{L}/gu) || [];
    if (!letters.length) return result("invalid", "no_letters");
    // Invisible controls and oversized selections aren't meaningful lookups.
    if (/[\p{Cc}\p{Cf}]/u.test(value) || value.length > 100)
      return result("invalid", "meaningless_selection");
    if (!policy) return result("uncertain", "unsupported_language");
    // Reject only when ALL letters have an incompatible script. Mixed scripts
    // remain uncertain; the presence of a particular script is never a veto.
    const compatible = letters.filter((letter) =>
      policy.compatibleLetter.test(letter),
    );
    if (!compatible.length) return result("invalid", "incompatible_script");
    if (compatible.length !== letters.length)
      return result("uncertain", "unconfirmed");
    // Multi-part names are unconfirmed rather than rejected as nonsense.
    if (/\s/u.test(value)) return result("uncertain", "unconfirmed");
    // Do not let normalization turn URLs, code, or arbitrary symbols into a
    // dictionary hit. Dots, digits, accents and hyphens may belong to terms.
    if (!/^[\p{L}\p{M}\p{N}.'’\-+&#]+$/u.test(value))
      return /[^\p{L}\p{M}\p{N}\s.'’\-+&#]{3,}/u.test(value)
        ? result("invalid", "meaningless_selection")
        : result("uncertain", "unconfirmed");
    const evidence = policy.lookup(value);
    if (evidence.found && /^[\p{L}\p{M}'’\-]+$/u.test(value))
      return result("valid", "lexical_match", evidence.lemma);
    return result("uncertain", "unconfirmed");
  }
}
