import { toJpeg } from "./jpeg";

/** The marina's own drawing. It is always 1000 units wide, so slips keep their place at any resolution. */
export type MarinaPlan = { image: string; height: number };

async function firstPage(file: Blob): Promise<HTMLCanvasElement> {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdf.getDocument({ data: await file.arrayBuffer() });
  try {
    const page = await (await task.promise).getPage(1);
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 1800 / Math.max(size.width, size.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return canvas;
  } finally {
    await task.destroy();
  }
}

export async function readPlan(file: Blob): Promise<MarinaPlan> {
  try {
    const picture = file.type === "application/pdf" ? await firstPage(file) : await createImageBitmap(file);
    const { image, width, height } = toJpeg(picture, 1800, 400_000);
    const units = Math.round((1000 * height) / width);
    if (units < 200 || units > 4000) throw new Error("shape");
    return { image, height: units };
  } catch {
    throw new Error("INVALID_PLAN");
  }
}
