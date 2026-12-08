import fs from "fs/promises";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import matter from "gray-matter";
import yaml from "js-yaml";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://imusafir.com";
const PAGE_SIZE = 6;

const PARTNERSHIP_TYPES = [
  "Investor",
  "Financial Institution",
  "Development Organization",
  "Project Sponsor",
  "Buyer",
  "Supplier",
  "Distributor",
  "Government Institution",
  "Business Collaboration",
  "Other",
];

marked.setOptions({ gfm: true, breaks: false });

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function flag(value, fallback = false) {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return fallback;
}

function asList(value) {
  if (!value) return [];
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => String(item ?? "").trim()).filter(Boolean);
}

function dateString(value) {
  if (!value) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const match = String(value).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function formatDate(iso) {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !part)) return "";
  const utc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utc);
}

export function safeHref(url) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (value.startsWith("#") && !value.includes("\\") && !/[\s"'<>]/.test(value)) return value;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("..")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "mailto:") return value;
  } catch {
    return "";
  }
  return "";
}

export function safeImage(src) {
  const value = String(src || "").trim();
  if (!value || value.includes("..")) return "";
  if (value.startsWith("/assets/")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:") return value;
  } catch {
    return "";
  }
  return "";
}

export function publicDocumentHref(doc) {
  if (!doc || doc.visibility === "request") return "";
  const file = String(doc.publicFile || doc.file || "").trim();
  if (!file || file.includes("..") || file.toLowerCase().includes("private")) return "";
  if (!file.startsWith("/assets/documents/")) return "";
  return file;
}

function documentLabel(doc) {
  return String(doc?.title || "Document").trim() || "Document";
}

function videoEmbed(url) {
  const value = String(url || "").trim();
  if (!value) return null;
  if (value.startsWith("/assets/") && !value.includes("..") && /\.(mp4|webm)$/i.test(value.split("?")[0])) {
    return { kind: "file", src: value.split("?")[0] };
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    return id ? { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` } : null;
  }
  if (host === "youtube.com") {
    const id = parsed.searchParams.get("v") || parsed.pathname.split("/").filter(Boolean).pop();
    return id ? { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` } : null;
  }
  if (host === "vimeo.com") {
    const id = parsed.pathname.split("/").filter(Boolean).pop();
    return id && /^\d+$/.test(id) ? { kind: "iframe", src: `https://player.vimeo.com/video/${id}` } : null;
  }
  if (host === "player.vimeo.com" || host === "www.youtube-nocookie.com") {
    return { kind: "iframe", src: value };
  }
  return null;
}

function renderMarkdown(source) {
  const text = String(source || "").trim();
  if (!text) return "";
  const raw = marked.parse(text, { async: false });
  return sanitizeHtml(raw, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "h1", "h2", "figure", "figcaption"]),
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt"],
    },
    transformTags: {
      a: (_tagName, attribs) => {
        const href = safeHref(attribs.href || "");
        if (!href) return { tagName: "span", attribs: {} };
        const external = href.startsWith("https:") || href.startsWith("mailto:");
        return {
          tagName: "a",
          attribs: external ? { href, target: "_blank", rel: "noopener noreferrer" } : { href },
        };
      },
      img: (_tagName, attribs) => {
        const src = safeImage(attribs.src || "");
        if (!src) return { tagName: "span", attribs: {} };
        return { tagName: "img", attribs: { src, alt: attribs.alt || "" } };
      },
    },
  });
}

