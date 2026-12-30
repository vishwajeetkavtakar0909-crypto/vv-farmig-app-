/**
 * Resize and compress a user-selected image file to at most maxDimension (default 800px)
 * and keep the resulting data URL well under the 2MB server upload limit.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 800,
  initialQuality = 0.8
): Promise<string> {
  if (!file || !file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (JPG, PNG, or WEBP).");
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not decode image."));
    el.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return dataUrl;
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Iteratively compress JPEG until safely under ~1.8 MB (server limit is 2 MB)
  let quality = initialQuality;
  let result = canvas.toDataURL("image/jpeg", quality);
  const maxBytes = 1_800_000;
  while (result.length > maxBytes && quality > 0.45) {
    quality -= 0.1;
    result = canvas.toDataURL("image/jpeg", quality);
  }
  if (result.length > 2_000_000) {
    throw new Error("Image is still too large after compression. Please pick a smaller photo.");
  }
  return result;
}
