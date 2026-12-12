/**
 * Reads an uploaded image File with FileReader (readAsDataURL) and compresses/resizes
 * it on an HTML5 <canvas> so large phone photos stay well under Firestore document
 * limits and render instantly without freezing the UI.
 */
export async function readUploadedImage(
  file: File,
  maxWidth = 720,
  quality = 0.68,
  maxChars = 160_000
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

  return new Promise<string>((resolve, reject) => {
    const img = new Image();

    img.onload = () => {
      try {
        let currentWidth = Math.min(img.width, maxWidth);
        let currentQuality = quality;
        let compressed = '';

        for (let attempt = 0; attempt < 5; attempt++) {
          const scale = currentWidth / img.width;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          compressed = canvas.toDataURL('image/jpeg', currentQuality);
          if (compressed.length <= maxChars) {
            resolve(compressed);
            return;
          }
          currentWidth = Math.round(currentWidth * 0.75);
          currentQuality = Math.max(0.35, currentQuality - 0.1);
        }

        if (compressed && compressed.length <= maxChars) {
          resolve(compressed);
        } else {
          reject(new Error('Image is too large. Please choose a smaller photo.'));
        }
      } catch {
        reject(new Error('Could not process the selected image.'));
      }
    };

    img.onerror = () => {
      reject(new Error('Could not decode the selected image file.'));
    };

    img.src = rawDataUrl;
  });
}
