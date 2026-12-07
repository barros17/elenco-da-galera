// Prepara dist/client para o GitHub Pages (hospedagem estática sem reescrita de rotas):
// - index.html: a raiz da subpasta abre o app;
// - 404.html: qualquer outra rota também abre o app (o roteador resolve no navegador);
// - .nojekyll: o Pages não ignora arquivos que começam com "_" (ex.: _shell.html).
import { copyFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const dir = process.argv[2] ?? "dist/client";
const shell = join(dir, "_shell.html");
await copyFile(shell, join(dir, "index.html"));
await copyFile(shell, join(dir, "404.html"));
await writeFile(join(dir, ".nojekyll"), "");
console.log(`GitHub Pages pronto em ${dir}`);
