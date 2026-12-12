import type { Template } from "@magicalmails/configuration";

/**
 * Original placeholder artwork drawn from shapes and text (no third-party imagery).
 * Used for template thumbnails until real template art is produced.
 */
export function CardArt({
  template,
  ratio = 5 / 7,
  title,
}: {
  template: Pick<Template, "colors" | "headline" | "slug">;
  ratio?: number;
  title?: string;
}) {
  const { bg, fg, accent } = template.colors;
  const w = 500;
  const h = Math.round(w / ratio);
  const id = `art-${template.slug}`;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={title ?? template.headline}
      className="block h-auto w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <clipPath id={id}>
          <rect width={w} height={h} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width={w} height={h} fill={bg} />
        <circle cx={w * 0.85} cy={h * 0.12} r={w * 0.34} fill={accent} opacity={0.9} />
        <circle cx={w * 0.08} cy={h * 0.92} r={w * 0.26} fill={accent} opacity={0.35} />
        <path
          d={`M0 ${h * 0.7} Q ${w * 0.35} ${h * 0.55} ${w * 0.7} ${h * 0.72} T ${w} ${h * 0.66} V ${h} H0 Z`}
          fill={fg}
          opacity={0.1}
        />
        <foreignObject x={w * 0.1} y={h * 0.38} width={w * 0.8} height={h * 0.3}>
          <div
            style={{
              color: fg,
              fontFamily: "var(--font-fraunces), Georgia, serif",
              fontSize: Math.round(w * 0.1),
              lineHeight: 1.05,
              fontWeight: 600,
            }}
          >
            {template.headline}
          </div>
        </foreignObject>
      </g>
    </svg>
  );
}
