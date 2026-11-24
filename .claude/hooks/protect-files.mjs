// PreToolUse (Edit|Write): bloqueia edições em arquivos que não devem ser escritos à mão.
import { readFileSync } from "node:fs";
import path from "node:path";

// Git Bash entrega "/c/Users/..."; Node no Windows usa "C:\Users\...". Normaliza os dois.
const toNative = (p) => path.resolve(p.replace(/^\/([a-zA-Z])\//, "$1:/"));

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const rawFile = input.tool_input?.file_path;
if (!rawFile) process.exit(0);

const file = toNative(rawFile);
const root = toNative(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const relative = path.relative(root, file).split(path.sep).join("/");
const name = path.basename(file);

const rules = [
  {
    match: () => /^\.env(\..+)?$/.test(name) && name !== ".env.example",
    reason: "arquivos .env guardam chaves; edite-os você mesmo",
  },
  {
    match: () => ["bun.lock", "package-lock.json", "pnpm-lock.yaml"].includes(name),
    reason: "lockfiles só mudam via `bun install`/`bun add`",
  },
  {
    match: () => relative === "src/routeTree.gen.ts",
    reason: "gerado pelo TanStack Router plugin; altere as rotas em src/routes/",
  },
];

const hit = rules.find((rule) => rule.match());
if (hit) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `Bloqueado por .claude/hooks/protect-files.mjs: ${relative} — ${hit.reason}.`,
      },
    }),
  );
}
process.exit(0);
