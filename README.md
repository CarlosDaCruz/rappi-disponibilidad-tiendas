# Disponibilidad de tiendas · Dashboard + chat

Dashboard web y chat sobre la métrica `synthetic_monitoring_visible_stores` (tiendas visibles en la app, una lectura cada 10 s, 1–11 feb 2026, hora Colombia).

## Qué incluye

- **Dashboard:** indicadores, serie de tiempo con huecos y línea de "esperado", mapa de calor día × hora, promedio por hora, resumen por día, incidentes y huecos sin datos. Filtros por día y rango de horas.
- **Chat:** responde preguntas sobre los mismos datos. Gemini decide qué cálculo pedir y el servidor lo ejecuta (`lib/data.ts`), así las cifras salen del código y no del modelo.

## Decisiones

- **Los datos son un medidor agregado**, no eventos online/offline por tienda: no se puede saber qué tienda cayó, solo cuántas había visibles.
- **Esperado** = mediana de los otros días en el mismo tramo de 5 min. **Incidente** = ver `lib/rules.ts` (hoy: 15+ min con 25 % o más por debajo de lo esperado).
- **Chat con funciones en vez de embeddings:** los datos son numéricos y las búsquedas semánticas fallan en promedios y máximos.
- Los CSV originales (201 ventanas que se solapan) se unieron en `data/availability.csv`.

## Correr en local

```bash
npm install
echo GEMINI_API_KEY=tu_clave > .env.local   # clave gratis en aistudio.google.com/apikey
npm run dev
```

Variable opcional: `GEMINI_MODEL` (por defecto `gemini-3.5-flash-lite`).

## Límites conocidos

- La mediana mezcla semana y fin de semana; con más días convendría comparar por día de la semana.
- El plan gratis de Gemini tiene límites por minuto y por día, y a veces responde "alta demanda" (el servidor reintenta).