function jsonScript(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function normalizeEntry(data, filename) {
  const fileSlug = filename.replace(/\.md$/i, "");
  const slug = String(data.slug || fileSlug).trim().toLowerCase();
  return {
    title: String(data.title || "").trim(),
    subtitle: String(data.subtitle || "").trim(),
    slug,
    category: String(data.category || "").trim(),
    summary: String(data.summary || "").trim(),
    status: ["draft", "published", "archived"].includes(data.status) ? data.status : "draft",
    projectStatus: String(data.projectStatus || "").trim(),
    featured: flag(data.featured),
    featuredOrder: Number(data.featuredOrder) || 0,
    order: Number(data.order) || 0,
    showDate: flag(data.showDate),
    showInInsights: flag(data.showInInsights),
    pinToInsights: flag(data.pinToInsights),
    displayPriority: Number(data.displayPriority) || 0,
    anonymous: flag(data.anonymous),
    clientName: String(data.clientName || "").trim(),
    tags: asList(data.tags),
    date: dateString(data.date),
    author: String(data.author || "").trim(),
    location: String(data.location || "").trim(),
    country: String(data.country || "").trim(),
    cover: safeImage(data.cover),
    coverAlt: String(data.coverAlt || "").trim(),
    gallery: Array.isArray(data.gallery) ? data.gallery : [],
    video: String(data.video || "").trim(),
    documents: Array.isArray(data.documents) ? data.documents : [],
    ctaLabel: String(data.ctaLabel || "").trim(),
    ctaUrl: String(data.ctaUrl || "").trim(),
    showInquiry: flag(data.showInquiry),
    seoTitle: String(data.seoTitle || "").trim(),
    seoDescription: String(data.seoDescription || "").trim(),
    socialImage: safeImage(data.socialImage),
    related: asList(data.related),
    blocks: Array.isArray(data.blocks) ? data.blocks : [],
  };
}

export function selectInsights(entries, options = {}) {
  const excludeSlug = options.excludeSlug || "";
  const current = excludeSlug ? entries.find((entry) => entry.slug === excludeSlug) : null;
  const pool = entries.filter((entry) => entry.status === "published" && entry.slug !== excludeSlug);

  function related(item) {
    if (!current) return false;
    if (current.category && item.category === current.category) return true;
    if (current.country && item.country && item.country === current.country) return true;
    const tags = new Set(current.tags);
    return item.tags.some((tag) => tags.has(tag));
  }

  function eligible(item) {
    const insight = item.showInInsights || item.pinToInsights || item.category === "blogs-insights" || item.category === "company-news";
    if (!current) return insight;
    return insight || related(item);
  }

  function rank(item) {
    let score = item.displayPriority;
    if (item.pinToInsights) score += 1000;
    if (!current && (item.category === "blogs-insights" || item.category === "company-news")) score += 100;
    if (current && current.category && item.category === current.category) score += 80;
    if (current && current.country && item.country && item.country === current.country) score += 40;
    if (current) {
      const tags = new Set(current.tags);
      score += item.tags.filter((tag) => tags.has(tag)).length * 20;
    }
    return score;
  }

  return pool
    .filter(eligible)
    .sort((a, b) => rank(b) - rank(a) || b.date.localeCompare(a.date))
    .slice(0, 6);
}

function categoryName(categories, slug) {
  return categories.find((category) => category.slug === slug)?.name || slug;
}

function displayTitle(entry) {
  return entry.title || "Untitled";
}

function metaBits(entry, categories) {
  const bits = [];
  if (entry.showDate && entry.date) bits.push({ text: formatDate(entry.date) });
  if (entry.location || entry.country) bits.push({ text: entry.location || entry.country });
  if (entry.projectStatus) bits.push({ text: entry.projectStatus, status: true });
  if (entry.anonymous) bits.push({ text: "Confidential client" });
  return { category: categoryName(categories, entry.category), bits };
}

function renderMetaLine(bits) {
  return bits.map((bit) => (
    bit.status
      ? `<span class="impact-status" data-status="${esc(bit.text)}">${esc(bit.text)}</span>`
      : `<span>${esc(bit.text)}</span>`
  )).join("");
}

function renderMedia(src, alt, className) {
  if (!src) {
    return `<div class="${className}" role="img" aria-label="${esc(alt || "iMusafir")}"></div>`;
  }
  return `<div class="${className}"><img src="${esc(src)}" alt="${esc(alt || "")}" loading="lazy"></div>`;
}

function renderCard(entry, categories) {
  const meta = metaBits(entry, categories);
  const search = [entry.title, entry.summary, entry.country, entry.location, meta.category, entry.projectStatus]
    .join(" ")
    .toLowerCase();
  const metaHtml = renderMetaLine(meta.bits);
  return `<article class="impact-card" data-impact-card data-category="${esc(entry.category)}" data-featured="${entry.featured ? "true" : "false"}" data-search="${esc(search)}">
    <a class="impact-card__media-link" href="/impact/${esc(entry.slug)}/" tabindex="-1" aria-hidden="true">${renderMedia(entry.cover, entry.coverAlt || entry.title, "impact-card__media")}</a>
    <p class="impact-category">${esc(meta.category)}</p>
    <h3><a href="/impact/${esc(entry.slug)}/">${esc(displayTitle(entry))}</a></h3>
    ${metaHtml ? `<p class="impact-meta">${metaHtml}</p>` : ""}
    <a class="impact-card__more" href="/impact/${esc(entry.slug)}/">Read More</a>
  </article>`;
}

function renderFeature(entry, categories) {
  const meta = metaBits(entry, categories);
  const label = entry.ctaLabel || "Explore Project";
  const metaHtml = renderMetaLine(meta.bits);
  return `<article class="impact-feature">
    ${renderMedia(entry.cover, entry.coverAlt || entry.title, "impact-feature__media")}
    <div class="impact-feature__body">
      <p class="impact-category">${esc(meta.category)}</p>
      <h2><a href="/impact/${esc(entry.slug)}/">${esc(displayTitle(entry))}</a></h2>
      ${entry.summary ? `<p>${esc(entry.summary)}</p>` : ""}
      ${metaHtml ? `<p class="impact-meta">${metaHtml}</p>` : ""}
      <a class="impact-feature__cta" href="/impact/${esc(entry.slug)}/">${esc(label)}</a>
    </div>
  </article>`;
}

function renderInsightsFeed(items, categories) {
  const cards = items.slice(0, 2).map((entry) => {
    const meta = metaBits(entry, categories);
    return `<li class="insights-feed__item">
      <a class="insights-feed__link" href="/impact/${esc(entry.slug)}/">
        ${renderMedia(entry.cover, "", "insights-feed__thumb")}
        <span>
          ${entry.pinToInsights ? `<span class="insights-feed__pin">Pinned</span>` : ""}
          <span class="impact-category">${esc(meta.category)}</span>
          <h3>${esc(displayTitle(entry))}</h3>
          ${entry.showDate && entry.date ? `<p>${esc(formatDate(entry.date))}</p>` : ""}
        </span>
      </a>
    </li>`;
  }).join("");

  const empty = items.length
    ? ""
    : `<p class="insights-feed__note">Market notes and company news will appear here as they are published.</p>`;

  return `<aside class="insights-feed" data-component="InsightsFeed" aria-labelledby="insights-feed-title">
    <div class="insights-feed__head">
      <h2 id="insights-feed-title">Latest Insights</h2>
      <a class="insights-feed__all" href="/impact/?feed=insights">View All Insights</a>
    </div>
    ${items.length ? `<ul class="insights-feed__list">${cards}</ul>` : empty}
  </aside>`;
}

function renderNewsletter(settings) {
  const newsletter = settings?.newsletter || {};
  const action = safeHref(newsletter.action);
  if (!flag(newsletter.enabled) || !action || !action.startsWith("https:")) return "";
  return `<section class="impact-newsletter">
    <h2>${esc(newsletter.heading || "Newsletter")}</h2>
    ${newsletter.text ? `<p>${esc(newsletter.text)}</p>` : ""}
    <form method="post" action="${esc(action)}">
      <label class="sr-only" for="impact-newsletter-email">Email</label>
      <input id="impact-newsletter-email" type="email" name="email" required autocomplete="email" placeholder="Email address">
      <button class="site-button butn-bg-shape" type="submit">Subscribe</button>
    </form>
  </section>`;
}

function renderDocuments(documents) {
  const items = documents
    .map((doc) => {
      const title = documentLabel(doc);
      const summary = String(doc.summary || "").trim();
      const href = publicDocumentHref(doc);
      const action = href
        ? `<a class="impact-text-link" href="${esc(href)}" download>Download</a>`
        : `<button class="impact-button-ghost" type="button" data-document-request="${esc(title)}">Request access</button>`;
      return `<li>
        <div>
          <strong>${esc(title)}</strong>
          ${summary ? `<p>${esc(summary)}</p>` : ""}
        </div>
        ${action}
      </li>`;
    })
    .join("");
  if (!items) return "";
  return `<h2 class="impact-block-title">Documents</h2><ul class="impact-docs">${items}</ul>`;
}

function renderBlocks(entry) {
  let inquiryUsed = false;
  const html = [];

  for (const block of entry.blocks) {
    const type = block?.type;
    if (type === "heading" && block.text) {
      const level = String(block.level) === "3" ? "h3" : "h2";
      html.push(`<${level} class="impact-block-title">${esc(block.text)}</${level}>`);
    } else if (type === "richtext") {
      const body = renderMarkdown(block.body);
      if (body) html.push(`<div class="impact-prose">${body}</div>`);
    } else if (type === "image") {
      const src = safeImage(block.src || block.image);
      if (!src) continue;
      html.push(`<figure class="impact-figure"><img src="${esc(src)}" alt="${esc(block.alt || "")}" loading="lazy">${block.caption ? `<figcaption>${esc(block.caption)}</figcaption>` : ""}</figure>`);
    } else if (type === "gallery" && Array.isArray(block.images)) {
      const figures = block.images
        .map((image) => {
          const src = safeImage(image.src || image.image);
          if (!src) return "";
          return `<figure class="impact-figure"><img src="${esc(src)}" alt="${esc(image.alt || "")}" loading="lazy">${image.caption ? `<figcaption>${esc(image.caption)}</figcaption>` : ""}</figure>`;
        })
        .join("");
      if (figures) html.push(`<div class="impact-gallery">${figures}</div>`);
    } else if (type === "video") {
      const video = videoEmbed(block.url || block.video);
      if (!video) continue;
      html.push(video.kind === "file"
        ? `<div class="impact-video"><video controls src="${esc(video.src)}"></video></div>`
        : `<div class="impact-video"><iframe src="${esc(video.src)}" title="${esc(block.title || "Video")}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`);
    } else if (type === "columns") {
      const left = renderMarkdown(block.left);
      const right = renderMarkdown(block.right);
      if (left || right) html.push(`<div class="impact-columns"><div class="impact-prose">${left}</div><div class="impact-prose">${right}</div></div>`);
    } else if (type === "stats" && Array.isArray(block.items)) {
      const items = block.items
        .filter((item) => item && (item.value || item.label))
        .map((item) => `<li><strong>${esc(item.value || "")}</strong><span>${esc(item.label || "")}</span></li>`)
        .join("");
      if (items) html.push(`<ul class="impact-stats">${items}</ul>`);
    } else if (type === "table") {
      const headers = asList(block.headers);
      const rows = Array.isArray(block.rows) ? block.rows : [];
      if (!headers.length && !rows.length) continue;
      const head = headers.length ? `<thead><tr>${headers.map((cell) => `<th>${esc(cell)}</th>`).join("")}</tr></thead>` : "";
      const body = rows
        .map((row) => {
          const cells = Array.isArray(row) ? row : asList(row?.cells);
          if (!cells.length) return "";
          return `<tr>${cells.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`;
        })
        .join("");
      html.push(`<div class="impact-table-wrap"><table>${block.caption ? `<caption>${esc(block.caption)}</caption>` : ""}${head}<tbody>${body}</tbody></table></div>`);
    } else if (type === "quote" && block.quote) {
      const who = [block.name, block.role].filter(Boolean).join(", ");
      html.push(`<blockquote class="impact-quote"><p>${esc(block.quote)}</p>${who ? `<footer>${esc(who)}</footer>` : ""}</blockquote>`);
    } else if (type === "timeline" && Array.isArray(block.items)) {
      const items = block.items
        .filter((item) => item && (item.title || item.text))
        .map((item) => `<li><h3>${esc(item.title || "")}</h3>${item.when ? `<p class="impact-category">${esc(item.when)}</p>` : ""}${item.text ? `<p>${esc(item.text)}</p>` : ""}</li>`)
        .join("");
      if (items) html.push(`<ol class="impact-timeline">${items}</ol>`);
    } else if (type === "document") {
      html.push(renderDocuments([block]));
    } else if (type === "cta" && block.label) {
      const href = safeHref(block.url) || (entry.showInquiry ? "#partner" : "");
      if (href) html.push(`<p><a class="site-button butn-bg-shape" href="${esc(href)}">${esc(block.label)}</a></p>`);
    } else if (type === "inquiry" && !inquiryUsed) {
      inquiryUsed = true;
      html.push(renderInquiry(entry, { heading: block.heading || "Partnership inquiry", text: block.text || "" }));
    } else if (type === "divider") {
      html.push(`<hr class="impact-rule">`);
    }
  }

  if (entry.showInquiry && !inquiryUsed) html.push(renderInquiry(entry));
  return html.join("\n");
}

function renderBanner(title, crumbs) {
  const trail = crumbs.map((crumb, index) => {
    const last = index === crumbs.length - 1;
    if (last) return `<li class="relative inline-block text-base font-semibold text-citrusyellow">${crumb.label}</li>`;
    return `<li class="text-base pr-7.5 relative inline-block font-semibold text-heading after:content-['-'] after:absolute after:right-2 after:-top-1.5 after:text-heading after:text-26 after:font-normal"><a href="${esc(crumb.href)}">${crumb.label}</a></li>`;
  }).join("");
  return `<div class="relative bg-cover bg-center w-full bg-body-bg bg-[url(../images/background/inr-banner-opt.jpg)] overflow-hidden">
    <div class="absolute inset-0 bg-body-bg opacity-80"></div>
    <div class="flex w-full lg:h-160 md:h-135 h-100 pb-10 items-baseline mx-auto">
      <div class="relative md:mt-60 mt-45 flex items-center justify-center w-full flex-col z-5 px-4">
        <h1 class="lg:text-60 md:text-52 text-28 relative text-center">${esc(title)}</h1>
        <ul class="impact-banner__crumbs inline-block text-center">${trail}</ul>
      </div>
    </div>
    <div class="h-50 w-full absolute top-50 left-0 z-1">
      <div class="inline-block whitespace-nowrap animate-moveCloud">
        <img src="/assets/images/inr-banner-cloud.png" alt="" class="h-47.5" aria-hidden="true">
      </div>
    </div>
    <div class="absolute w-1/2 right-0 top-0 bottom-0 z-1">
      <div class="mt-60 animate-slide-right"><img src="/assets/images/airplane.png" alt="" class="animate-slide-top-fast" width="378" height="146" aria-hidden="true"></div>
    </div>
    <div class="absolute right-11.25 bottom-16.25 animate-slide-top2"><img src="/assets/images/hotballon-Left.png" alt="" class="md:w-21 w-10" width="84" height="121" aria-hidden="true"></div>
    <div class="absolute md:-right-15 -right-10 top-41.25 animate-slide-top"><img src="/assets/images/hotballon-right.png" alt="" class="md:w-37.5 w-20" width="230" height="333" aria-hidden="true"></div>
  </div>`;
}

function renderInquiry(entry, copy = {}) {
  const title = entry ? displayTitle(entry) : "";
  const slug = entry?.slug || "";
  const heading = Object.prototype.hasOwnProperty.call(copy, "heading")
    ? copy.heading
    : (entry ? "Partnership inquiry" : "Let's Build Something Together");
  const text = Object.prototype.hasOwnProperty.call(copy, "text")
    ? copy.text
    : "Whether you are an investor, business owner, manufacturer, financial institution or development partner, iMusafir welcomes opportunities for meaningful collaboration.";
  const eyebrow = copy.eyebrow || "Partnership";
  const anchor = copy.anchor !== false;
  const options = PARTNERSHIP_TYPES.map((type) => `<option value="${esc(type)}">${esc(type)}</option>`).join("");
  const projectField = entry
    ? `<input id="partner-project" class="contact-orbit__field contact-field" name="project" type="text" value="${esc(title)}" data-retain="${esc(title)}" readonly>`
    : `<input id="partner-project" class="contact-orbit__field contact-field" name="project" type="text" autocomplete="organization" placeholder="Project or opportunity">`;
  return `<section class="impact-inquiry"${anchor ? ' id="partner"' : ""}>
    <div class="contact-orbit__card contact-orbit__card--form">
      <div class="contact-orbit__header">
        <span class="contact-orbit__eyebrow">${esc(eyebrow)}</span>
        ${heading ? `<h2 class="contact-orbit__title">${esc(heading)}</h2>` : ""}
        ${text ? `<p class="contact-orbit__sub">${esc(text)}</p>` : ""}
      </div>
      <form class="contact-orbit__form dz-form dzForm" name="partnership-inquiry" method="POST" action="/" data-netlify="true" netlify-honeypot="bot-field" novalidate data-success="Thank you. Your inquiry has been received. The iMusafir team will review it and respond." data-local-hint="Form submissions are processed on the live site. Test at imusafir.com/impact/ after deploying.">
        <input type="hidden" name="form-name" value="partnership-inquiry">
        <input type="hidden" name="subject" value="Projects &amp; Impact partnership inquiry">
        <input type="hidden" name="form-started" value="" autocomplete="off">
        <input type="hidden" name="content-slug" value="${esc(slug)}" data-retain="${esc(slug)}">
        <input type="hidden" name="content-title" value="${esc(title)}" data-retain="${esc(title)}">
        <input type="hidden" name="document" value="" data-retain="">
        <p class="hidden" aria-hidden="true"><label>Don't fill this out: <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
        <div class="dzFormMsg"></div>
        <p class="contact-orbit__note" data-document-note hidden></p>
        <div class="contact-orbit__row">
          <div>
            <label for="partner-name" class="contact-orbit__label">Full name <span class="contact-orbit__req" aria-hidden="true">&#10033;</span></label>
            <input id="partner-name" class="contact-orbit__field contact-field" name="name" type="text" required autocomplete="name" placeholder="Your full name">
          </div>
          <div>
            <label for="partner-company" class="contact-orbit__label">Company or organization <span class="contact-orbit__req" aria-hidden="true">&#10033;</span></label>
            <input id="partner-company" class="contact-orbit__field contact-field" name="company" type="text" required autocomplete="organization" placeholder="Your organization">
          </div>
        </div>
        <div class="contact-orbit__row">
          <div>
            <label for="partner-role" class="contact-orbit__label">Job title</label>
            <input id="partner-role" class="contact-orbit__field contact-field" name="job-title" type="text" autocomplete="organization-title" placeholder="Your role">
          </div>
          <div>
            <label for="partner-country" class="contact-orbit__label">Country <span class="contact-orbit__req" aria-hidden="true">&#10033;</span></label>
            <input id="partner-country" class="contact-orbit__field contact-field" name="country" type="text" required autocomplete="country-name" placeholder="Country">
          </div>
        </div>
        <div class="contact-orbit__row">
          <div>
            <label for="partner-email" class="contact-orbit__label">Email address <span class="contact-orbit__req" aria-hidden="true">&#10033;</span></label>
            <input id="partner-email" class="contact-orbit__field contact-field" name="email" type="email" required autocomplete="email" placeholder="you@company.com">
          </div>
          <div>
            <label for="partner-phone" class="contact-orbit__label">Phone or WhatsApp</label>
            <input id="partner-phone" class="contact-orbit__field contact-field" name="phone" type="tel" autocomplete="tel" placeholder="+1 (555) 000-0000">
          </div>
        </div>
        <div class="contact-orbit__row">
          <div>
            <label for="partner-type" class="contact-orbit__label">Type of partnership <span class="contact-orbit__req" aria-hidden="true">&#10033;</span></label>
            <div class="contact-orbit__select-wrap">
              <select id="partner-type" class="contact-orbit__field contact-field" name="partnership-type" required>
                <option value="">Select...</option>
                ${options}
              </select>
              <svg class="contact-orbit__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </div>
          </div>
          <div>
            <label for="partner-project" class="contact-orbit__label">Project of interest</label>
            ${projectField}
          </div>
        </div>
        <div>
          <label for="partner-message" class="contact-orbit__label">Message <span class="contact-orbit__req" aria-hidden="true">&#10033;</span></label>
          <textarea id="partner-message" class="contact-orbit__field contact-orbit__textarea contact-field" name="message" required placeholder="Tell us how you would like to collaborate."></textarea>
        </div>
        <div class="contact-orbit__check">
          <input id="partner-privacy" class="contact-field" type="checkbox" name="privacy" value="yes" required>
          <label for="partner-privacy">I agree to iMusafir using these details to respond to this inquiry. See the <a href="/privacy-policy.html">privacy policy</a>.</label>
        </div>
        <button class="site-button butn-bg-shape contact-orbit__submit" type="submit">Submit</button>
      </form>
    </div>
  </section>`;
}

function renderShare(entry) {
  const url = `${SITE}/impact/${entry.slug}/`;
  const text = encodeURIComponent(`${displayTitle(entry)} ${url}`);
  const shareUrl = encodeURIComponent(url);
  return `<div class="impact-share">
    <p class="impact-category">Share</p>
    <ul>
      <li><a href="https://wa.me/?text=${text}" target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
      <li><a href="https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}" target="_blank" rel="noopener noreferrer">LinkedIn</a></li>
      <li><a href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}" target="_blank" rel="noopener noreferrer">Facebook</a></li>
      <li><a href="https://twitter.com/intent/tweet?url=${shareUrl}&amp;text=${encodeURIComponent(displayTitle(entry))}" target="_blank" rel="noopener noreferrer">X</a></li>
    </ul>
  </div>`;
}

function renderRelated(entry, published, categories) {
  const items = entry.related
    .map((slug) => published.find((item) => item.slug === slug && item.slug !== entry.slug))
    .filter(Boolean);
  if (!items.length) return "";
  const links = items
    .map((item) => `<li><a href="/impact/${esc(item.slug)}/">${esc(displayTitle(item))}</a></li>`)
    .join("");
  return `<section class="impact-related"><h2>Related</h2><ul>${links}</ul></section>`;
}

function absolutize(html) {
  let out = html.replace(/\r\n/g, "\n");
  out = out.replace(/(href|src)="(?!\/|https?:|#|mailto:|tel:)([^"]+)"/g, '$1="/$2"');
  out = out.replace(/srcset="([^"]+)"/g, (_match, value) => {
    const next = value.split(",").map((part) => {
      const trimmed = part.trim();
      if (!trimmed || trimmed.startsWith("/") || trimmed.startsWith("http")) return trimmed;
      return `/${trimmed}`;
    }).join(", ");
    return `srcset="${next}"`;
  });
  out = out.replaceAll('href="/index.html"', 'href="/"');
  out = out.replace(
    'class="lg:py-3 py-3 xl:px-4 lg:px-3 relative lg:inline-block block" href="/impact/"',
    'class="lg:py-3 py-3 xl:px-4 lg:px-3 relative lg:inline-block block" href="/impact/" aria-current="page"'
  );
  out = out.replace(
    '<a href="/impact/">Projects &amp; Impact</a>',
    '<a href="/impact/" aria-current="page">Projects &amp; Impact</a>'
  );
  return out;
}

