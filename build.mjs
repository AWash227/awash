// Builds the static site into dist/:
//   index.html       stamped with the build identifier
//   work.html        templates/work.html filled with one card per entry in projects.json
//   assets/          copied as-is, plus assets/site.css compiled from styles.css by Tailwind
import { access, cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { compile } from "tailwindcss";

const root = new URL("./", import.meta.url);
const source = path => new URL(path, root);
const read = path => readFile(source(path), "utf8");

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Work page
const projects = JSON.parse(await read("projects.json"));
const templates = {
  project: await read("templates/project.html"),
  experience: await read("templates/experience.html"),
};
if (!projects.length) throw new Error("Add at least one project to projects.json.");
const ids = new Set();
const cards = [];
const stories = [];
for (const project of projects) {
  if (!/^[a-z][a-z0-9-]*$/.test(project.id ?? "") || ids.has(project.id)) {
    throw new Error("Each project needs a unique lowercase id.");
  }
  ids.add(project.id);
  const experience = project.type === "experience";
  if (!experience) {
    for (const device of ["desktop", "tablet", "mobile"]) {
      for (const theme of ["light", "dark"]) {
        await access(source(`${project.imagePrefix}-${device}-${theme}.webp`));
      }
    }
  }
  const template = experience ? templates.experience : templates.project;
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
const builtAt = new Date().toISOString();
const run = process.env.GITHUB_RUN_NUMBER;
const attempt = process.env.GITHUB_RUN_ATTEMPT || "1";
const label = run ? `Deploy #${run}${attempt === "1" ? "" : "." + attempt}` : builtAt.slice(11, 16) + " UTC";
const stamp = `<time class="build-stamp" datetime="${builtAt}" title="Built ${builtAt}" aria-label="${escapeHtml(label)}, built ${builtAt}">${escapeHtml(label)}</time>`;
const measurementId = process.env.GA_MEASUREMENT_ID?.trim();
if (measurementId && !/^G-[A-Z0-9]+$/.test(measurementId)) {
  throw new Error("GA_MEASUREMENT_ID must be a GA4 web stream ID starting with G-.");
}
const analytics = measurementId ? `  <script async src="https://www.googletagmanager.com/gtag/js?id=${measurementId}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag("js", new Date());
    gtag("config", "${measurementId}");
  </script>
` : "";

async function readPage(path) {
  return (await read(path))
    .replace("  <!-- Google Analytics -->\n", () => analytics)
    .replace("<!-- Build stamp -->", () => stamp);
}

const index = await readPage("index.html");
const work = (await readPage("templates/work.html"))
  .replace("      <!-- Project cards -->", () => cards.join("\n"))
  .replace("      <!-- Project stories -->", () => stories.join("\n"));

// Styles: Tailwind emits only the utilities the two pages use.
const tailwind = await readFile(new URL(import.meta.resolve("tailwindcss/index.css")), "utf8");
const compiler = await compile(tailwind + "\n" + await read("styles.css"));
const classes = Array.from((index + work).matchAll(/\bclass="([^"]+)"/g), match => match[1].split(/\s+/)).flat();
const css = compiler.build(classes);

// Assemble in a private folder, then swap it in, so two builds at once
// (say, a manual build while the dev server is rebuilding) never leave dist/ half-written.
const dist = source("dist/");
const stage = source(`.dist-${process.pid}/`);
try {
  await mkdir(stage);
  await writeFile(new URL("index.html", stage), index);
  await writeFile(new URL("work.html", stage), work);
  await cp(source("assets"), new URL("assets", stage), {
    recursive: true,
    filter: path => !path.split(/[\\/]/).pop().startsWith("."),
  });
  await writeFile(new URL("assets/site.css", stage), css);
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
} finally {
  await rm(stage, { recursive: true, force: true });
}
