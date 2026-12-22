import { call } from "./backend";

export type Stage = "before" | "after";
export type Photo = { id: string; stage: Stage; created_at: string; image: string };
export const photoSrc = (p: Photo) => `data:image/jpeg;base64,${p.image}`;

const MAX_SIDE = 1280;
const MAX_BYTES = 300_000;

/** Redraws the picture small enough to store. Redrawing also drops the location phones hide in photos. */
async function shrink(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.8, 0.6, 0.4, 0.2]) {
    const base64 = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (base64.length * 0.75 <= MAX_BYTES) return base64;
  }
  throw new Error("INVALID_PHOTO");
}

export async function addPhoto(plan: string, stage: Stage, file: File) {
  const image = await shrink(file).catch(() => { throw new Error("INVALID_PHOTO"); });
  await call("add_boat_photo", { p_plan: plan, p_stage: stage, p_image: image });
}
