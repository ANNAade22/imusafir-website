"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "framer-motion";
import clsx from "clsx";
import {
  BRAND,
  CONTACT,
  CTA,
  NAV_LINKS,
  isActivePath,
  isHomePath,
  normalizePath,
} from "./config.js";

function usePathname() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? normalizePath(window.location.pathname) : "/"
  );

  useEffect(() => {
    const sync = () => setPathname(normalizePath(window.location.pathname));
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  return pathname;
}

function ArrowIcon({ className }) {
  return (
    <svg
      className={className}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2.5 7h9M7.5 3.5 11 7l-3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NavCta({ dark, className }) {
  return (
    <a
      href={CTA.href}
      className={clsx(
        "nav-shine group relative isolate hidden shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition sm:inline-flex",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        dark
          ? "bg-[#C5A059] text-[#1C1915] focus-visible:ring-[#C5A059] focus-visible:ring-offset-[#1C1915]"
          : "bg-[#C5A059] text-[#1C1915] focus-visible:ring-[#C5A059] focus-visible:ring-offset-[#F5E6C8]",
        className
      )}
    >
      <span className="relative z-10">{CTA.label}</span>
      <ArrowIcon className="relative z-10 transition-transform duration-300 group-hover:translate-x-0.5" />
    </a>
  );
}

export default function FloatingCapsuleNav() {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();

  const [menuOpen, setMenuOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState(null);

  // Reset on route change during render (not in an effect).
  const [routeKey, setRouteKey] = useState(pathname);
  if (routeKey !== pathname) {
    setRouteKey(pathname);
    setMenuOpen(false);
    setHidden(false);
  }

  const isHome = isHomePath(pathname);
  const darkGlass = (isHome && !scrolled) || menuOpen;

  useMotionValueEvent(scrollY, "change", (latest) => {
    const prev = scrollY.getPrevious() ?? 0;
    setScrolled(latest > 24);

    if (reduceMotion || menuOpen) {
      setHidden(false);
      return;
    }

    if (latest > 120 && latest > prev) {
      setHidden(true);
    } else if (latest < prev) {
      setHidden(false);
    }
  });

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("mobile-nav-open");
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove("mobile-nav-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useLayoutEffect(() => {
    setScrolled(window.scrollY > 24);
  }, []);

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-[1001] px-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-5">
        <div className="mx-auto max-w-5xl">
          <motion.div
            className={clsx(
              "pointer-events-auto flex items-center gap-2 rounded-full backdrop-blur-xl ring-1 transition-[background-color,box-shadow,color,padding] duration-300",
              scrolled ? "px-2.5 py-1.5 md:px-4" : "px-3 py-1.5 md:px-5 md:py-2",
              darkGlass
                ? "bg-[#1C1915]/40 text-[#F5E6C8] shadow-[0_10px_30px_rgba(12,9,6,0.22)] ring-white/15"
                : "bg-[#F5E6C8]/80 text-[#1C1915] shadow-[0_14px_40px_rgba(28,25,21,0.16)] ring-[#1C1915]/10"
            )}
            animate={{ y: hidden ? -110 : 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 380, damping: 36 }
            }
          >
            <a
              href={BRAND.homeHref}
              className={clsx(
                "group flex min-w-0 shrink-0 items-center gap-2 rounded-full pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] md:gap-2.5",
                darkGlass ? "focus-visible:ring-offset-[#1C1915]" : "focus-visible:ring-offset-[#F5E6C8]"
              )}
              aria-label={`${BRAND.name} GLOBAL home`}
            >
              <span
                className={clsx(
                  "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full transition-[transform,width,height] duration-300 group-hover:-rotate-[8deg]",
                  scrolled ? "size-9 md:size-10" : "size-10 md:size-12",
                  darkGlass && "bg-[#F5E6C8] ring-1 ring-[#C5A059]/60"
                )}
              >
                <img
                  src={BRAND.logoSrc}
                  alt=""
                  width={48}
                  height={48}
                  className="h-full w-full object-contain p-1"
                  decoding="async"
                  fetchPriority="high"
                />
              </span>
              <span className="font-title truncate text-[0.9rem] font-semibold tracking-[0.04em] sm:text-[0.95rem] md:text-base">
                {BRAND.name}
              </span>
              <span
                className="hidden size-1.5 shrink-0 rounded-full bg-[#C5A059] lg:inline-block"
                aria-hidden="true"
              />
            </a>

            <nav
              className="ml-1 hidden min-w-0 flex-1 items-center justify-center lg:flex"
              aria-label="Primary"
            >
              <ul className="flex items-center gap-0.5">
                {NAV_LINKS.map((link) => {
                  const active = isActivePath(pathname, link.href);
                  return (
                    <li key={link.href} className="shrink-0">
                      <a
                        href={link.href}
                        aria-current={active ? "page" : undefined}
                        onMouseEnter={() => setHovered(link.href)}
                        onMouseLeave={() => setHovered(null)}
                        className={clsx(
                          "relative inline-block whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium transition-colors xl:px-3.5",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]",
                          darkGlass
                            ? "text-[#F5E6C8]/90 hover:text-white focus-visible:ring-offset-[#1C1915]"
                            : "text-[#1C1915]/85 hover:text-[#1C1915] focus-visible:ring-offset-[#F5E6C8]",
                          active && (darkGlass ? "text-white" : "text-[#1C1915]")
                        )}
                      >
                        {hovered === link.href && (
                          <motion.span
                            layoutId="nav-hover"
                            className={clsx(
                              "absolute inset-0 -z-10 rounded-full",
                              darkGlass ? "bg-white/10" : "bg-[#1C1915]/6"
                            )}
                            transition={
                              reduceMotion
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 420, damping: 32 }
                            }
                          />
                        )}
                        <span className="relative z-10">{link.label}</span>
                        {active && (
                          <motion.span
                            layoutId="nav-active"
                            className="absolute inset-x-3.5 -bottom-0.5 h-[2px] rounded-full bg-[#C5A059]"
                            transition={
                              reduceMotion
                                ? { duration: 0 }
                                : { type: "spring", stiffness: 420, damping: 32 }
                            }
                          />
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="ml-auto flex items-center gap-2">
              <NavCta dark={darkGlass} />
              <button
                type="button"
                className={clsx(
                  "relative inline-flex size-10 items-center justify-center rounded-full lg:hidden",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]",
                  darkGlass
                    ? "text-[#F5E6C8] ring-1 ring-white/20 focus-visible:ring-offset-[#1C1915]"
                    : "text-[#1C1915] ring-1 ring-[#1C1915]/15 focus-visible:ring-offset-[#F5E6C8]"
                )}
                aria-expanded={menuOpen}
                aria-controls="mobile-nav"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
                <span
                  className={clsx(
                    "absolute h-0.5 w-4 rounded-full bg-current transition-transform duration-300",
                    menuOpen ? "translate-y-0 rotate-45" : "-translate-y-1"
                  )}
                />
                <span
                  className={clsx(
                    "absolute h-0.5 w-4 rounded-full bg-current transition-transform duration-300",
                    menuOpen ? "translate-y-0 -rotate-45" : "translate-y-1"
                  )}
                />
              </button>
            </div>
          </motion.div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="fixed inset-0 z-[1000] h-dvh overflow-x-hidden overflow-y-auto bg-[#1C1915] text-[#F5E6C8] lg:hidden"
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { clipPath: "circle(0% at 92% 4%)" }
            }
            animate={
              reduceMotion
                ? { opacity: 1 }
                : { clipPath: "circle(150% at 92% 4%)" }
            }
            exit={
              reduceMotion
                ? { opacity: 0 }
                : { clipPath: "circle(0% at 92% 4%)" }
            }
            transition={
              reduceMotion
                ? { duration: 0.15 }
                : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
            }
          >
            <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
              <div className="absolute -right-16 top-24 size-64 rounded-full bg-[#C5A059]/20 blur-3xl" />
              <div className="absolute -left-20 bottom-24 size-72 rounded-full bg-[#C5A059]/12 blur-3xl" />
              <p className="absolute inset-x-0 top-1/3 select-none text-center font-title text-[22vw] font-semibold leading-none text-white/[0.04]">
                {BRAND.name}
              </p>
            </div>

            <div className="relative z-10 flex min-h-dvh flex-col px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-24">
              <motion.ul
                className="flex flex-col gap-1.5"
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: {
                    transition: {
                      staggerChildren: reduceMotion ? 0 : 0.06,
                    },
                  },
                }}
              >
                {NAV_LINKS.map((link, index) => {
                  const active = isActivePath(pathname, link.href);
                  return (
                    <motion.li
                      key={link.href}
                      variants={{
                        hidden: { opacity: 0, y: reduceMotion ? 0 : 16 },
                        show: { opacity: 1, y: 0 },
                      }}
                    >
                      <a
                        href={link.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMenuOpen(false)}
                        className={clsx(
                          "flex items-baseline gap-3.5 rounded-2xl py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]",
                          active ? "italic text-[#C5A059]" : "text-[#F5E6C8]"
                        )}
                      >
                        <span className="font-base text-xs tabular-nums text-[#C5A059] sm:text-sm">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="font-title text-[clamp(1.6rem,6.2vw,2.25rem)] font-medium leading-tight tracking-tight">
                          {link.label}
                        </span>
                      </a>
                    </motion.li>
                  );
                })}
              </motion.ul>

              <div className="mt-auto space-y-4 pt-8">
                <a
                  href={CTA.href}
                  onClick={() => setMenuOpen(false)}
                  className="nav-shine relative isolate flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-[#C5A059] px-5 py-3.5 text-base font-semibold text-[#1C1915] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1C1915]"
                >
                  <span className="relative z-10">{CTA.label}</span>
                  <ArrowIcon className="relative z-10" />
                </a>
                <div className="flex flex-col gap-2 text-sm text-[#F5E6C8]/80">
                  <a
                    href={CONTACT.phoneHref}
                    className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]"
                  >
                    {CONTACT.phone}
                  </a>
                  <a
                    href={CONTACT.emailHref}
                    className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059]"
                  >
                    {CONTACT.email}
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