function pageShell({ title, description, canonical, image, jsonLd, main, chrome }) {
  const imageUrl = image.startsWith("http") ? image : `${SITE}${image}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="${esc(canonical)}">
  <link rel="icon" type="image/x-icon" href="/assets/images/favicon.ico">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(imageUrl)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="iMUSAFIR">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(imageUrl)}">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="format-detection" content="telephone=no">
  <link rel="stylesheet" href="/assets/css/fonts.css">
  <link rel="stylesheet" href="/assets/css/style.css?v=20261202link">
  <link rel="stylesheet" href="/assets/icons/fontawesome/css/all.min.css">
  <script type="application/ld+json">${jsonScript(jsonLd)}</script>
</head>
<body id="bg" class="impact-page selection:bg-[#484848] selection:text-white">
  <a class="impact-skip" href="#content">Skip to content</a>
  <div class="loading-area">
    <div class="loading-box"></div>
    <div class="loading-pic">
      <img src="/assets/images/logo-dark.png?v=10" alt="" class="loading-logo">
      <figure class="loader"><div class="dot white"></div><div class="dot"></div><div class="dot"></div><div class="dot"></div><div class="dot"></div></figure>
    </div>
  </div>
  <div class="cursor"></div>
  <div class="cursor2"></div>
  <button type="button" class="info-tab-trigger toggle-nav-btn" data-drawer="#offcanvas-right" data-drawer-placement="right" aria-label="Open invitation panel">Info</button>
  <div class="page-wraper">
    ${chrome.header}
    <div class="page-content" id="content">
      ${main}
      ${chrome.footer}
    </div>
  </div>
  <button class="scroltop" type="button"><span class="fa fa-angle-up relative" id="btn-vibrate"></span></button>
  ${chrome.invitation}
  <script defer src="/assets/vendor/gsap/gsap.min.js"></script>
  <script defer src="/assets/js/jquery-3.7.1.min.js"></script>
  <script defer src="/assets/vendor/xmenu/xmenu.js?v=20260801menu3"></script>
  <script defer src="/assets/js/dz.ajax.js?v=20261202impact"></script>
  <script defer src="/assets/js/custom.js?v=20260611"></script>
  <script defer src="/assets/js/floating-capsule-nav.js?v=20261208nav1"></script>
  <script defer src="/assets/js/jelly-explore-button.js?v=20260808c"></script>
  <script defer src="/assets/js/impact.js?v=20261202link"></script>
</body>
</html>
`;
}

