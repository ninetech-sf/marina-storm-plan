import { call } from "./backend";
import { toJpeg } from "./jpeg";

export type Stage = "before" | "after";
export type Photo = { id: string; stage: Stage; created_at: string; image: string };
export const photoSrc = (p: Photo) => `data:image/jpeg;base64,${p.image}`;

export async function addPhoto(plan: string, stage: Stage, file: File) {
  const image = await createImageBitmap(file).then((picture) => toJpeg(picture, 1280, 300_000).image).catch(() => { throw new Error("INVALID_PHOTO"); });
  await call("add_boat_photo", { p_plan: plan, p_stage: stage, p_image: image });
}
