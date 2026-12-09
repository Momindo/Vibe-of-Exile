// Sprite sheets made by packages/engine/scripts/build-tree-art.py from Path of Building's game textures.
export interface ArtSet {
  base: string;
  sheets: string[];
  /** key -> [sheet, x, y, w, h] */
  sprites: Record<string, [number, number, number, number, number]>;
  backgrounds: Record<string, string>;
}

const cache = new Map<string, Promise<ArtSet | null>>();

/** "tree" or "gems". Resolves null when the art wasn't generated (the UI then falls back to plain shapes). */
export function loadArt(set: "tree" | "gems"): Promise<ArtSet | null> {
  let p = cache.get(set);
  if (!p) {
    const base = `${import.meta.env.BASE_URL}${set}/`;
    p = fetch(`${base}art.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j ? { base, ...j } : null))
      .catch(() => null);
    cache.set(set, p);
  }
  return p;
}

const images = new Map<string, HTMLImageElement>();
/** Shared, cached <img> for a sheet or background; call img.decode() or wait for load before drawing. */
export function artImage(url: string): HTMLImageElement {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = url;
    images.set(url, img);
  }
  return img;
}

/** CSS for showing one sprite as a DOM element of the given size. */
export function spriteStyle(art: ArtSet, key: string | undefined, size: number): React.CSSProperties | null {
  const s = key ? art.sprites[key] : undefined;
  if (!s) return null;
  const [sheet, x, y, w, h] = s;
  const scale = size / Math.max(w, h);
  return {
    width: size,
    height: size,
    backgroundImage: `url(${art.base}${art.sheets[sheet]})`,
    backgroundPosition: `${-x * scale}px ${-y * scale}px`,
    backgroundSize: `${2048 * scale}px auto`,
    backgroundRepeat: "no-repeat",
  };
}
