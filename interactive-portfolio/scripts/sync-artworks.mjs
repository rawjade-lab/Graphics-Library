import fs from "fs";
import path from "path";

const cwd = process.cwd();
const artworksDir = path.join(cwd, "public", "artworks");
const outFile = path.join(cwd, "src", "data", "artworks.ts");

fs.mkdirSync(artworksDir, { recursive: true });
fs.mkdirSync(path.dirname(outFile), { recursive: true });

const files = fs
  .readdirSync(artworksDir)
  .filter((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f) && !f.startsWith("."))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));

const items = files.map((file, idx) => {
  const numMatch = file.match(/^(\d+)/);
  const num = numMatch
    ? String(parseInt(numMatch[1], 10)).padStart(2, "0")
    : String(idx + 1).padStart(2, "0");
  const cleanName =
    file
      .replace(/\.[^.]+$/, "")
      .replace(/^\d+[_\-\s]*/, "")
      .replace(/[_-]+/g, " ")
      .trim()
      .toUpperCase() || "ARTWORK";

  return {
    id: num,
    src: `/artworks/${file}`,
    title: `${num} · ${cleanName}`,
    caption: "Artwork piece",
  };
});

const content = `export interface ArtworkItem {
  id: string;
  src: string;
  title: string;
  caption: string;
}

export const ARTWORK_ITEMS: ArtworkItem[] = ${JSON.stringify(items, null, 2)};
`;

fs.writeFileSync(outFile, content, "utf8");
console.log("[sync-artworks] Synced", files.length, "files:", files);
