import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { z } from "zod";

const root = "public/assets/talents";
const output = root + "/thumbs";
const manifest = "src/components/portrait-assets.json";
const ratio = z.number().positive().max(1);
const sources = z.record(z.string().regex(/^tal_[a-z0-9_]+$/), z.object({
  focus: z.tuple([ratio, ratio, ratio]),
})).parse(JSON.parse(await readFile(root + "/sources.json", "utf8")));

await mkdir(output, { recursive: true });
const assets = {};
const generated = new Set();

for (const [id, { focus: [cx, cy, fraction] }] of Object.entries(sources)) {
  const image = sharp(await readFile(`${root}/${id}.webp`));
  const { width, height } = await image.metadata();
  const side = Math.max(1, Math.round(fraction * Math.min(width, height)));
  const start = (c, length) => Math.max(0, Math.min(length - side, Math.round(c * length - side / 2)));
  const crop = image.extract({ left: start(cx, width), top: start(cy, height), width: side, height: side });
  assets[id] = {};
  for (const size of [96, 256]) {
    const bytes = await crop.clone().resize(size, size).webp({ quality: 84 }).toBuffer();
    // Hash the actual output so crop, original and encoder changes all invalidate safely.
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
    const file = `${size}-${hash}.webp`;
    await writeFile(`${output}/${file}`, bytes);
    generated.add(file);
    assets[id][size] = hash;
  }
}
await writeFile(manifest, JSON.stringify(assets) + "\n");
for (const file of await readdir(output)) {
  if (/^(96|256)-[a-f0-9]{20}\.webp$/.test(file) && !generated.has(file)) {
    await unlink(`${output}/${file}`);
  }
}
