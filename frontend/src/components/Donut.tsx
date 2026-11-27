import { formatBRL } from "../format";

export interface DonutItem {
  name: string;
  color: string;
  value: number;
}

const SIZE = 180;
const CENTER = SIZE / 2;
const RADIUS = 64;
const OVER_RING_RADIUS = 78;
const STROKE = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function Donut({
  items,
  incomeCents,
  expenseCents
}: {
  items: DonutItem[];
  incomeCents: number;
  expenseCents: number;
}) {
  const income = Math.max(incomeCents, 0);
  const spent = Math.max(expenseCents, 0);
  const spentPercent = income > 0 ? (spent / income) * 100 : 0;
  const over = spentPercent > 100;
  let offset = 0;

  const arcs =
    income === 0
      ? []
      : items.map((item, index) => {
          const scale = item.value / income;
          const length = Math.min(
            Math.max(scale * CIRCUMFERENCE, 0),
            Math.max(CIRCUMFERENCE - offset, 0)
          );
          const circle = (
            <circle
              key={`${item.name}-${index}`}
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={item.color}
              strokeWidth={STROKE}
              strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
          );
          offset += length;
          return circle;
        });

  const freeLength =
    income === 0 ? 0 : Math.max(CIRCUMFERENCE - offset, 0);

  const label =
    income === 0
      ? "Sem entradas cadastradas."
      : `Gastos: ${Math.round(spentPercent)}% das entradas. Total gasto ${formatBRL(spent)}.`;

  return (
    <div className="donut-wrap">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label}>
        <circle
          cx={CENTER} cy={CENTER} r={RADIUS}
          className="donut-track" strokeWidth={STROKE} fill="none"
        />
        {freeLength > 0 && (
          <circle
            cx={CENTER} cy={CENTER} r={RADIUS}
            className="donut-free"
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${freeLength} ${CIRCUMFERENCE - freeLength}`}
            strokeDashoffset={-offset}
            strokeLinecap="butt"
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
          />
        )}
        {arcs}
        {over && (
          <circle
            cx={CENTER} cy={CENTER} r={OVER_RING_RADIUS}
            fill="none" stroke="var(--expense)" strokeWidth="2"
          />
        )}
        <text x={CENTER} y={CENTER - 4} textAnchor="middle"
          className={over ? "donut-value over" : "donut-value"}>
          {income === 0 ? "0%" : `${Math.round(spentPercent)}%`}
        </text>
        <text x={CENTER} y={CENTER + 16} textAnchor="middle" className="donut-caption">
          {income === 0 ? "sem entradas" : over ? "acima do orçamento" : "gasto"}
        </text>
      </svg>
    </div>
  );
}
