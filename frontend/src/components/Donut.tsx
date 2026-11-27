import { formatBRL } from "../format";

export interface DonutItem {
  name: string;
  color: string;
  value: number;
}

export function Donut({ items, total }: { items: DonutItem[]; total: number }) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const sum = items.reduce((acc, item) => acc + item.value, 0);
  let offset = 0;

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 180 180" role="img" aria-label={`Despesas por categoria: ${formatBRL(total)}`}>
        <circle cx="90" cy="90" r={radius} className="donut-track" strokeWidth="24" fill="none" />
        {sum > 0 &&
          items.map((item) => {
            const length = (item.value / sum) * circumference;
            const circle = (
              <circle
                key={item.name}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={item.color}
                strokeWidth="24"
                strokeDasharray={`${length} ${circumference - length}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                transform="rotate(-90 90 90)"
              />
            );
            offset += length;
            return circle;
          })}
        <text x="90" y="86" textAnchor="middle" className="donut-value">
          {formatBRL(total)}
        </text>
        <text x="90" y="106" textAnchor="middle" className="donut-caption">
          em despesas
        </text>
      </svg>
    </div>
  );
}
