// Community: only a same-origin challenge, never an administrator or provider secret.
export async function gatewayHeaders(): Promise<Record<string,string>> {
  const response = await fetch("/api/community/session", { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw Error("Local session unavailable. Reopen LexiPet.");
  const { csrf } = await response.json();
  if (typeof csrf !== "string" || !csrf || csrf.length>200) throw Error("Local session unavailable.");
  return {"Content-Type":"application/json", "X-Lexi-CSRF":csrf};
}
