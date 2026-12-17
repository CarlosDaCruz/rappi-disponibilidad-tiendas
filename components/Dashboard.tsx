"use client";
import { useEffect, useState } from "react";
import { INCIDENT } from "@/lib/rules";
import { Area, ComposedChart, Line, Bar, BarChart, Cell, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type D = {
  days: string[];
  summary: { points: number; avg?: number; max?: number; maxAt?: string; min?: number; minAt?: string; zeroPoints?: number };
  series: { t: string; v: number | null; e?: number | null }[];
  vsExpected: number | null;
  heat: { day: string; hours: (number | null)[] }[];
  hourly: { hour: number; avg: number | null }[];
  daily: { day: string; points: number; avg: number; peak: number; peakAt: string; zeroPoints: number; vsExpected: number | null }[];
  gaps: { from: string; to: string; minutes: number }[];
  incidents: { day: string; start: string; end: string; minutes: number; worstPct: number; min: number; expectedThen: number }[];
};

const BRAND = "#ff441f";
const GRID = "#ececf0";
const TICK = { fill: "#6b6b73", fontSize: 12 };
const n = (x?: number) => (x ?? 0).toLocaleString("es-CO");
const compact = (x: number) => Intl.NumberFormat("es", { notation: "compact" }).format(x);
const MES = ["ene", "feb", "mar"];
const dayLabel = (d: string) => `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]}`;
const when = (t?: string) => (t ? `${dayLabel(t)} ${t.slice(11, 16)}` : "");

const pct = (x: number | null) => (x == null ? "–" : `${x > 0 ? "+" : ""}${x.toString().replace(".", ",")} %`);
const dur = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

function Tip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length || payload[0].value == null) return null;
  return (
    <div className="rounded-lg bg-white border border-[var(--line)] shadow-lg px-3 py-2 text-sm">
      <div className="text-[var(--ink-2)] text-xs">{typeof label === "string" && label.includes("T") ? when(label) : `${label}:00`}</div>
      <div className="font-semibold">{n(payload[0].value)} tiendas</div>
    </div>
  );
}