async function readChrome(srcDir) {
  const header = await fs.readFile(path.join(srcDir, "partials", "site-header.html"), "utf8");
  const invitation = await fs.readFile(path.join(srcDir, "partials", "invitation-panel.html"), "utf8");
  const home = await fs.readFile(path.join(srcDir, "index.html"), "utf8");
  const footerStart = home.indexOf("<!-- FOOTER START -->");
  const footerEnd = home.indexOf("<!-- FOOTER END -->");
  if (footerStart < 0 || footerEnd < 0) throw new Error("Footer markers missing from index.html");
  const footer = home.slice(footerStart, footerEnd + "<!-- FOOTER END -->".length);
  return {
    header: absolutize(header),
    footer: absolutize(footer),
    invitation: absolutize(invitation),
  };
}

async function loadCategories(contentDir) {
  const dir = path.join(contentDir, "impact-categories");
  const files = (await fs.readdir(dir)).filter((file) => file.endsWith(".yml") || file.endsWith(".yaml"));
  const categories = [];
  for (const file of files) {
    const data = yaml.load(await fs.readFile(path.join(dir, file), "utf8")) || {};
    if (!data.slug || !data.name) continue;
    categories.push({
      name: String(data.name),
      slug: String(data.slug),
      order: Number(data.order) || 0,
      active: data.active !== false && data.active !== "false",
    });
  }
  return categories.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

async function loadSettings(contentDir) {
  try {
    return yaml.load(await fs.readFile(path.join(contentDir, "impact-settings.yml"), "utf8")) || {};
  } catch {
    return {};
  }
}

async function loadEntries(contentDir) {
  const dir = path.join(contentDir, "impact");
  const files = (await fs.readdir(dir)).filter((file) => file.endsWith(".md"));
  const entries = [];
  for (const file of files) {
    const raw = await fs.readFile(path.join(dir, file), "utf8");
    const parsed = matter(raw);
    const entry = normalizeEntry(parsed.data, file);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug)) {
      console.warn(`Skipping ${file}: invalid slug`);
      continue;
    }
    entries.push(entry);
  }
  return entries;
}

