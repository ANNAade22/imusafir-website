import fs from "fs/promises";
import os from "os";
import path from "path";
import { generateImpact, publicDocumentHref, selectInsights } from "./generate-impact.mjs";

const distDir = path.resolve("dist");
const draftSlugs = ["case-study-template"];
const publishedSlugs = [
  "somalia-fertilizer",
  "indonesia-2026",
  "indonesia-manufacturing-partnerships",
  "african-natural-resins",
  "connecting-africa-southeast-asia",
  "international-sourcing",
];

async function dirSize(dir) {
  let total = 0;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await dirSize(full);
    else total += (await fs.stat(full)).size;
  }
  return total;
}

async function countMatches(file, pattern) {
  const html = await fs.readFile(file, "utf8");
  return (html.match(pattern) || []).length;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function verifyFixture() {
  if (publicDocumentHref({ visibility: "request", publicFile: "/assets/documents/impact/a.pdf" }) !== "") {
    throw new Error("Request-access documents must not get a public link");
  }
  if (publicDocumentHref({ visibility: "public", publicFile: "/private/impact-docs/a.pdf" }) !== "") {
    throw new Error("Private document paths must not be published");
  }
  assert(
    publicDocumentHref({ visibility: "public", publicFile: "/assets/documents/impact/a.pdf" }) === "/assets/documents/impact/a.pdf",
    "Public documents should keep their /assets/documents path"
  );

  const ranked = selectInsights([
    { slug: "news", status: "published", category: "company-news", showInInsights: true, pinToInsights: false, displayPriority: 0, tags: [], country: "", date: "2026-12-01", title: "News" },
    { slug: "note", status: "published", category: "blogs-insights", showInInsights: true, pinToInsights: true, displayPriority: 0, tags: [], country: "", date: "2026-11-01", title: "Note" },
    { slug: "draft", status: "draft", category: "company-news", showInInsights: true, pinToInsights: true, displayPriority: 0, tags: [], country: "", date: "2026-12-02", title: "Draft" },
  ]);
  assert(ranked.map((item) => item.slug).join() === "note,news", "Pinned insights should lead, and drafts should be excluded");

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "impact-"));
  const content = path.join(tmp, "content");
  const src = path.join(tmp, "src");
  await fs.mkdir(path.join(content, "impact"), { recursive: true });
  await fs.mkdir(path.join(content, "impact-categories"), { recursive: true });
  await fs.mkdir(path.join(src, "partials"), { recursive: true });
  await fs.writeFile(path.join(src, "partials", "site-header.html"), "<header>HEADER</header>");
  await fs.writeFile(path.join(src, "partials", "invitation-panel.html"), "<div>INVITE</div>");
  await fs.writeFile(path.join(src, "index.html"), "<!-- FOOTER START --><footer>FOOTER</footer><!-- FOOTER END -->");
  await fs.writeFile(path.join(content, "impact-categories", "news.yml"), "name: Company News\nslug: company-news\norder: 1\nactive: true\n");
  await fs.writeFile(path.join(content, "impact", "live.md"), "---\ntitle: Live item\nslug: live-item\ncategory: company-news\nstatus: published\nsummary: Hello\nshowInInsights: true\ndate: 2026-12-02\n---\n");
  await fs.writeFile(path.join(content, "impact", "secret.md"), "---\ntitle: Secret\nslug: somalia-fertilizer\ncategory: company-news\nstatus: draft\nsummary: Hidden\n---\n");
  await generateImpact({ contentDir: content, srcDir: src, writeSitemap: false });
  await fs.access(path.join(src, "impact", "index.html"));
  await fs.access(path.join(src, "impact", "live-item", "index.html"));
  await assertMissing(path.join(src, "impact", "somalia-fertilizer"));
  const indexJson = await fs.readFile(path.join(src, "assets", "data", "impact-index.json"), "utf8");
  assert(indexJson.includes("live-item"), "Published fixture missing from the index");
  assert(!indexJson.includes("somalia-fertilizer"), "Draft fixture leaked into the index");
  console.log("Impact fixture: published route created, draft withheld");
}

async function assertMissing(target) {
  try {
    await fs.access(target);
  } catch {
    return;
  }
  throw new Error(`Expected ${target} to be absent`);
}

async function main() {
  await verifyFixture();

  const pages = ["index.html", "contact.html", "impact/index.html"];
  for (const page of pages) {
    const file = path.join(distDir, page);
    const htmlSize = (await fs.stat(file)).size;
    const scripts = await countMatches(file, /<script defer/g);
    const styles = await countMatches(file, /<link rel="stylesheet"/g);
    console.log(`${page}: HTML ${(htmlSize / 1024).toFixed(0)}KB, CSS links ${styles}, defer scripts ${scripts}`);
  }

  const home = await fs.readFile(path.join(distDir, "index.html"), "utf8");
  assert(home.includes('href="/impact/"'), "Home navigation is missing Projects & Impact");
  const impact = await fs.readFile(path.join(distDir, "impact", "index.html"), "utf8");
  assert(impact.includes("Projects &amp; Impact"), "Impact page is missing its heading");
  assert(impact.includes('name="partnership-inquiry"'), "Partnership form is missing");
  assert(impact.includes("InsightsFeed") || impact.includes("insights-feed"), "Insights feed is missing");

  const sitemap = await fs.readFile(path.join(distDir, "sitemap.xml"), "utf8");
  assert(sitemap.includes("https://imusafir.com/impact/"), "Sitemap is missing /impact/");
  for (const slug of draftSlugs) {
    await assertMissing(path.join(distDir, "impact", slug));
    assert(!sitemap.includes(`/impact/${slug}`), `Draft ${slug} is in the sitemap`);
  }
  for (const slug of publishedSlugs) {
    await fs.access(path.join(distDir, "impact", slug, "index.html"));
    assert(sitemap.includes(`/impact/${slug}/`), `Published ${slug} is missing from the sitemap`);
  }

  const imagesSize = await dirSize(path.join(distDir, "assets/images"));
  const cssSize = (await fs.stat(path.join(distDir, "assets/css/style.css"))).size;
  console.log(`Total images: ${(imagesSize / 1024 / 1024).toFixed(1)}MB`);
  console.log(`Minified CSS: ${(cssSize / 1024).toFixed(0)}KB`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
