// PostToolUse (Edit|Write): formata o arquivo editado com o Prettier do projeto.
// Respeita .prettierrc e .prettierignore; ignora tipos que o Prettier não conhece.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Git Bash entrega "/c/Users/..."; Node no Windows usa "C:\Users\...". Normaliza os dois.
const toNative = (p) => path.resolve(p.replace(/^\/([a-zA-Z])\//, "$1:/"));

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const rawFile = input.tool_input?.file_path ?? input.tool_response?.filePath;
if (!rawFile) process.exit(0);
const file = toNative(rawFile);
const root = toNative(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const prettier = path.join(root, "node_modules", "prettier", "bin", "prettier.cjs");

if (!file || !existsSync(file) || !existsSync(prettier)) process.exit(0);
const relative = path.relative(root, file);
if (relative.startsWith("..") || path.isAbsolute(relative)) process.exit(0); // fora do projeto

const result = spawnSync(
  process.execPath,
  [prettier, "--write", "--ignore-unknown", "--log-level", "warn", file],
  { cwd: root, encoding: "utf8" },
);
if (result.status !== 0) {
  // Não bloqueia: só avisa o Claude que o arquivo tem erro de sintaxe para o Prettier.
  process.stderr.write(`prettier falhou em ${relative}:\n${result.stderr}`);
}
process.exit(0);
