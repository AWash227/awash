// Local preview: builds, serves dist/, and rebuilds whenever a source file changes.
import { watch } from "node:fs";
import { networkInterfaces } from "node:os";
import { resolve, sep } from "node:path";

const root = import.meta.dirname;
const dist = resolve(root, "dist");
const sources = ["index.html", "styles.css", "projects.json", "build.mjs"];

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
    const filePath = resolve(dist, "." + (path.endsWith("/") ? path + "index.html" : path));
    const hidden = filePath.slice(dist.length).split(sep).some(part => part.startsWith("."));
    if (!filePath.startsWith(dist + sep) || hidden) return new Response("Not found", { status: 404 });
    const file = Bun.file(filePath);
    if (!await file.exists()) return new Response("Not found", { status: 404 });
    return new Response(file, { headers: { "Cache-Control": "no-store" } });
  },
});

console.log(`Preview at http://localhost:${server.port}/`);
for (const address of Object.values(networkInterfaces()).flat()) {
  if (address.family === "IPv4" && !address.internal) console.log(`LAN preview at http://${address.address}:${server.port}/`);
}

// Editors often fire several events per save; collapse them into one rebuild.
let pending;
function rebuildSoon() {
  clearTimeout(pending);
  pending = setTimeout(build, 50);
}
watch(root, (_, name) => { if (sources.includes(name)) rebuildSoon(); });
watch(resolve(root, "templates"), rebuildSoon);
watch(resolve(root, "assets"), { recursive: true }, rebuildSoon);
