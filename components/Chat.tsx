"use client";
import { useRef, useState } from "react";

type M = { role: "user" | "model"; text: string };
const ideas = ["¿A qué hora suele ser el pico?", "¿Qué día tuvo el mayor promedio?", "¿Hay lecturas en cero? ¿Cuándo?", "¿Qué incidentes hubo y cuál fue el peor?", "Compara el 3 y el 4 de febrero"];

export default function Chat() {
  const [msgs, setMsgs] = useState<M[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const next = [...msgs, { role: "user" as const, text }];
    setMsgs(next); setInput(""); setBusy(true);
    const r = await fetch("/api/chat", { method: "POST", body: JSON.stringify({ messages: next }) }).then((r) => r.json()).catch(() => ({ reply: "Error de red." }));
    setMsgs([...next, { role: "model", text: r.reply }]); setBusy(false);
    setTimeout(() => box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" }), 50);
  }

  return (
    <aside id="chat" className="bg-white border border-[var(--line)] rounded-2xl flex flex-col h-[calc(100vh-6.5rem)] xl:sticky xl:top-5 overflow-hidden">
      <div className="p-4 border-b border-[var(--line)]">
        <h2 className="font-semibold">Pregúntale a los datos</h2>
        <p className="text-xs text-[var(--ink-2)]">Las cifras salen de cálculos reales, no del modelo.</p>
      </div>
      <div ref={box} className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
        {!msgs.length && <div className="space-y-2">{ideas.map((i) => <button key={i} onClick={() => send(i)} className="block w-full text-left rounded-xl border border-[var(--line)] px-3 py-2 text-[var(--ink-2)] hover:border-[var(--brand)] hover:text-[var(--ink)] transition">{i}</button>)}</div>}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={"max-w-[85%] rounded-2xl px-3 py-2 whitespace-pre-wrap leading-relaxed " + (m.role === "user" ? "bg-[var(--brand)] text-white rounded-br-sm" : "bg-[var(--bg)] rounded-bl-sm")}>{m.text.replace(/\*\*/g, "")}</div>
          </div>
        ))}
        {busy && <div className="text-[var(--ink-2)]">Calculando…</div>}
      </div>
      <form className="p-3 border-t border-[var(--line)] flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="flex-1 rounded-full border border-[var(--line)] px-4 py-2 text-sm outline-none focus:border-[var(--brand)]" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Escribe tu pregunta…" />
        <button className="bg-[var(--brand)] text-white rounded-full px-4 text-sm font-medium disabled:opacity-50" disabled={busy}>Enviar</button>
      </form>
    </aside>
  );
}
