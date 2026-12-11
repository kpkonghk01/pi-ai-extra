// Writes every TypeScript code block (```ts, ```tsx, ```typescript) in README.md and
// packages/*/README.md to .out/, one module per block, so `tsc -p docs/snippets` type-checks them
// against the packages' built declarations. A file is named after its README and the line the
// block starts on (`packages-kie-README.md-L12.ts`), so an error at (3,5) is on line 12 + 3.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const out = join(here, ".out");

const readmes = [
  join(root, "README.md"),
  ...readdirSync(join(root, "packages"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(root, "packages", entry.name, "README.md"))
    .filter((path) => {
      try {
        readFileSync(path);
        return true;
      } catch {
        return false;
      }
    }),
];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

let count = 0;
for (const readme of readmes) {
  const name = relative(root, readme).replaceAll("/", "-");
  const lines = readFileSync(readme, "utf8").split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const open = /^```(ts|tsx|typescript)\s*$/.exec(lines[index] ?? "");
    if (!open) continue;
    const start = index + 1;
    let end = start;
    while (end < lines.length && !/^```\s*$/.test(lines[end] ?? "")) end += 1;
    const extension = open[1] === "tsx" ? "tsx" : "ts";
    // Line `start` of the README is line 1 of the file, so the name gives the fence's own line.
    writeFileSync(join(out, `${name}-L${index + 1}.${extension}`), `${lines.slice(start, end).join("\n")}\n`);
    count += 1;
    index = end;
  }
}
console.log(`docs/snippets: ${count} TypeScript blocks from ${readmes.length} READMEs`);