export default function Dashboard() {
  const [day, setDay] = useState("");
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(24);
  const [d, setD] = useState<D | null>(null);

  useEffect(() => {
    const q = new URLSearchParams({ from: String(from), to: String(to) });
    if (day) q.set("day", day);
    fetch("/api/dashboard?" + q).then((r) => r.json()).then(setD);
  }, [day, from, to]);

  if (!d) return <div className="text-[var(--ink-2)] p-6">Cargando…</div>;
  const s = d.summary;
  const peakHour = d.hourly.reduce((a, b) => ((b.avg ?? 0) > (a.avg ?? 0) ? b : a));
  const maxPeak = Math.max(...d.daily.map((r) => r.peak), 1);
  const peakPoint = d.series.reduce<{ t: string; v: number } | null>((a, b) => (b.v != null && (!a || b.v > a.v) ? { t: b.t, v: b.v } : a), null);

  // Solo el punto máximo lleva marca: círculo con anillo blanco y etiqueta.
  const peakDot = (p: { cx?: number; cy?: number; payload?: { t: string }; index?: number }) =>
    p.payload?.t === peakPoint?.t && p.cx != null && p.cy != null ? (
      <g key={p.index}>
        <circle cx={p.cx} cy={p.cy} r={5} fill={BRAND} stroke="#fff" strokeWidth={2} />
        <text x={p.cx} y={p.cy - 12} textAnchor="middle" fontSize={12} fontWeight={600} fill="#1c1c1e">Pico {compact(peakPoint!.v)}</text>
      </g>
    ) : <g key={p.index} />;

  const kpis = [
    { k: "Promedio", v: compact(s.avg ?? 0), sub: day && d.vsExpected != null ? `${pct(d.vsExpected)} vs esperado` : "tiendas visibles" },
    { k: "Pico", v: compact(s.max ?? 0), sub: when(s.maxAt) },
    { k: "Hora pico típica", v: `${peakHour.hour}:00`, sub: `~${compact(peakHour.avg ?? 0)} en promedio` },
    { k: "Incidentes", v: String(d.incidents.length), sub: d.incidents.length ? `peor: ${d.incidents[0].worstPct} %` : "ninguno detectado", warn: d.incidents.length > 0 },
    { k: "Lecturas en 0", v: n(s.zeroPoints), sub: `de ${n(s.points)} lecturas`, warn: !!s.zeroPoints },
  ];

  const pill = (active: boolean) =>
    "px-3 py-1.5 rounded-full text-sm whitespace-nowrap transition " +
    (active ? "bg-[var(--ink)] text-white" : "bg-white border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]");
  const sel = "rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-sm";

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <select className={sel + " md:hidden"} value={day} onChange={(e) => setDay(e.target.value)}>
          <option value="">Todos los días</option>
          {d.days.map((x) => <option key={x} value={x}>{dayLabel(x)}</option>)}
        </select>
        <div className="hidden md:flex flex-wrap gap-2">
          <button className={pill(!day)} onClick={() => setDay("")}>Todos</button>
          {d.days.map((x) => <button key={x} className={pill(day === x)} onClick={() => setDay(x)}>{dayLabel(x)}</button>)}
        </div>
        <div className="md:ml-auto flex items-center gap-2 text-sm text-[var(--ink-2)]">
          Horas
          <select className={sel} value={from} onChange={(e) => setFrom(+e.target.value)}>{Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i}:00</option>)}</select>
          a
          <select className={sel} value={to} onChange={(e) => setTo(+e.target.value)}>{Array.from({ length: 24 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}:00</option>)}</select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {kpis.map((c) => (
          <div key={c.k} className="bg-white rounded-2xl max-lg:last:col-span-2 border border-[var(--line)] p-4">
            <div className="text-xs text-[var(--ink-2)]">{c.k}</div>
            <div className={"text-3xl font-semibold tracking-tight mt-1 " + (c.warn ? "text-amber-600" : "")}>{c.v}</div>
            <div className="text-xs text-[var(--ink-2)] mt-1 truncate">{c.sub}</div>
          </div>
        ))}
      </div>

      <Card title="Tiendas visibles en el tiempo" sub="Los cortes en la línea son momentos sin datos">
        {day && <div className="flex gap-4 text-xs text-[var(--ink-2)] mb-2"><span className="flex items-center gap-1.5"><i className="w-4 h-0.5 bg-[var(--brand)]" />Real</span><span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-[#6b6b73]" />Esperado (mediana de los otros días)</span></div>}
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={d.series} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
            <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BRAND} stopOpacity={0.16} /><stop offset="1" stopColor={BRAND} stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="t" tick={TICK} axisLine={false} tickLine={false} tickFormatter={(t) => (day ? t.slice(11, 16) : dayLabel(t))} minTickGap={60} />
            <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compact} width={48} />
            <Tooltip content={<Tip />} cursor={{ stroke: "#c9c9d1" }} />
            {day && <Line dataKey="e" stroke="#6b6b73" strokeWidth={1.5} strokeDasharray="6 4" dot={false} connectNulls={false} isAnimationActive={false} activeDot={false} />}
            <Area dataKey="v" stroke={BRAND} strokeWidth={2} fill="url(#g)" dot={peakDot} connectNulls={false} isAnimationActive={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2, fill: BRAND }} />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Mapa de calor: día × hora" sub="Promedio de tiendas visibles">
        <div className="grid gap-[2px] text-[10px] text-[var(--ink-2)]" style={{ gridTemplateColumns: "2.6rem repeat(24, minmax(0, 1fr))" }}>
          <span />{Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center">{h % 3 === 0 ? h : ""}</span>)}
          {d.heat.map((r) => [
            <span key={r.day} className="text-xs leading-5">{dayLabel(r.day)}</span>,
            ...r.hours.map((v, h) => <div key={r.day + h} title={`${dayLabel(r.day)} ${h}:00 · ${v == null ? "sin datos" : n(v) + " tiendas"}`} className="h-5 rounded-[3px]" style={{ background: v == null ? "#ececf0" : `rgba(255,68,31,${0.08 + 0.92 * (v / 6200000)})` }} />),
          ])}
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card title="Promedio por hora del día">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={d.hourly} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="hour" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis tick={TICK} axisLine={false} tickLine={false} tickFormatter={compact} width={44} />
              <Tooltip content={<Tip />} cursor={{ fill: "#f5f5f7" }} />
              <Bar dataKey="avg" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false}>
                {d.hourly.map((h) => <Cell key={h.hour} fill={h.hour === peakHour.hour ? BRAND : "#ffb4a3"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Resumen por día" sub={`Barra: pico del día frente al día más alto (${dayLabel(d.daily.reduce((a, b) => (b.peak > a.peak ? b : a)).day)})`}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-[var(--ink-2)]"><th className="font-normal pb-2">Día</th><th className="font-normal pb-2">Pico</th><th className="font-normal pb-2 text-right max-sm:hidden">Hora</th><th className="font-normal pb-2 text-right">Prom.</th><th className="font-normal pb-2 text-right" title="Promedio del día frente a lo esperado">vs esp.</th><th className="font-normal pb-2 text-right">En 0</th></tr></thead>
            <tbody>{d.daily.map((r) => (
              <tr key={r.day} className="border-t border-[var(--line)]">
                <td className="py-1.5">{dayLabel(r.day)}</td>
                <td className="w-2/5"><div className="flex items-center gap-2"><div className="h-2 rounded-full bg-[var(--brand)]" style={{ width: `${(r.peak / maxPeak) * 70}%` }} /><span className="text-xs">{compact(r.peak)}</span></div></td>
                <td className="text-right text-[var(--ink-2)] max-sm:hidden">{r.peakAt}</td>
                <td className="text-right">{compact(r.avg)}</td>
                <td className={"text-right " + ((r.vsExpected ?? 0) < -10 ? "text-red-600 font-medium" : "text-[var(--ink-2)]")}>{pct(r.vsExpected)}</td>
                <td className={"text-right " + (r.zeroPoints ? "text-amber-600 font-medium" : "text-[var(--ink-2)]")}>{r.zeroPoints}</td>
              </tr>))}</tbody>
          </table>
        </Card>

        <Card title="Incidentes detectados" sub={`${INCIDENT.minMinutes}+ min con ${Math.round(INCIDENT.drop * 100)} % o más por debajo de lo esperado`}>
          {d.incidents.length ? <ul className="text-sm divide-y divide-[var(--line)]">{d.incidents.map((x) => (
            <li key={x.day + x.start} className="py-1.5 flex justify-between gap-2"><span>{dayLabel(x.day)} {x.start} → {x.end} <span className="text-[var(--ink-2)]">({dur(x.minutes)})</span></span><b className="text-red-600 whitespace-nowrap">{x.worstPct} %</b></li>))}</ul> : <p className="text-sm text-[var(--ink-2)]">Ningún incidente en este filtro.</p>}
        </Card>
        <Card title="Huecos sin datos" sub="Más de 5 minutos sin reportar">
          {d.gaps.length ? <ul className="text-sm divide-y divide-[var(--line)]">{d.gaps.map((g) => (
            <li key={g.from} className="py-1.5 flex justify-between gap-2"><span className="text-[var(--ink-2)]">{when(g.from)} → {g.to.slice(11, 16)}</span><span>{Math.floor(g.minutes / 60)}h {g.minutes % 60}m</span></li>))}</ul> : <p className="text-sm text-[var(--ink-2)]">Sin huecos en este filtro.</p>}
        </Card>
      </div>
    </div>
  );
}

const Card = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
  <section className="bg-white rounded-2xl border border-[var(--line)] p-5 min-w-0">
    <h2 className="font-semibold">{title}</h2>
    {sub && <p className="text-xs text-[var(--ink-2)] mb-3">{sub}</p>}
    {!sub && <div className="mb-3" />}
    {children}
  </section>
);