function landingPage(published, categories, settings, chrome) {
  const active = categories.filter((category) => category.active);
  const featured = published
    .filter((entry) => entry.featured)
    .sort((a, b) => a.featuredOrder - b.featuredOrder || a.order - b.order);
  const cards = published
    .slice()
    .sort((a, b) => a.order - b.order || b.date.localeCompare(a.date));
  const insights = selectInsights(published);
  const filters = [`<button type="button" data-impact-filter="all" aria-pressed="true">All</button>`]
    .concat(active.map((category) => `<button type="button" data-impact-filter="${esc(category.slug)}" aria-pressed="false">${esc(category.name)}</button>`))
    .join("");
  const featuredHtml = featured.length
    ? `<section class="impact-featured" data-impact-featured aria-labelledby="featured-title"><h2 id="featured-title" class="impact-section-label">Featured</h2>${featured.map((entry) => renderFeature(entry, categories)).join("")}</section>`
    : "";
  const cardHtml = cards.map((entry) => renderCard(entry, categories)).join("");
  const description = "Connecting global markets, creating business opportunities and delivering sustainable impact through strategic partnerships.";
  const main = `${renderBanner("Projects & Impact", [
    { href: "/", label: "Home" },
    { label: "Projects & Impact" },
  ])}
  <section class="impact-intro">
    <div class="impact-shell">
      <p class="impact-lede">${esc(description)}</p>
      <div class="impact-actions">
        <a class="site-button butn-bg-shape" href="#projects">Explore Our Projects</a>
        <a class="site-button butn-bg-shape" href="#partner">Partner With Us</a>
      </div>
    </div>
  </section>
  <div class="impact-shell impact-layout">
    <div>
      <div class="impact-toolbar">
        <div class="impact-search">
          <label for="impact-search">Search</label>
          <input id="impact-search" data-impact-search type="search" placeholder="Search projects and insights">
        </div>
        <fieldset class="impact-filters">
          <legend>Category</legend>
          ${filters}
        </fieldset>
      </div>
      <section id="projects" aria-labelledby="projects-title">
        <h2 id="projects-title" class="sr-only">Projects and insights</h2>
        ${featuredHtml}
        <div class="impact-grid">${cardHtml}</div>
        <p class="impact-empty" data-impact-empty ${cards.length || featured.length ? "hidden" : ""}>Published projects and insights will appear here.</p>
        <p class="impact-more"><button class="site-button butn-bg-shape" type="button" data-impact-more hidden>Load More</button></p>
      </section>
    </div>
    <div>
      ${renderInsightsFeed(insights, categories)}
      ${renderNewsletter(settings)}
    </div>
  </div>
  <section class="impact-partner" id="partner">
    <div class="impact-shell">
      ${renderInquiry(null, { anchor: false })}
    </div>
  </section>`;

  return pageShell({
    title: "Projects & Impact | iMUSAFIR",
    description,
    canonical: `${SITE}/impact/`,
    image: "/assets/images/logo-dark.png",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Projects & Impact",
      url: `${SITE}/impact/`,
      description,
      isPartOf: { "@type": "WebSite", name: "iMUSAFIR", url: `${SITE}/` },
    },
    main,
    chrome,
  });
}

