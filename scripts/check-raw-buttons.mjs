import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const roots = ["src/components", "src/routes"];
const exceptions = new Set([
  "src/components/ui/",
  "src/components/campo/PitchSlotCard.tsx",
  "src/components/campo/Bench.tsx",
  "src/components/campo/FifaPitch.tsx",
  "src/components/responsive-dialog.tsx",
  "src/components/AbaElenco.tsx",
  "src/components/AbaJogos.tsx",
  "src/components/AbaSecao.tsx",
  "src/components/GameStylesPanel.tsx",
  "src/components/PlayerForm.tsx",
]);

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (entry.isFile() && entry.name.endsWith(".tsx")) files.push(path);
  }
  return files;
}

const matches = [];
for (const root of roots) {
  for (const file of await walk(root)) {
    const normalized = relative(process.cwd(), file).replaceAll("\\", "/");
    if ([...exceptions].some((exception) => normalized.startsWith(exception))) continue;
    const text = await readFile(file, "utf8");
    for (const match of text.matchAll(/<button\b/g)) {
      const before = text.slice(0, match.index);
      const line = before.split("\n").length;
      matches.push(`${normalized}:${line}`);
    }
  }
}

if (matches.length > 0) {
  throw new Error(
    `Botões crus encontrados fora de src/components/ui/:\n${matches.join("\n")}\nUse Button, IconButton, FilterChip ou ActionBar.`,
  );
}
