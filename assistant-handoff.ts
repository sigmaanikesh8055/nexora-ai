import type { IntelligenceScope } from "./intelligence";
// In-memory only. A private brief must not be placed in URLs, access logs, or browser storage.
type Handoff = {
  owner: string;
  prompt: string;
  scope: IntelligenceScope;
  expires: number;
};
let pending: Handoff | null = null;
export function prepareAssistantDraft(
  owner: string,
  prompt: string,
  scope: IntelligenceScope,
) {
  pending = {
    owner,
    prompt: prompt.slice(0, 10000),
    scope,
    expires: Date.now() + 60000,
  };
}
export function peekAssistantDraft(owner: string) {
  return pending && pending.owner === owner && pending.expires > Date.now()
    ? pending
    : null;
}
export function clearAssistantDraft(value: Handoff | null) {
  if (pending === value) pending = null;
}
