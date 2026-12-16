// Writes every TypeScript code block in README.md and packages/*/README.md to .out/, one module
// per block, so `tsc -p docs/snippets` type-checks them against the packages' built declarations.
// A block is a ``` or ~~~ fence tagged ts, tsx, mts or typescript (any case, any info after it),
// at any indent, such as inside a list. A file is named after its README and the line of its
// opening fence (`packages-kie-README.md-L12.ts`), so an error at (3,5) is on README line 12 + 3.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    .filter((path) => existsSync(path)),
];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

let count = 0;
for (const readme of readmes) {
  const prefix = relative(root, readme).replaceAll("/", "-");
  const lines = readFileSync(readme, "utf8").split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const fence = /^(\s*)(`{3,}|~{3,})\s*(ts|tsx|mts|typescript)\b.*$/i.exec(lines[index] ?? "");
    if (!fence) continue;
    const [, indent = "", marker = "", language = ""] = fence;
    // The block ends at a fence of the same character, at least as long, with nothing after it.
    const closing = new RegExp(`^\\s*${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`);
    let end = index + 1;
    while (end < lines.length && !closing.test(lines[end] ?? "")) end += 1;
    const body = lines.slice(index + 1, end).map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()));
    const extension = language.toLowerCase() === "tsx" ? "tsx" : "ts";
    writeFileSync(join(out, `${prefix}-L${index + 1}.${extension}`), `${body.join("\n")}\n`);
    count += 1;
    index = end;
  }
}
if (count === 0) throw new Error("docs/snippets: found no TypeScript blocks; check the fence pattern");
console.log(`docs/snippets: ${count} TypeScript blocks from ${readmes.length} READMEs`);
