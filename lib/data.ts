import fs from "fs";
import path from "path";
import { INCIDENT } from "./rules";

// Una fila = tiendas visibles medidas cada 10 s. t es hora local Colombia, sin zona ("YYYY-MM-DDTHH:MM:SS").
export type P = { t: string; v: number };
export type Filter = { day?: string; fromHour?: number; toHour?: number };

let cache: P[] | null = null;
export function load(): P[] {
  if (!cache) {
    const f = path.join(process.cwd(), "data", "availability.csv");
    cache = fs.readFileSync(f, "utf8").trim().split("\n").slice(1).map((l) => {
      const [t, v] = l.split(",");
      return { t, v: +v };
    });
  }
  return cache;
}

export function filtered({ day, fromHour = 0, toHour = 24 }: Filter = {}): P[] {
  return load().filter((p) => {
    const h = +p.t.slice(11, 13);
    return (!day || p.t.startsWith(day)) && h >= fromHour && h < toHour;
  });
}

const avg = (a: number[]) => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0);

export function summary(f: Filter = {}) {
  const p = filtered(f);
  if (!p.length) return { points: 0 };
  const max = p.reduce((a, b) => (b.v > a.v ? b : a));
  const min = p.reduce((a, b) => (b.v < a.v ? b : a));
  return {
    points: p.length,
    from: p[0].t,
    to: p[p.length - 1].t,
    avg: avg(p.map((x) => x.v)),
    max: max.v,
    maxAt: max.t,
    min: min.v,
    minAt: min.t,
    zeroPoints: p.filter((x) => x.v === 0).length,
  };
}

export function daily(f: Filter = {}) {
  const by: Record<string, P[]> = {};
  for (const p of filtered(f)) (by[p.t.slice(0, 10)] ??= []).push(p);
  return Object.entries(by).map(([day, ps]) => {
    const peak = ps.reduce((a, b) => (b.v > a.v ? b : a));
    return { day, points: ps.length, avg: avg(ps.map((x) => x.v)), peak: peak.v, peakAt: peak.t.slice(11, 16), zeroPoints: ps.filter((x) => x.v === 0).length, vsExpected: vsExpected(day, f) };
  });
}

export function hourly(f: Filter = {}) {
  const by: number[][] = Array.from({ length: 24 }, () => []);
  for (const p of filtered(f)) by[+p.t.slice(11, 13)].push(p.v);
  return by.map((a, hour) => ({ hour, avg: avg(a) || null, points: a.length }));
}

// Huecos: dos puntos consecutivos separados por más de 10 s (la métrica no reportó).
export function gaps(f: Filter = {}) {
  const p = filtered(f);
  const out: { from: string; to: string; minutes: number }[] = [];
  for (let i = 1; i < p.length; i++) {
    const s = (Date.parse(p[i].t + "Z") - Date.parse(p[i - 1].t + "Z")) / 1000;
    if (s > 10) out.push({ from: p[i - 1].t, to: p[i].t, minutes: Math.round(s / 60) });
  }
  return out;
}

