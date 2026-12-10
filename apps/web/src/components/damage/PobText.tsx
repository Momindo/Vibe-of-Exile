// Path of Building writes colour codes into its text: ^7 (grey), ^8 (dim), ^xRRGGBB.
const POB_COLORS: Record<string, string> = {
  "0": "#000000", "1": "#ff4444", "2": "#44ff44", "3": "#8888ff", "4": "#ffff44",
  "5": "#ff44ff", "6": "#44ffff", "7": "#d0d0d0", "8": "#7d8696", "9": "#666666",
};
const CODE = /(\^x[0-9A-Fa-f]{6}|\^\d)/;

export function stripPob(text: string): string {
  return text.replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, "");
}

/** One line of PoB text with its colours. Default text keeps the surrounding colour. */
export function PobText({ text, className }: { text: string; className?: string }) {
  const parts: { color?: string; text: string }[] = [];
  let color: string | undefined;
  for (const piece of text.split(CODE)) {
    if (piece.startsWith("^x")) color = `#${piece.slice(2)}`;
    else if (/^\^\d$/.test(piece)) color = piece === "^7" ? undefined : POB_COLORS[piece[1]];
    else if (piece) parts.push({ color, text: piece });
  }
  return (
    <span className={className}>
      {parts.map((p, i) => (
        <span key={i} style={{ color: p.color }}>{p.text}</span>
      ))}
    </span>
  );
}

/** A PoB breakdown: the steps PoB shows when you hover a number in its Calcs tab. */
export function Breakdown({ lines }: { lines: string[] }) {
  return (
    <div className="rounded border border-ink-750 bg-ink-950 px-2.5 py-2 font-mono text-[11.5px] leading-[1.55] text-ink-300">
      {lines.map((l, i) =>
        l.trim() === "" ? (
          <div key={i} className="h-1.5" />
        ) : (
          <div key={i} className={/^=/.test(stripPob(l)) ? "text-ink-200" : /:$/.test(stripPob(l)) ? "mt-0.5 font-sans font-semibold text-[#c9b27a]" : ""}>
            <PobText text={l} />
          </div>
        ),
      )}
    </div>
  );
}
