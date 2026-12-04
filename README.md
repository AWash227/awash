# awash

Personal site for Andrew Washburn: a home page with contact options, and a work page that
presents case studies as slides with live device previews.

It's a static site. No framework and no server: plain HTML, CSS and a few small scripts,
plus a build step that fills in the work page and compiles the CSS with Tailwind.

## Develop

Requires [Bun](https://bun.sh).

```sh
bun install
bun run dev        # http://localhost:5173 (set PORT to change); rebuilds on save
```

## Build and deploy

```sh
bun run build      # writes the finished site to dist/
```

`dist/` is a plain static site: it can go on any static host (Cloudflare Pages, Netlify,
GitHub Pages, S3, nginx). On hosts that build for you, use `bun run build` as the build
command and `dist` as the output directory.

### Automatic deploys over SFTP

`.github/workflows/deploy.yml` builds the site on every push to `main` (or when run by hand
from the Actions tab) and uploads `dist/` to your server with `deploy.sh`. Set these in
GitHub → Settings → Secrets and variables → Actions:

| Name | Kind | Value |
| --- | --- | --- |
| `DEPLOY_HOST` | variable | Server name or IP |
| `DEPLOY_PORT` | variable | SSH port; optional, defaults to 22 |
| `DEPLOY_USER` | variable | SFTP user |
| `DEPLOY_PATH` | variable | Folder to publish into, e.g. `/var/www/awash` |
| `DEPLOY_PASSWORD` | secret | That user's password |
| `DEPLOY_KNOWN_HOSTS` | secret | Output of `ssh-keyscan -p <port> <host>` |

Password login uses `sshpass`, which the workflow installs; the password is passed through an
environment variable and never appears in a command line or the logs. If the server accepts
SSH keys, set `DEPLOY_SSH_KEY` (the whole private key file) instead of `DEPLOY_PASSWORD`.

Until `DEPLOY_HOST` is set, the workflow still builds (so pushes are checked) but skips the
upload. The same script works from your machine (with `sshpass` installed for password
login): set the variables, then `bun run build && bun run deploy`.

How uploads behave:

- Assets go up before pages, so a visitor mid-deploy never gets a page with missing files.
- The server keeps a list of what was uploaded (`.deploy-manifest`). Files that were in the
  last deploy but not this one are removed; nothing else in the folder is ever touched.
- The connection only proceeds if the server's key matches `DEPLOY_KNOWN_HOSTS`.

## Layout

```
index.html          home page (copied to dist/ as-is)
templates/
  work.html         work page shell
  project.html      card for a project with screenshots
  experience.html   card for a role (stack grid instead of screenshots)
projects.json       the cards on the work page, in order
styles.css          all styles; compiled with Tailwind into dist/assets/site.css
assets/             fonts, images and scripts, copied to dist/assets/
build.mjs           the build
dev.mjs             local preview server
deploy.sh           SFTP upload of dist/ (used by .github/workflows/deploy.yml)
```

## Adding a project

Add an entry to `projects.json`. Every field is required unless noted.

| Field | Used for |
| --- | --- |
| `id` | Unique, lowercase, letters/digits/hyphens |
| `title` | Card heading |
| `client`, `clientUrl` | "Built for …" link |
| `description` | One or two sentences on the card |
| `storyTitle`, `story` | Optional. Longer write-up below the slides (see below) |
| `imagePrefix` | Screenshot path without the suffix, e.g. `assets/glean/gleanings` |
| `imageAlt` | Alt text for the screenshots |

The build checks for six screenshots per project, named
`<imagePrefix>-<desktop|tablet|mobile>-<light|dark>.webp`. Glean's are 1440×900, 768×1024
and 390×844. To convert PNGs without losing quality:

```sh
magick shot.png -define webp:lossless=true shot.webp
```

For a role rather than a project, set `"type": "experience"` and give `role` instead of
`imagePrefix`/`imageAlt`; the card shows the stack grid from `templates/experience.html`.

## Contact form

The home page has one inquiry form, shown under the project, full-time and existing-client
panels. To connect it, set the form's `action` in `index.html` to your API's URL. Until
then, submitting says the form isn't connected yet.

The form sends a JSON `POST` with `topic` (`project`, `full-time` or `client`), `name`,
`email`, `message` and `page`. Any 2xx response counts as success. The API must allow this
site's origin (CORS). Details are at the top of `assets/inquiry.js`.

## Case-study stories

Each project's `story` renders below the slides, behind a "Read more" button. Stories are
currently switched off: change `data-stories="off"` to `"on"` on the `<body>` in
`templates/work.html` to bring them back.

## Fonts

Fira Code is included under the SIL Open Font License; see `assets/fira-code-LICENSE.txt`.
