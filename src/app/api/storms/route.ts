import { activeStorms } from "@/lib/nhc";

/** Active storms from the National Hurricane Center, asked for at most every 15 minutes for everyone. */
export async function GET() {
  try {
    const res = await fetch("https://www.nhc.noaa.gov/CurrentStorms.json", { next: { revalidate: 900 }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`NHC answered ${res.status}`);
    return Response.json(activeStorms(await res.json()), { headers: { "Cache-Control": "public, max-age=300, s-maxage=900" } });
  } catch (e) {
    console.error("storm feed", e);
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}