function renderEntryGallery(entry) {
  const figures = (entry.gallery || [])
    .map((image) => {
      const src = safeImage(image.image || image.src);
      if (!src) return "";
      return `<figure class="impact-figure"><img src="${esc(src)}" alt="${esc(image.alt || "")}" loading="lazy">${image.caption ? `<figcaption>${esc(image.caption)}</figcaption>` : ""}</figure>`;
    })
    .join("");
  return figures ? `<div class="impact-gallery">${figures}</div>` : "";
}

function detailPage(entry, published, categories, chrome) {
  const title = entry.seoTitle || displayTitle(entry);
  const description = entry.seoDescription || entry.summary || title;
  const canonical = `${SITE}/impact/${entry.slug}/`;
  const image = entry.socialImage || entry.cover || "/assets/images/logo-dark.png";
  const meta = metaBits(entry, categories);
  const video = videoEmbed(entry.video);
  const hero = video
    ? (video.kind === "file"
      ? `<div class="impact-video"><video controls src="${esc(video.src)}"></video></div>`
      : `<div class="impact-video"><iframe src="${esc(video.src)}" title="${esc(displayTitle(entry))}" allowfullscreen loading="lazy"></iframe></div>`)
    : (entry.cover ? `<figure class="impact-hero-media"><img src="${esc(entry.cover)}" alt="${esc(entry.coverAlt || entry.title)}" fetchpriority="high"></figure>` : "");
  const metaHtml = [
    `<span class="impact-category">${esc(meta.category)}</span>`,
    entry.projectStatus ? `<span class="impact-status" data-status="${esc(entry.projectStatus)}">${esc(entry.projectStatus)}</span>` : "",
    entry.showDate && entry.date ? `<span>${esc(formatDate(entry.date))}</span>` : "",
    entry.location || entry.country ? `<span>${esc(entry.location || entry.country)}</span>` : "",
    entry.anonymous ? `<span>Confidential client</span>` : "",
    !entry.anonymous && entry.clientName ? `<span>${esc(entry.clientName)}</span>` : "",
    entry.author ? `<span>${esc(entry.author)}</span>` : "",
  ].filter(Boolean).join("");
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Projects & Impact", item: `${SITE}/impact/` },
      { "@type": "ListItem", position: 3, name: displayTitle(entry), item: canonical },
    ],
  };
  const articleLd = {
    "@context": "https://schema.org",
    "@type": entry.projectStatus ? "Project" : "Article",
    headline: displayTitle(entry),
    name: displayTitle(entry),
    description,
    datePublished: entry.date || undefined,
    author: { "@type": "Organization", name: "iMUSAFIR GLOBAL", url: `${SITE}/` },
    publisher: {
      "@type": "Organization",
      name: "iMUSAFIR GLOBAL",
      url: `${SITE}/`,
      logo: `${SITE}/assets/images/logo-dark.png`,
    },
    mainEntityOfPage: canonical,
    image: image.startsWith("http") ? image : `${SITE}${image}`,
  };
  const main = `${renderBanner(displayTitle(entry), [
    { href: "/", label: "Home" },
    { href: "/impact/", label: "Projects & Impact" },
    { label: displayTitle(entry) },
  ])}
  <div class="impact-shell impact-layout">
    <article class="impact-article">
      <header>
        ${entry.subtitle ? `<p class="impact-article__sub">${esc(entry.subtitle)}</p>` : ""}
        <p class="impact-article__meta">${metaHtml}</p>
      </header>
      ${hero}
      ${renderEntryGallery(entry)}
      ${renderBlocks(entry)}
      ${renderDocuments(entry.documents)}
      ${renderRelated(entry, published, categories)}
      ${renderShare(entry)}
    </article>
    ${renderInsightsFeed(selectInsights(published, { excludeSlug: entry.slug }), categories)}
  </div>`;

  const page = pageShell({
    title: `${title} | iMUSAFIR`,
    description,
    canonical,
    image,
    jsonLd: [articleLd, crumbs],
    main,
    chrome,
  });
  return page.replace(
    `<script type="application/ld+json">${jsonScript([articleLd, crumbs])}</script>`,
    `<script type="application/ld+json">${jsonScript(articleLd)}</script>\n  <script type="application/ld+json">${jsonScript(crumbs)}</script>`
  );
}

