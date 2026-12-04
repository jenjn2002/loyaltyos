const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

/** Save a bounded raster image with the reward; no public image host is needed. */
export async function rewardImageFileToDataUrl(file: File): Promise<string> {
  if (!IMAGE_TYPES.has(file.type)) throw new Error("Choose a PNG, JPG, WebP or GIF image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose an image smaller than 5 MB.");
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error("Could not read this image. Try another file."));
    const reader = new FileReader();
    reader.onerror = fail;
    reader.onload = () => {
      const image = new Image();
      image.onerror = fail;
      image.onload = () => {
        try {
          if (!image.naturalWidth || !image.naturalHeight) return fail();
          const scale = Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext("2d");
          if (!context) return fail();
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const encoded = canvas.toDataURL("image/webp", 0.85);
          if (!/^data:image\/(webp|png);base64,/.test(encoded) || encoded.length > 700_000) return fail();
          resolve(encoded);
        } catch { fail(); }
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
