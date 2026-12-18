const memberPaths = new Set([
  "dashboard",
  "business",
  "learn",
  "personal",
  "assistant",
  "reports",
  "tasks",
  "notes",
  "projects",
  "settings",
  "profile",
  "billing",
  "automations",
  "admin",
]);
/** Internal destinations only. Credentials, free-form prompts and foreign URLs never ride a redirect. */
export function safeDestination(raw: string | null | undefined) {
  if (
    !raw ||
    raw.length > 650 ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    /[\\\s#\x00-\x1f]/.test(raw)
  )
    return "/dashboard";
  try {
    const url = new URL(raw, "https://internal.invalid");
    if (
      url.origin !== "https://internal.invalid" ||
      !/^\/[a-z-]+(?:\/[\w-]{1,100})?$/.test(url.pathname) ||
      !memberPaths.has(url.pathname.split("/")[1])
    )
      return "/dashboard";
    const q = new URLSearchParams();
    for (const k of ["scope", "view", "tool", "period", "project", "lesson"]) {
      const v = url.searchParams.get(k);
      if (v && /^[\w-]{1,100}$/.test(v)) q.set(k, v);
    }
    return url.pathname + (q.size ? "?" + q : "");
  } catch {
    return "/dashboard";
  }
}
