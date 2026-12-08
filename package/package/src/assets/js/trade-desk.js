(function () {
  var root = document.querySelector(".td-inquire");
  if (!root) return;

  var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
  var buyer = document.getElementById("buyer");
  var seller = document.getElementById("seller");
  if (!tabs.length || !buyer || !seller) return;

  function roleFromHash() {
    return (location.hash || "").replace("#", "") === "seller" ? "seller" : "buyer";
  }

  function show(role, updateHash) {
    var active = role === "seller" ? "seller" : "buyer";
    tabs.forEach(function (tab) {
      var on = tab.getAttribute("aria-controls") === active;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    });
    buyer.hidden = active !== "buyer";
    seller.hidden = active !== "seller";
    if (updateHash) {
      history.replaceState(null, "", "#" + active);
    }
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      show(tab.getAttribute("aria-controls"), true);
    });
    tab.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") {
        return;
      }
      event.preventDefault();
      var next = event.key === "Home" || event.key === "ArrowLeft" ? "buyer" : "seller";
      if (event.key === "End") next = "seller";
      show(next, true);
      var selected = root.querySelector('[role="tab"][aria-selected="true"]');
      if (selected) selected.focus();
    });
  });

  document.querySelectorAll('a[href="#buyer"], a[href="#seller"]').forEach(function (link) {
    link.addEventListener("click", function () {
      show(link.getAttribute("href").slice(1), false);
    });
  });

  window.addEventListener("hashchange", function () {
    show(roleFromHash(), false);
  });

  show(roleFromHash(), false);
})();

(function () {
  var AUTOPLAY_MS = 3500;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll("[data-td-slider]").forEach(function (slider) {
    var track = slider.querySelector(".td-slider__track");
    var slides = track ? track.children : [];
    var prev = slider.querySelector(".td-slider__btn--prev");
    var next = slider.querySelector(".td-slider__btn--next");
    var dotsWrap = slider.querySelector(".td-slider__dots");
    if (!track || slides.length < 2) return;

    var dots = Array.prototype.map.call(slides, function () {
      var dot = document.createElement("span");
      dot.className = "td-slider__dot";
      if (dotsWrap) dotsWrap.appendChild(dot);
      return dot;
    });
    var timer = null;
    var paused = false;

    function current() {
      return Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
    }

    function update() {
      var index = current();
      dots.forEach(function (dot, i) {
        dot.classList.toggle("is-active", i === index);
      });
      if (prev) prev.disabled = index <= 0;
      if (next) next.disabled = false;
    }

    function goTo(index) {
      var nextIndex = ((index % slides.length) + slides.length) % slides.length;
      track.scrollTo({ left: nextIndex * track.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
    }

    function go(step) {
      goTo(current() + step);
      restart();
    }

    function tick() {
      if (paused || document.hidden || reduceMotion) return;
      goTo(current() + 1);
    }

    function stop() {
      if (timer) window.clearInterval(timer);
      timer = null;
    }

    function start() {
      if (reduceMotion || timer) return;
      timer = window.setInterval(tick, AUTOPLAY_MS);
    }

    function restart() {
      stop();
      start();
    }

    if (prev) prev.addEventListener("click", function () { go(-1); });
    if (next) next.addEventListener("click", function () { go(1); });
    track.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        go(event.key === "ArrowLeft" ? -1 : 1);
      }
    });
    track.addEventListener("scroll", function () {
      window.requestAnimationFrame(update);
    }, { passive: true });
    window.addEventListener("resize", update);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else restart();
    });

    slider.addEventListener("mouseenter", function () { paused = true; });
    slider.addEventListener("mouseleave", function () { paused = false; });
    slider.addEventListener("focusin", function () { paused = true; });
    slider.addEventListener("focusout", function (event) {
      if (!slider.contains(event.relatedTarget)) paused = false;
    });
    slider.addEventListener("pointerdown", function () { paused = true; });
    slider.addEventListener("pointerup", function () { paused = false; restart(); });

    update();
    start();
  });
})();
