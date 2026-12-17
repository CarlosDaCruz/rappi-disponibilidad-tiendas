import { NextRequest } from "next/server";
import { daily, days, expected, gaps, heat, hourly, incidents, series, summary, vsExpected, Filter } from "@/lib/data";

export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const f: Filter = {
    day: q.get("day") || undefined,
    fromHour: q.get("from") ? +q.get("from")! : undefined,
    toHour: q.get("to") ? +q.get("to")! : undefined,
  };
  return Response.json({
    days: days(),
    summary: summary(f),
    // Con un día elegido, cada punto trae también lo esperado (e) para dibujarlo como referencia.
    series: series(f, f.day ? 5 : 30).map((p) => (f.day && p.v != null ? { ...p, e: expected(f.day, p.t.slice(11, 16)) } : p)),
    vsExpected: f.day ? vsExpected(f.day, f) : null,
    heat: heat(f),
    hourly: hourly(f),
    daily: daily(f),
    gaps: gaps(f).filter((g) => g.minutes > 5).slice(0, 20),
    incidents: incidents(f).slice(0, 8),
  });
}
