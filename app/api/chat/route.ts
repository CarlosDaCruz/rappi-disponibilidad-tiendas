import { GoogleGenAI, ThinkingLevel, Type, Content, FunctionDeclaration } from "@google/genai";
import { daily, days, gaps, hourly, incidents, summary, Filter } from "@/lib/data";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const filterParams = {
  type: Type.OBJECT,
  properties: {
    day: { type: Type.STRING, description: "Día YYYY-MM-DD (hora Colombia). Omitir para todo el periodo." },
    from_hour: { type: Type.INTEGER, description: "Hora inicial 0-23 inclusive." },
    to_hour: { type: Type.INTEGER, description: "Hora final 1-24 exclusiva." },
  },
};
const decl = (name: string, description: string): FunctionDeclaration => ({ name, description, parameters: filterParams });

const tools = [
  decl("get_summary", "KPIs del filtro: promedio, máximo, mínimo (con hora), puntos y lecturas en cero."),
  decl("get_daily", "Por día: promedio, pico, hora del pico, lecturas en cero y vsExpected (% frente a lo esperado, mediana de los otros días). Úsalo para comparar días."),
  decl("get_hourly", "Promedio de tiendas visibles por hora del día (0-23)."),
  decl("get_gaps", "Huecos donde la métrica no reportó datos."),
  decl("get_incidents", "Incidentes: tramos de 15+ min con 25%+ menos tiendas de lo esperado para esa hora (mediana de los otros días). Incluye día, inicio, fin, caída máxima en % y valores."),
];

const run: Record<string, (f: Filter) => unknown> = {
  get_summary: summary,
  get_daily: daily,
  get_hourly: hourly,
  get_gaps: (f) => gaps(f).filter((g) => g.minutes > 5).slice(0, 30),
  get_incidents: (f) => incidents(f).slice(0, 15),
};

// Resumen precalculado: la mayoría de preguntas se contestan con 1 llamada a Gemini en vez de 2 (las herramientas quedan para filtros finos).
const digest = () => JSON.stringify({ resumen: summary({}), porDia: daily({}), porHora: hourly({}), incidentes: incidents({}) });

const system = () => `Eres el asistente de un dashboard de disponibilidad de Rappi.
Datos: la métrica synthetic_monitoring_visible_stores = número de tiendas visibles en la app, una lectura cada 10 s, hora Colombia, días ${days().join(", ")}.
Es un gauge (sube y baja durante el día), no un contador acumulado ni eventos online/offline por tienda.
Los datos no reportan casi cada noche (~00:06 a ~06:11) y hay lecturas en 0 en algunos días: no sabemos si son caídas reales o fallos de exportación, dilo así.
Resumen ya calculado de todo el periodo (úsalo directo si alcanza; si piden un día u horas concretas, usa las herramientas): ${digest()}
Glosario del dashboard (puedes explicarlo con tus palabras):
- Esperado: para cada tramo de 5 min, la mediana de los OTROS días en ese mismo tramo (requiere al menos 4 días con dato).
- vs esperado: cuánto se desvía el promedio de un día respecto a lo esperado, en %.
- Incidente: al menos 15 min seguidos con 25% o más de tiendas por debajo de lo esperado, solo en horas donde lo esperado supera 500 mil.
- Mapa de calor: promedio por día y hora; más oscuro = más tiendas, gris = sin datos.
- Huecos: tramos sin lecturas (casi cada noche de ~00:06 a ~06:11). Lecturas en 0: valores en cero de la métrica.
- Hora pico típica: la hora del día con mayor promedio; el máximo de cada día está en la tabla por día.
Alcance: solo ayudas con estos datos y con entender el dashboard. Si preguntan algo sin relación (otros temas, tareas generales), responde en una frase que solo puedes ayudar con la disponibilidad de tiendas y el dashboard, y sugiere una pregunta que sí puedas contestar.
Responde SOLO con números del resumen o de las herramientas; nunca los inventes. Si la pregunta no se puede responder con estos datos, dilo. Responde breve y en el idioma del usuario, en texto plano sin markdown, con separador de miles con punto (6.198.472) y horas en formato 24 h.`;

// 503 = Google saturado (pasa seguido con modelos gratis/nuevos): reintenta hasta 2 veces antes de rendirse.
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= 2 || !/503|UNAVAILABLE/.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

// Freno anti-abuso: máx. 8 preguntas por minuto por IP. En memoria (por instancia de Vercel): frena el abuso simple.
// shortcut: no es global entre instancias, para un límite exacto usar Upstash/Vercel KV.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  if (hits.size > 1000) hits.clear();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 8;
}

export async function POST(req: Request) {
  if (limited(req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local"))
    return Response.json({ reply: "Demasiadas preguntas seguidas. Espera un minuto e intenta de nuevo." }, { status: 429 });
  if (!process.env.GEMINI_API_KEY) return Response.json({ reply: "Falta GEMINI_API_KEY en el servidor." }, { status: 500 });
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.messages)) return Response.json({ reply: "Solicitud inválida." }, { status: 400 });
  // Solo roles válidos y texto acotado, para que nadie use el endpoint como entrada libre de tokens.
  const messages = (body.messages as { role: string; text: unknown }[])
    .filter((m) => (m.role === "user" || m.role === "model") && typeof m.text === "string")
    .map((m) => ({ role: m.role as "user" | "model", text: (m.text as string).slice(0, 500) }));
  if (!messages.length) return Response.json({ reply: "Solicitud inválida." }, { status: 400 });
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 25000 } });
  const contents: Content[] = messages.slice(-12).map((m) => ({ role: m.role, parts: [{ text: m.text }] }));

  try {
    for (let i = 0; i < 5; i++) {
      const res = await withRetry(() => ai.models.generateContent({
        model: MODEL,
        contents,
        config: { systemInstruction: system(), tools: [{ functionDeclarations: tools }], thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
      }));
      const calls = res.functionCalls;
      if (!calls?.length) return Response.json({ reply: res.text ?? "" });
      contents.push(res.candidates![0].content!);
      contents.push({
        role: "user",
        parts: calls.map((c) => {
          const a = (c.args ?? {}) as { day?: string; from_hour?: number; to_hour?: number };
          const f = { day: a.day, fromHour: a.from_hour, toHour: a.to_hour };
          const out = run[c.name!] ? run[c.name!](f) : { error: "herramienta desconocida" };
          return { functionResponse: { name: c.name!, response: { result: out } } };
        }),
      });
    }
    return Response.json({ reply: "No pude completar la consulta, intenta reformularla." });
  } catch (e) {
    const msg = (e as Error).message;
    // 429 = límite del plan gratis de Gemini (por minuto o por día)
    if (/429|RESOURCE_EXHAUSTED/.test(msg)) return Response.json({ reply: "Llegué al límite de consultas gratis de Gemini. Espera 1 minuto e intenta de nuevo; si sigue, el cupo diario se renueva a las 3:00 a. m. (hora Colombia)." }, { status: 429 });
    if (/503|UNAVAILABLE/.test(msg)) return Response.json({ reply: "Gemini está saturado en este momento (pasa con modelos gratis). Intenta de nuevo en unos segundos." }, { status: 503 });
    if (/timeout|abort/i.test(msg)) return Response.json({ reply: "Gemini tardó demasiado en responder. Intenta de nuevo en un momento." }, { status: 504 });
    return Response.json({ reply: "Error llamando a Gemini: " + msg }, { status: 502 });
  }
}
