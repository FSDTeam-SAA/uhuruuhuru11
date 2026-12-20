/**
 * Turns whatever photo a student picks, pastes or drops into a small, upright JPEG before upload.
 *
 * Phones and computers hand over very different files: iPhone HEIC/HEIF (often with an empty or
 * generic type on Windows and Android), AVIF, WebP, PNG screenshots with transparency, GIFs, BMP,
 * TIFF, multi-megapixel originals with EXIF rotation. The browser decodes what it can; HEIC, which
 * most browsers other than Safari cannot open, goes through a decoder that is only downloaded when
 * such a photo is chosen. Re-encoding also strips metadata such as GPS location before upload.
 */

/** A message written for the student, explaining why a file can't be used. */
export class PhotoError extends Error {}

/** Picking a huge file can freeze a phone; anything a camera produces fits well within this. */
const maxInputBytes = 60 * 1024 * 1024;
/** Formats the server can convert itself, for browsers that can't open them (e.g. TIFF outside Safari). */
const serverReadable = new Set<Kind>(["jpeg", "png", "gif", "webp", "tiff", "avif"]);
/** Must stay under the server's 4 MB photo limit, leaving room for the rest of the upload. */
const maxServerBytes = 3_900_000;

type Kind = "jpeg" | "png" | "gif" | "webp" | "bmp" | "tiff" | "ico" | "heic" | "avif" | "svg" | "pdf" | "video" | "raw" | "unknown";

const rawCamera = /\.(dng|cr2|cr3|nef|arw|orf|rw2|raf|srw|pef|3fr|erf)$/i;
const heifBrands = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1", "heif"]);

/** Identifies a file from its first bytes, since the browser-reported type is often missing or wrong. */
async function sniff(file: File): Promise<Kind> {
  if (rawCamera.test(file.name)) return "raw";
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const text = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpeg";
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (text(0, 4) === "GIF8") return "gif";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "webp";
  if (text(0, 2) === "BM") return "bmp";
  if (text(0, 4) === "II*\0" || text(0, 4) === "MM\0*") return "tiff";
  if (text(0, 4) === "\0\0\x01\0") return "ico";
  if (text(0, 4) === "%PDF") return "pdf";
  if (text(4, 8) === "ftyp") {
    // ISO media: the major brand and compatible brands say whether it's AVIF, HEIC or a video.
    const boxEnd = Math.min(head.length, (head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]);
    const brands = [text(8, 12)];
    for (let at = 16; at + 4 <= boxEnd; at += 4) brands.push(text(at, at + 4));
    if (brands.some((brand) => brand === "avif" || brand === "avis")) return "avif";
    if (brands.some((brand) => heifBrands.has(brand))) return "heic";
    return "video";
  }
  const start = new TextDecoder().decode(head).trimStart().toLowerCase();
  if (start.startsWith("<svg") || (start.startsWith("<?xml") && /\.svgz?$/i.test(file.name))) return "svg";
  if (file.type.startsWith("video/")) return "video";
  return "unknown";
}

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function viaBitmap(file: Blob): Promise<Decoded> {
  // "from-image" applies the camera's EXIF rotation, so portrait phone photos stay upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
}

/** <img> decodes a few formats createImageBitmap rejects in some browsers (SVG, TIFF in Safari). */
async function viaElement(file: Blob): Promise<Decoded> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    // An SVG without its own size reports 0; draw it at a readable size instead.
    const width = image.naturalWidth || 1200;
    const height = image.naturalHeight || Math.round(width * 0.75);
    return { source: image, width, height, close: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function decodeHeic(file: Blob): Promise<Decoded> {
  // The CSP-safe build needs no eval or WebAssembly, so it runs under the app's script policy.
  const { heicTo } = await import("heic-to/csp");
  const bitmap = await heicTo({ blob: file, type: "bitmap" });
  return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
}

async function decode(file: File, kind: Kind): Promise<Decoded> {
  const attempts: Array<() => Promise<Decoded>> = kind === "svg"
    ? [() => viaElement(file)]
    // Safari opens HEIC natively, which is faster than the downloaded decoder.
    : kind === "heic" ? [() => viaBitmap(file), () => decodeHeic(file)]
    : [() => viaBitmap(file), () => viaElement(file)];
  for (const attempt of attempts) {
    try {
      const decoded = await attempt();
      if (decoded.width > 0 && decoded.height > 0) return decoded;
      decoded.close();
    } catch {
      // Try the next decoder.
    }
  }
  throw new PhotoError(kind === "heic"
    ? "We couldn't open that iPhone photo. Try a screenshot of it instead."
    : "We couldn't open that image. Try a screenshot of it, or a JPEG or PNG copy.");
}

function reject(kind: Kind) {
  switch (kind) {
    case "pdf": return "That's a PDF. Share a photo or a screenshot of the page instead.";
    case "video": return "That's a video. Share a photo, or a screenshot from the video.";
    case "raw": return "RAW camera files can't be opened here. Share the JPEG or HEIC version of the photo.";
    default: return null;
  }
}

/** Width and height are 0 when the original is sent for the server to convert. */
export type PreparedPhoto = { blob: Blob; width: number; height: number };

/**
 * Decodes any common image and re-encodes it as a JPEG no larger than `maxSide` pixels on its
 * longest edge. Transparent areas (screenshots, stickers) become white instead of black.
 */
export async function normalizePhoto(file: File, { maxSide = 1600, quality = 0.86 } = {}): Promise<PreparedPhoto> {
  if (file.size === 0) throw new PhotoError("That file is empty. Choose another photo.");
  if (file.size > maxInputBytes) throw new PhotoError("That file is too large. Choose a photo under 60 MB, or take a screenshot of it.");
  const kind = await sniff(file);
  const refusal = reject(kind);
  if (refusal) throw new PhotoError(refusal);
  if (kind === "unknown" && file.type && !file.type.startsWith("image/")) throw new PhotoError("That file isn't a photo. Choose an image from your camera or gallery.");

  let image: Decoded;
  try {
    image = await decode(file, kind);
  } catch (failure) {
    // The server can still convert some formats this browser can't open, if the file is small enough.
    if (serverReadable.has(kind) && file.size <= maxServerBytes) return { blob: file, width: 0, height: 0 };
    throw failure;
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoError("This browser couldn't prepare the photo. Try another browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob) throw new PhotoError("This browser couldn't prepare the photo. Try a smaller photo or a screenshot.");
    return { blob, width: canvas.width, height: canvas.height };
  } finally {
    image.close();
  }
}

/**
 * Shrinks a gallery photo before upload: phone originals can exceed the server's body limit.
 * Used for the coach portrait, which needs more detail than a photo shared in chat.
 */
export async function preparePhoto(file: File): Promise<Blob> {
  return (await normalizePhoto(file, { maxSide: 2560, quality: 0.9 })).blob;
}

/** The first image in a paste or drop, if any; files with no type are included because HEIC often has none. */
export function imageFrom(items: DataTransfer | null): File | null {
  const files = Array.from(items?.files ?? []);
  return files.find((file) => file.type.startsWith("image/")) ?? files.find((file) => file.type === "") ?? null;
}
