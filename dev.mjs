import { networkInterfaces } from "node:os";
import { basename, extname, resolve, sep } from "node:path";
import { watch } from "node:fs";

const root = import.meta.dirname;
const assets = resolve(root, "assets") + sep;
const inputs = new Set(["build.mjs", "projects.json", "styles.css", "index.html"]);
function build() {
  return Bun.spawnSync(["bun", "run", "build"], { cwd: root, stdout: "inherit", stderr: "inherit" }).success;
}

if (!build()) process.exit(1);
const server = Bun.serve({
  hostname: "0.0.0.0",
  port: Number(process.env.PORT || 5173),
  async fetch(request) {
    let path;
    try {
      path = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    const filePath = resolve(root, "." + (path === "/" ? "/index.html" : path));
    const publicAsset = filePath.startsWith(assets) && !filePath.slice(assets.length).split(sep).some(part => part.startsWith("."));
    const page = [resolve(root, "index.html"), resolve(root, "work.html")].includes(filePath);
    if (!page && !publicAsset) return new Response("Not found", { status: 404 });
    const file = Bun.file(filePath);
    if (!await file.exists()) return new Response("Not found", { status: 404 });
    return new Response(file, { headers: { "Cache-Control": "no-store" } });
  },
});
for (const address of Object.values(networkInterfaces()).flat()) {
  if (address.family === "IPv4" && !address.internal) console.log('LAN preview at http://' + address.address + ':' + server.port + '/work.html');
}
for (const dir of [root, resolve(root, "templates")]) {
  watch(dir, (_, name) => {
    if (name && (dir === root ? inputs.has(basename(name)) : extname(name) === ".html")) build();
  });
}
