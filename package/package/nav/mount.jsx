import { createRoot } from "react-dom/client";
import FloatingCapsuleNav from "./FloatingCapsuleNav.jsx";

const ROOT_ID = "floating-capsule-nav";

function mount() {
  const el = document.getElementById(ROOT_ID);
  if (!el) return;
  createRoot(el).render(<FloatingCapsuleNav />);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount, { once: true });
} else {
  mount();
}
