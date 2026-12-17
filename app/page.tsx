import Chat from "@/components/Chat";
import Dashboard from "@/components/Dashboard";
import QrOverlay from "@/components/QrOverlay";

export default function Home() {
  return (
    <>
      <header className="bg-white border-b border-[var(--line)]">
        <div className="max-w-[1400px] mx-auto px-5 py-4 flex items-center gap-3">
          <div className="size-9 rounded-xl bg-[var(--brand)] grid place-items-center text-white font-bold">R</div>
          <div>
            <h1 className="font-semibold leading-tight">Disponibilidad de tiendas</h1>
            <p className="text-xs text-[var(--ink-2)]">Tiendas visibles en la app · 1–11 feb 2026 · hora Colombia</p>
          </div>
          <a href="#chat" className="xl:hidden ml-auto whitespace-nowrap rounded-full bg-[var(--brand)] text-white text-sm font-medium px-4 py-2">Chat</a>
        </div>
      </header>
      <main className="max-w-[1400px] mx-auto p-5 grid xl:grid-cols-[1fr_380px] gap-5 items-start">
        <Dashboard />
        <Chat />
      </main>
      <QrOverlay />
    </>
  );
}
