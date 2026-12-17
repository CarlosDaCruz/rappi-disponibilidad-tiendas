"use client";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";

// Oculto: se abre con la tecla Q (fuera de campos de texto) y se cierra con Esc o clic. Pensado para proyectar y que el público entre desde el celular.
export default function QrOverlay() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setUrl(null);
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() === "q" && !e.ctrlKey && !e.metaKey && !/INPUT|SELECT|TEXTAREA/.test(t.tagName)) setUrl((u) => (u ? null : location.origin));
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  if (!url) return null;
  return (
    <div onClick={() => setUrl(null)} className="fixed inset-0 z-50 bg-white grid place-items-center">
      <div className="text-center">
        <QRCodeSVG value={url} size={Math.min(420, innerWidth - 64)} />
        <p className="mt-6 text-xl font-semibold">{url.replace("https://", "")}</p>
        <p className="text-sm text-[var(--ink-2)]">Escanea para abrir en tu celular</p>
      </div>
    </div>
  );
}
