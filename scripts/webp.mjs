// Photos on the site are WebP: 5-10x smaller than the PNG/JPG they come from, same look, transparency kept.
// sharp comes with Astro; if it is missing, toWebp returns null and the caller keeps the original file.
let sharpLoad;
const loadSharp = () => (sharpLoad ??= import("sharp").then((m) => m.default).catch(() => null));

// Longest side in pixels. Cards show photos at ~250 px and the product page at ~500 px, so 1000 is sharp on retina screens.
export const MAX_SIDE = 1000;

// input: file path or Buffer. Whole photo, never cropped (fit "inside"); phone photos are turned upright (rotate()).
export async function toWebp(input) {
  const sharp = await loadSharp();
  if (!sharp) return null;
  return sharp(input)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, effort: 5 })
    .toBuffer();
}
