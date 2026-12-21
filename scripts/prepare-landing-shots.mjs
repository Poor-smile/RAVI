// Re-export the supplied, front-facing Raavi shots for the landing page.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const dest = join(root, "landing/assets/showcase");
const hero = join(root, "outputs/raavi-macos-shot/Raavi-AI-Review-2.4.13-Selected.png");
await mkdir(dest, {recursive:true});

async function exportShot(input, name) {
  const {size} = await input.webp({quality:91, effort:5, smartSubsample:true}).toFile(join(dest, name + ".webp"));
  console.log(name, Math.round(size / 1024), "KiB");
}
await exportShot(sharp(hero), "raavi-mac-full");
await exportShot(sharp(hero).resize(2200), "raavi-mac");
// Narrow screens show the comparison panel. The full window is always linked.
await exportShot(sharp(hero).extract({left:2154, top:750, width:738, height:960}), "raavi-review");
for (let i = 1; i <= 10; i++) {
  const id = String(i).padStart(2, "0");
  await exportShot(sharp(join(root, "outputs/raavi-shotlist/renders", id + ".png")), "rasht-" + id);
}