// Esperado = mediana de los OTROS días en el mismo tramo de 5 min (exige >=4 días con dato).
// Incidente: reglas en lib/rules.ts.
// shortcut: la mediana mezcla semana y fin de semana; con más días, comparar por día de la semana.
type Slots = Record<string, Record<string, number>>;
let slotCache: Slots | null = null;
function slots(): Slots {
  if (!slotCache) {
    const acc: Record<string, Record<string, number[]>> = {};
    for (const p of load()) ((acc[p.t.slice(0, 10)] ??= {})[p.t.slice(11, 14) + String(Math.floor(+p.t.slice(14, 16) / 5) * 5).padStart(2, "0")] ??= []).push(p.v);
    slotCache = {};
    for (const [d, sl] of Object.entries(acc)) slotCache[d] = Object.fromEntries(Object.entries(sl).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
  }
  return slotCache;
}
export function expected(day: string, slot: string): number | null {
  const o = Object.entries(slots()).filter(([d, sl]) => d !== day && slot in sl).map(([, sl]) => sl[slot]).sort((a, b) => a - b);
  return o.length >= 4 ? o[Math.floor(o.length / 2)] : null;
}
const inHours = (slot: string, { fromHour = 0, toHour = 24 }: Filter) => +slot.slice(0, 2) >= fromHour && +slot.slice(0, 2) < toHour;

export function vsExpected(day: string, f: Filter = {}) {
  let a = 0, e = 0;
  for (const [slot, v] of Object.entries(slots()[day] ?? {})) {
    const x = expected(day, slot);
    if (x && inHours(slot, f)) { a += v; e += x; }
  }
  return e ? Math.round((a / e - 1) * 1000) / 10 : null; // % con un decimal
}

export function incidents(f: Filter = {}) {
  const out: { day: string; start: string; end: string; minutes: number; worstPct: number; min: number; expectedThen: number }[] = [];
  for (const day of Object.keys(slots()).filter((d) => !f.day || d === f.day)) {
    let cur = null as { start: string; end: string; worst: number; min: number; exp: number } | null;
    const close = () => {
      if (cur && (Date.parse(`1970-01-01T${cur.end}:00Z`) - Date.parse(`1970-01-01T${cur.start}:00Z`)) / 60000 + 5 >= INCIDENT.minMinutes)
        out.push({ day, start: cur.start, end: cur.end, minutes: (Date.parse(`1970-01-01T${cur.end}:00Z`) - Date.parse(`1970-01-01T${cur.start}:00Z`)) / 60000 + 5, worstPct: Math.round(cur.worst * 100), min: Math.round(cur.min), expectedThen: Math.round(cur.exp) });
      cur = null;
    };
    for (const slot of Object.keys(slots()[day]).sort()) {
      const x = expected(day, slot), v = slots()[day][slot];
      if (!x || x < INCIDENT.minExpected || !inHours(slot, f) || v / x - 1 > -INCIDENT.drop) continue;
      const dev = v / x - 1, gap = cur ? (Date.parse(`1970-01-01T${slot}:00Z`) - Date.parse(`1970-01-01T${cur.end}:00Z`)) / 60000 : 0;
      if (cur && gap <= INCIDENT.mergeGapMin + 5) cur = { ...cur, end: slot, worst: Math.min(cur.worst, dev), min: dev < cur.worst ? v : cur.min, exp: dev < cur.worst ? x : cur.exp };
      else { close(); cur = { start: slot, end: slot, worst: dev, min: v, exp: x }; }
    }
    close();
  }
  return out.sort((a, b) => a.worstPct - b.worstPct);
}

// Promedio por día y hora (días en filas) para el mapa de calor.
export function heat(f: Filter = {}) {
  const by: Record<string, number[][]> = {};
  for (const p of filtered({ ...f, day: undefined })) (by[p.t.slice(0, 10)] ??= Array.from({ length: 24 }, () => []))[+p.t.slice(11, 13)].push(p.v);
  return Object.entries(by).map(([day, hs]) => ({ day, hours: hs.map((a) => (a.length ? avg(a) : null)) }));
}

// Serie promediada en cubos de 5 min; null donde hay hueco para que el gráfico no una la línea.
export function series(f: Filter = {}, bucketMin = 5) {
  const out: { t: string; v: number | null }[] = [];
  let cur = "", acc: number[] = [], prev = 0;
  const flush = () => acc.length && out.push({ t: cur, v: avg(acc) });
  for (const p of filtered(f)) {
    const ms = Date.parse(p.t + "Z");
    const k = new Date(Math.floor(ms / (bucketMin * 60000)) * bucketMin * 60000).toISOString().slice(0, 19);
    if (k !== cur) {
      flush();
      if (prev && ms - prev > bucketMin * 120000) out.push({ t: cur, v: null });
      cur = k; acc = [];
    }
    acc.push(p.v); prev = ms;
  }
  flush();
  return out;
}

export const days = () => [...new Set(load().map((p) => p.t.slice(0, 10)))];
