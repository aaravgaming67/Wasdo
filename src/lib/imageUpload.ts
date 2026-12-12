/**
 * Reads an uploaded image File with FileReader (readAsDataURL) and compresses/resizes
 * it on an HTML5 <canvas> (max width 800px, JPEG quality 0.7) so large phone photos
 * display immediately without freezing the UI or exceeding localStorage quota.
 */
export async function readUploadedImage(
  file: File,
  maxWidth = 800,
  quality = 0.7
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve) => {
    const img = new Image();

    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        // Fill white background before drawing in case PNG has transparency
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed);
      } catch {
        resolve(rawDataUrl);
      }
    };

    img.onerror = () => {
      // Fallback to object URL if image decoding fails
      try {
        resolve(URL.createObjectURL(file));
      } catch {
        resolve(rawDataUrl);
      }
    };

    img.src = rawDataUrl;
  });
}
