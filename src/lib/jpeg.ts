/** Redraws a picture small enough to store, as base64. Redrawing also drops the location phones hide in photos. */
export function toJpeg(picture: ImageBitmap | HTMLCanvasElement, maxSide: number, maxBytes: number) {
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "white";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.8, 0.6, 0.4, 0.2]) {
    const image = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (image.length * 0.75 <= maxBytes) return { image, width: canvas.width, height: canvas.height };
  }
  throw new Error("too large");
}
