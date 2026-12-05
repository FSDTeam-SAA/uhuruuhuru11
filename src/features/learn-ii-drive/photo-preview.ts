const jpegSignature = [0xff, 0xd8, 0xff];
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export const maxPreviewBytes = 8 * 1024 * 1024;

export const photoPreviewAccept = "image/jpeg,image/png,.jpg,.jpeg,.png";
export const photoPreviewHint = "JPEG or PNG, up to 8 MB.";

export async function validatePreviewPhoto(file: File): Promise<string | null> {
  if (file.size > maxPreviewBytes) return "Choose a photo up to 8 MB.";

  const header = new Uint8Array(await file.slice(0, pngSignature.length).arrayBuffer());
  const jpeg = jpegSignature.every((byte, index) => header[index] === byte);
  const png = pngSignature.every((byte, index) => header[index] === byte);

  return jpeg || png ? null : "Choose a valid JPEG or PNG photo.";
}
