import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(__dirname, "../src");
const header = (await fs.readFile(path.join(srcDir, "partials/site-header.html"), "utf8")).trim();

const MARKER_PATTERN =
  /<!-- HEADER START -->[\s\S]*?<!-- HEADER END -->/;
const LEGACY_PATTERN =
  /<header class="site-header[\s\S]*?<\/header>/;

const SCRIPT_TAG =
  '<script defer src="/assets/js/floating-capsule-nav.js?v=20261208nav1"></script>';

async function walkHtml(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === "partials" || entry.name === "admin" || entry.name === "assets") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkHtml(full)));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      files.push(full);
    }
  }
  return files;
}

function ensureNavScript(html) {
  if (html.includes("floating-capsule-nav.js")) return html;
  if (/<!-- JAVASCRIPT\s+FILES/.test(html)) {
    return html.replace(
      /<!-- JAVASCRIPT\s+FILES[^\n]*-->/,
      (m) => `${m}\n${SCRIPT_TAG}`
    );
  }
  if (html.includes("</body>")) {
    return html.replace("</body>", `${SCRIPT_TAG}\n</body>`);
  }
  return html;
}

function replaceHeader(html) {
  if (MARKER_PATTERN.test(html)) {
    return html.replace(MARKER_PATTERN, header);
  }
  if (LEGACY_PATTERN.test(html)) {
    return html.replace(LEGACY_PATTERN, header);
  }
  return html;
}

const files = await walkHtml(srcDir);
let updated = 0;

for (const file of files) {
  let html = await fs.readFile(file, "utf8");
  if (!MARKER_PATTERN.test(html) && !LEGACY_PATTERN.test(html)) continue;
  const next = ensureNavScript(replaceHeader(html));
  if (next !== html) {
    await fs.writeFile(file, next);
    updated += 1;
    console.log(`Updated ${path.relative(srcDir, file)}`);
  }
}

console.log(`Synced header on ${updated} page(s).`);
