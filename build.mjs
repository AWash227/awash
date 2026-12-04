import { access, cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { compile } from "tailwindcss";

const projects = JSON.parse(await readFile("projects.json", "utf8"));
const projectTemplate = await readFile("templates/project.html", "utf8");
const experienceTemplate = await readFile("templates/experience.html", "utf8");
const ids = new Set();
const cards = [];
const stories = [];
function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
if (!projects.length) throw new Error("Add at least one project to projects.json.");
for (const project of projects) {
  if (!/^[a-z][a-z0-9-]*$/.test(project.id ?? "") || ids.has(project.id)) {
    throw new Error("Each project needs a unique lowercase id.");
  }
  ids.add(project.id);
  const experience = project.type === "experience";
  const template = experience ? experienceTemplate : projectTemplate;
  if (!experience) {
    for (const device of ["desktop", "tablet", "mobile"]) {
      for (const theme of ["light", "dark"]) {
        await access(`${project.imagePrefix}-${device}-${theme}.webp`);
      }
    }
  }
  cards.push(template.trimEnd().replace(/\{\{(\w+)\}\}/g, (_, field) => {
    const value = project[field];
    if (typeof value !== "string" || !value.trim()) throw new Error(`Missing ${field} for ${project.id}`);
    return escapeHtml(value);
  }));
  stories.push(`      <div data-story="${project.id}"${stories.length ? " hidden" : ""}>
        <h2>${escapeHtml(project.storyTitle ?? project.title)}</h2>
        <p>${escapeHtml(project.story ?? project.description)}</p>
      </div>`);
}
const shell = await readFile("templates/work.html", "utf8");
const work = shell.replace("      <!-- Project cards -->", () => cards.join("\n"))
  .replace("      <!-- Project stories -->", () => stories.join("\n"));
const html = await readFile("index.html", "utf8") + "\n" + work;
const styles = await readFile("styles.css", "utf8");
const tailwind = await readFile(new URL(import.meta.resolve("tailwindcss/index.css")), "utf8");
const compiler = await compile(tailwind + "\n" + styles);
const classes = Array.from(html.matchAll(/\bclass="([^"]+)"/g), match => match[1].split(/\s+/)).flat();
await writeFile("assets/site.css", compiler.build(classes));
await writeFile("work.html", work);

// Deployable output: exactly what a static host serves, nothing from the sources.
// Assemble it in a private folder, then swap it in, so a build started by the
// dev server's watcher at the same moment can't leave dist/ half-written.
const dist = new URL("dist/", import.meta.url);
const stage = new URL(`.dist-${process.pid}/`, import.meta.url);
await mkdir(stage);
for (const page of ["index.html", "work.html"]) await cp(page, new URL(page, stage));
await cp("assets", new URL("assets", stage), {
  recursive: true,
  filter: source => !source.split(/[\\/]/).pop().startsWith("."),
});
for (let attempt = 0; ; attempt++) {
  await rm(dist, { recursive: true, force: true, maxRetries: 3 });
  try {
    await rename(stage, dist);
    break;
  } catch (error) {
    // Another build swapped its copy in between our remove and rename; replace it.
    if (attempt >= 3 || !["EEXIST", "ENOTEMPTY"].includes(error.code)) throw error;
  }
}
