import { useState } from "react";
import { iconUrl } from "../data/items";

const FRAME: Record<string, string> = {
  UNIQUE: "border-[#c87a3a99] bg-[radial-gradient(circle_at_50%_40%,#24150b,#0b0d12)]",
  RARE: "border-[#e3cb5c99] bg-[radial-gradient(circle_at_50%_40%,#221f0c,#0b0d12)]",
  MAGIC: "border-[#7f9df099] bg-[radial-gradient(circle_at_50%_40%,#10162a,#0b0d12)]",
};
const PLAIN = "border-ink-600 bg-[radial-gradient(circle_at_50%_40%,#1a1d24,#0b0d12)]";

/** Item art from the game in a rarity-coloured frame, or a neutral placeholder when there is none. */
export function ItemIcon({ icon, alt, rarity, className = "", frame = true }: { icon?: string; alt: string; rarity?: string; className?: string; frame?: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = iconUrl(icon);
  const box = frame ? `rounded border ${FRAME[rarity ?? ""] ?? PLAIN}` : "";
  return (
    <div className={`flex flex-none items-center justify-center overflow-hidden ${box} ${className}`}>
      {src && !failed ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="max-h-[90%] max-w-[90%] object-contain" draggable={false} />
      ) : (
        <span aria-hidden className="text-ink-500">◇</span>
      )}
    </div>
  );
}
