export type ActiveStorm = { id: string; name: string; kind: string; advisory: string | null };

/** What we use of the National Hurricane Center feed. Anything unexpected in it is left out, never trusted. */
export function activeStorms(feed: unknown): ActiveStorm[] {
  const list = (feed as { activeStorms?: unknown } | null)?.activeStorms;
  if (!Array.isArray(list)) return [];
  return list.flatMap((s) => {
    if (typeof s?.id !== "string" || typeof s.name !== "string") return [];
    const url: unknown = s.publicAdvisory?.url;
    const advisory = typeof url === "string" && url.startsWith("https://www.nhc.noaa.gov/") ? url : null;
    return [{ id: s.id, name: s.name, kind: String(s.classification ?? ""), advisory }];
  });
}