function publicIndex(entries, categories) {
  return entries.map((entry) => ({
    slug: entry.slug,
    title: displayTitle(entry),
    summary: entry.summary,
    category: entry.category,
    categoryName: categoryName(categories, entry.category),
    date: entry.date,
    showDate: entry.showDate,
    country: entry.country,
    location: entry.location,
    projectStatus: entry.projectStatus,
    featured: entry.featured,
    featuredOrder: entry.featuredOrder,
    order: entry.order,
    cover: entry.cover,
    coverAlt: entry.coverAlt || entry.title,
    showInInsights: entry.showInInsights,
    pinToInsights: entry.pinToInsights,
    displayPriority: entry.displayPriority,
    tags: entry.tags,
    url: `/impact/${entry.slug}/`,
  }));
}

async function updateSitemap(sitemapPath, published) {
  const raw = await fs.readFile(sitemapPath, "utf8");
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  const without = raw.replace(/\s*<url>\s*<loc>https:\/\/imusafir\.com\/impact[\s\S]*?<\/url>/g, "");
  const today = published.map((entry) => entry.date).filter(Boolean).sort().at(-1) || "2026-12-02";
  const urls = [
    { loc: `${SITE}/impact/`, lastmod: today, priority: "0.8" },
    ...published.map((entry) => ({
      loc: `${SITE}/impact/${entry.slug}/`,
      lastmod: entry.date || today,
      priority: "0.7",
    })),
  ];
  const block = urls
    .map((url) => `  <url>${nl}    <loc>${url.loc}</loc>${nl}    <lastmod>${url.lastmod}</lastmod>${nl}    <changefreq>weekly</changefreq>${nl}    <priority>${url.priority}</priority>${nl}  </url>`)
    .join(nl);
  const next = without.replace("</urlset>", `${block}${nl}</urlset>`);
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await fs.writeFile(sitemapPath, next);
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function generateImpact(options = {}) {
  const root = options.root || packageRoot;
  const contentDir = options.contentDir || path.join(root, "src", "content");
  const srcDir = options.srcDir || path.join(root, "src");
  const writeSitemap = options.writeSitemap !== false;
  const entries = await loadEntries(contentDir);
  const categories = await loadCategories(contentDir);
  const settings = await loadSettings(contentDir);
  const published = entries.filter((entry) => entry.status === "published");
  const chrome = options.chrome || await readChrome(srcDir);
  const impactDir = path.join(srcDir, "impact");
  await fs.mkdir(impactDir, { recursive: true });

  const existing = await fs.readdir(impactDir, { withFileTypes: true });
  const keep = new Set(published.map((entry) => entry.slug));
  for (const entry of existing) {
    if (entry.isDirectory() && !keep.has(entry.name)) {
      await fs.rm(path.join(impactDir, entry.name), { recursive: true, force: true });
    }
  }

  await fs.writeFile(path.join(impactDir, "index.html"), landingPage(published, categories, settings, chrome));
  for (const entry of published) {
    const dir = path.join(impactDir, entry.slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "index.html"), detailPage(entry, published, categories, chrome));
  }

  const dataDir = path.join(srcDir, "assets", "data");
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(path.join(dataDir, "impact-index.json"), `${JSON.stringify(publicIndex(published, categories), null, 2)}\n`);

  if (writeSitemap) await updateSitemap(path.join(srcDir, "sitemap.xml"), published);

  console.log(`Impact: ${published.length} published, ${entries.length - published.length} withheld.`);
  return { published, entries, categories };
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  generateImpact().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
