/** Site tokens + nav content for the floating capsule. */
export const TOKENS = {
  deep: "#1C1915",
  navy: "#1C1915",
  ivory: "#F5E6C8",
  accent: "#C5A059",
  accentSoft: "rgba(197, 160, 89, 0.32)",
};

export const BRAND = {
  name: "iMUSAFIR",
  acronym: "iM",
  logoSrc: "/assets/images/logo-mark.webp?v=11",
  logoAlt: "iMUSAFIR GLOBAL",
  homeHref: "/",
};

export const CTA = {
  label: "Join the Network",
  href: "/contact.html",
};

export const CONTACT = {
  phone: "+1 (612) 707-7177",
  phoneHref: "tel:+16127077177",
  email: "info@imusafir.com",
  emailHref: "mailto:info@imusafir.com",
};

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/gallery.html", label: "Gallery" },
  { href: "/indonesia-2026.html", label: "Events" },
  { href: "/trade-inquiries.html", label: "Trade Desk" },
  { href: "/impact/", label: "Projects & Impact" },
  { href: "/contact.html", label: "Contact" },
];

export function normalizePath(pathname) {
  if (!pathname) return "/";
  let p = pathname.split("?")[0].split("#")[0];
  if (p.endsWith("/index.html")) p = p.slice(0, -"/index.html".length) || "/";
  if (p === "/index.html") return "/";
  if (p.endsWith(".html")) p = p.slice(0, -".html".length) || "/";
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p || "/";
}

export function isHomePath(pathname) {
  const p = normalizePath(pathname);
  return p === "/" || p === "";
}

export function isActivePath(pathname, href) {
  if (!href || href.startsWith("#")) return false;
  const path = normalizePath(pathname);
  const target = normalizePath(href);
  if (target === "/") return isHomePath(path);
  return path === target || path.startsWith(`${target}/`);
}
