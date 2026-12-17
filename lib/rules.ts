// Reglas del incidente en un solo lugar. Sin imports de servidor (fs) para que también las pueda usar el navegador.
export const INCIDENT = {
  drop: 0.25, // caída mínima frente a lo esperado
  minMinutes: 15, // duración mínima del episodio
  minExpected: 500_000, // solo cuenta si lo esperado supera esto (evita la noche)
  mergeGapMin: 10, // huecos de hasta esto se fusionan en un mismo episodio
};

// Texto único que usan el dashboard y el chat, para que nunca digan una regla distinta a la que se calcula.
export const incidentText = `${INCIDENT.minMinutes}+ min con ${Math.round(INCIDENT.drop * 100)} % o más por debajo de lo esperado, solo en horas donde lo esperado supera ${INCIDENT.minExpected / 1000} mil tiendas`;
