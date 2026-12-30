import sharp from "sharp";
import { DriveError } from "./http";

/** The browser converts photos to a small JPEG first; this bounds anything sent another way. */
export const maxImageBytes = 4 * 1024 * 1024;

/**
 * Formats decoded on the server, identified from the file's own bytes (browsers report HEIC and
 * some other photos with an empty or wrong type). SVG is excluded: it is a document, not a photo.
 * The bundled image library reads AVIF but not HEIC, so HEIC is converted in the browser.
 */
const decodable = new Set(["jpeg", "png", "webp", "gif", "tiff", "heif"]);

const unreadable = "That photo couldn't be read. Try a screenshot of it, or a JPEG or PNG copy.";

/**
 * A coach picture in two sizes: `picture` is centred on the most interesting area (usually the face),
 * cropped square and stored small; `full` is the whole upright photo, used once to make the live
 * coach and never stored here. Uses the same format checks as shared photos.
 */
export async function prepareCoachPicture(file: Blob) {
  const dataUrl = await prepareImage(file, 2048);
  const full = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const picture = await sharp(full).resize(512, 512, { fit: "cover", position: sharp.strategy.attention }).jpeg({ quality: 85 }).toBuffer();
  return { picture, full };
}

/**
 * Decodes, orients, downsizes and re-encodes a shared photo as JPEG; metadata (e.g. GPS) is
 * dropped. Returns a data URL for one AI request; nothing is stored.
 */
export async function prepareImage(file: Blob, maxSide = 1024) {
  if (file.size < 16) throw new DriveError(400, unreadable, "invalid-image");
  if (file.size > maxImageBytes) throw new DriveError(400, "That photo is too large. Try a smaller one or a screenshot.", "invalid-image");
  const input = Buffer.from(await file.arrayBuffer());
  let format: string | undefined;
  let compression: string | undefined;
  try {
    ({ format, compression } = await sharp(input).metadata());
  } catch {
    throw new DriveError(400, unreadable, "invalid-image");
  }
  if (!format || !decodable.has(format) || (format === "heif" && compression !== "av1")) {
    throw new DriveError(400, format === "heif"
      ? "This browser couldn't convert that iPhone (HEIC) photo. Try a screenshot of it, or set the camera to \"Most Compatible\"."
      : unreadable, "invalid-image");
  }
  try {
    // "error" (not "warning") still accepts phone photos with harmless quirks such as trailing bytes.
    const jpeg = await sharp(input, { limitInputPixels: 50_000_000, failOn: "error" })
      .autoOrient().resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    throw new DriveError(400, unreadable, "invalid-image");
  }
}
