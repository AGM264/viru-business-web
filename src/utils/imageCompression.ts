export async function compressImageFileToDataUrl(
  file: File,
  maxWidthPx = 800
): Promise<string> {
  const imageBitmap = await loadHtmlImage(file);
  const scale =
    imageBitmap.width > maxWidthPx ? maxWidthPx / imageBitmap.width : 1;
  const targetWidth = Math.max(1, Math.round(imageBitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(imageBitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("No se pudo inicializar el procesador de imagen.");
  }

  ctx.drawImage(imageBitmap, 0, 0, targetWidth, targetHeight);

  let dataUrl = canvas.toDataURL("image/jpeg", 0.74);
  if (dataUrl.length > 640_000) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.54);
  }
  if (dataUrl.length > 720_000) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.4);
  }
  return dataUrl;
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("El archivo seleccionado no es una imagen válida."));
    };
    img.src = objectUrl;
  });
}
