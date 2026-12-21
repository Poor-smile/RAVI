import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "landing");
const output = join(root, "release", "landing");
const read = (file) => readFile(join(source, file), "utf8");
const markedRoot = join(root, "node_modules/marked");
const [html, css, js, markdownIcon, lexer, license, reader] = await Promise.all([
  read("index.html"), read("style.css"), read("app.js"), readFile(join(source, "assets/raavi-markdown-transparent-128.png")),
  readFile(join(markedRoot, "lib/marked.umd.js"), "utf8"),
  readFile(join(markedRoot, "LICENSE.md"), "utf8"), read("reader.js"),
]);
const scripts = [js, "/*!\n" + license + "\n*/\n" + lexer.replace(/^\/\/# sourceMappingURL=.*$/gm, ""), reader];

// The page embeds code and the Markdown icon. Publish showcase assets before the HTML.
const page = html
  .replace('<link rel="stylesheet" href="./style.css">', () => "<style>\n" + css + "\n</style>")
  .replaceAll("./assets/raavi-markdown-transparent-128.png", "data:image/png;base64," + markdownIcon.toString("base64"))
  .replace(/<script defer src="[^"]+"><\/script>/g, "")
  .replace("</body>", () => scripts.map(code => "<script>\n" + code.replaceAll("</script", "<\\/script") + "\n</script>").join("\n") + "\n</body>");
if (!page.includes("<style>") || !page.includes("<script>") || !page.includes("data:image/png;base64,")) {
  throw new Error("Landing source changed. Check embedding before publishing.");
}

await mkdir(output, { recursive: true });
const assets = [
  "assets/fonts", "assets/raavi-logo-transparent-128.png",
  "assets/showcase",
  "privacy", "terms", ".htaccess"
];
await Promise.all(assets.map((file) => cp(join(source,file), join(output,file), {recursive:true})));
await cp(join(source, "CHANGELOG.md"), join(output, "CHANGELOG.md"));
await writeFile(join(output, "index.html"), page);
console.log("Built", join(output, "index.html"));
