import { formatBRL } from "../format";

const WIDTH = 300;
const HEIGHT = 58;
const BAR_TOP = HEIGHT - 30;
const BAR_HEIGHT = 26;

const TONES = [1, 0.8, 0.64, 0.5, 0.38, 0.3];

type Hatch = { kind: "diag" | "dots" | "vert" | "cross" | "horiz"; gap: number; width: number };

/** Padrões de impressão para separar categorias sem recorrer a cor. */
const HATCH: Array<Hatch | null> = [
  null,
  { kind: "diag", gap: 4.4, width: 1.3 },
  { kind: "dots", gap: 4.6, width: 1 },
  { kind: "vert", gap: 4.2, width: 1.3 },
  { kind: "cross", gap: 4.6, width: 1.1 },
  { kind: "horiz", gap: 4.4, width: 1.3 }
];

export interface MeterSegment {
  name: string;
  expenseCents: number;
}

/**
 * Medidor impresso: a renda é a régua inteira; cada categoria ocupa um trecho
 * com tom e hachura próprios, e o que sobra fica em papel.
 */
export function Donut({
  incomeCents,
  expenseCents,
  segments = []
}: {
  incomeCents: number;
  expenseCents: number;
  segments?: MeterSegment[];
}) {
  const income = Math.max(incomeCents, 0);
  const spent = Math.max(expenseCents, 0);
  const spentPercent = income > 0 ? (spent / income) * 100 : 0;
  const over = spentPercent > 100;

  const label =
    income === 0
      ? "Sem entradas cadastradas."
      : `Gastos: ${Math.round(spentPercent)}% das entradas. Total gasto ${formatBRL(spent)}.`;

  const bars: Array<{ x: number; w: number; index: number }> = [];
  let cursor = 0;
  if (income > 0) {
    segments.forEach((segment, index) => {
      if (cursor >= WIDTH) return;
      const width = Math.min((segment.expenseCents / income) * WIDTH, WIDTH - cursor);
      if (width <= 0) return;
      bars.push({ x: cursor, w: Math.max(width - 0.8, 0.6), index: index % TONES.length });
      cursor += width;
    });
  }

  const ticks = Array.from({ length: 11 }, (_, index) => (index / 10) * WIDTH);

  return (
    <div className="donut-wrap">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
        <defs>
          {HATCH.map((hatch, index) => {
            if (!hatch) return null;
            const g = hatch.gap;
            return (
              <pattern key={index} id={`hatch-${index}`} patternUnits="userSpaceOnUse" width={g} height={g}>
                {hatch.kind === "dots" && (
                  <circle cx={g / 2} cy={g / 2} r="0.95" fill="var(--paper)" />
                )}
                {(hatch.kind === "diag" || hatch.kind === "cross") && (
                  <path
                    d={`M0 0 L${g} ${g} M${-g} 0 L0 ${g} M${g} 0 L${2 * g} ${g}`}
                    stroke="var(--paper)"
                    strokeWidth={hatch.width}
                  />
                )}
                {hatch.kind === "cross" && (
                  <path
                    d={`M0 ${g} L${g} 0 M${-g} ${g} L0 0 M${g} ${g} L${2 * g} 0`}
                    stroke="var(--paper)"
                    strokeWidth={hatch.width}
                  />
                )}
                {hatch.kind === "vert" && (
                  <path d={`M${g / 2} 0 V${g}`} stroke="var(--paper)" strokeWidth={hatch.width} />
                )}
                {hatch.kind === "horiz" && (
                  <path d={`M0 ${g / 2} H${g}`} stroke="var(--paper)" strokeWidth={hatch.width} />
                )}
              </pattern>
            );
          })}
        </defs>

        <rect x="0" y={BAR_TOP} width={WIDTH} height={BAR_HEIGHT} className="meter-track" />
        {bars.map((bar) => (
          <g key={bar.x}>
            <rect
              x={bar.x}
              y={BAR_TOP}
              width={bar.w}
              height={BAR_HEIGHT}
              fill="var(--ink)"
              fillOpacity={TONES[bar.index]}
            />
            {HATCH[bar.index] && (
              <rect x={bar.x} y={BAR_TOP} width={bar.w} height={BAR_HEIGHT} fill={`url(#hatch-${bar.index})`} />
            )}
            <rect
              x={bar.x}
              y={BAR_TOP}
              width={bar.w}
              height={BAR_HEIGHT}
              fill="none"
              stroke="var(--ink)"
              strokeOpacity="0.35"
              strokeWidth="0.7"
            />
          </g>
        ))}
        {over && <rect x="0" y={BAR_TOP} width={WIDTH} height={BAR_HEIGHT} className="meter-over" />}
        <line x1="0" y1={HEIGHT - 3} x2={WIDTH} y2={HEIGHT - 3} className="meter-rule" />
        {ticks.map((x, index) => (
          <line key={index} x1={x} y1={HEIGHT - 4} x2={x} y2={HEIGHT} className="meter-tick" />
        ))}

        <text x="0" y="18" className={over ? "donut-value over" : "donut-value"}>
          {income === 0 ? "0%" : `${Math.round(spentPercent)}%`}
        </text>
        <text x={WIDTH} y="18" textAnchor="end" className="donut-caption">
          {income === 0 ? "SEM ENTRADAS" : over ? "ACIMA DO ORÇAMENTO" : "DA RENDA GASTA"}
        </text>
      </svg>
    </div>
  );
}
