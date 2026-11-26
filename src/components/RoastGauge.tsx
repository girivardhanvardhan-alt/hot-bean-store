interface RoastGaugeProps {
  level: 1 | 2 | 3 | 4 | 5;
  label: string;
  compact?: boolean;
}

export function RoastGauge({ level, label, compact = false }: RoastGaugeProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div
        className="flex items-center gap-1.5"
        role="img"
        aria-label={`Roast intensity ${level} out of 5, ${label}`}
      >
        {[1, 2, 3, 4, 5].map((step) => {
          const isFilled = step <= level;
          const fillClass = isFilled
            ? step >= 4
              ? 'bg-[#3E2723]'
              : 'bg-[#C8913A]'
            : 'bg-[#E8E2D3]';

          return (
            <span
              key={step}
              className={`block rounded-full transition-colors ${
                compact ? 'w-3.5 h-1.5' : 'w-5 h-2'
              } ${fillClass}`}
            />
          );
        })}
      </div>
      <span className="text-xs font-medium text-[#52443D] tabular-nums whitespace-nowrap">
        {label} · {level}/5
      </span>
    </div>
  );
}
