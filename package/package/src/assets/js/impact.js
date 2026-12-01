(function () {
  var PAGE = 6;

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  ready(function () {
    var cards = Array.prototype.slice.call(document.querySelectorAll("[data-impact-card]"));
    var featured = document.querySelector("[data-impact-featured]");
    var empty = document.querySelector("[data-impact-empty]");
    var more = document.querySelector("[data-impact-more]");
    var search = document.querySelector("[data-impact-search]");
    var filters = Array.prototype.slice.call(document.querySelectorAll("[data-impact-filter]"));
    var limit = PAGE;
    var category = "all";
    var feed = false;
    var query = "";

    function text(value) {
      return (value || "").toLowerCase();
    }

    function readUrl() {
      var params = new URLSearchParams(window.location.search);
      if (params.get("feed") === "insights") {
        feed = true;
        category = "all";
      }
      var requested = params.get("category");
      if (requested && filters.some(function (button) { return button.getAttribute("data-impact-filter") === requested; })) {
        feed = false;
        category = requested;
      }
    }

    function writeUrl() {
      var params = new URLSearchParams();
      if (feed) params.set("feed", "insights");
      else if (category !== "all") params.set("category", category);
      var next = params.toString();
      var path = window.location.pathname;
      window.history.replaceState(null, "", next ? path + "?" + next : path);
    }

    function syncFilters() {
      filters.forEach(function (button) {
        var value = button.getAttribute("data-impact-filter");
        var pressed = false;
        if (feed) pressed = value === "blogs-insights" || value === "company-news";
        else pressed = value === category;
        button.setAttribute("aria-pressed", pressed ? "true" : "false");
      });
    }

    function pool() {
      return cards.filter(function (card) {
        var cardCategory = card.getAttribute("data-category") || "";
        var haystack = text(card.getAttribute("data-search"));
        var categoryOk = feed
          ? cardCategory === "blogs-insights" || cardCategory === "company-news"
          : category === "all" || cardCategory === category;
        var featuredOk = !(category === "all" && !feed && !query && card.getAttribute("data-featured") === "true");
        return categoryOk && featuredOk && (!query || haystack.indexOf(query) !== -1);
      });
    }

    function render() {
      var matches = pool();
      cards.forEach(function (card) { card.hidden = true; });
      matches.forEach(function (card, index) {
        card.hidden = index >= limit;
      });
      if (more) more.hidden = matches.length <= limit;
      if (featured) featured.hidden = feed || category !== "all" || query.length > 0;
      if (empty) empty.hidden = matches.length > 0 || (featured && !featured.hidden);
      syncFilters();
    }

    readUrl();

    filters.forEach(function (button) {
      button.addEventListener("click", function () {
        var value = button.getAttribute("data-impact-filter");
        feed = false;
        category = value || "all";
        limit = PAGE;
        query = search ? text(search.value.trim()) : query;
        writeUrl();
        render();
      });
    });

    if (search) {
      search.addEventListener("input", function () {
        query = text(search.value.trim());
        limit = PAGE;
        render();
      });
    }

    if (more) {
      more.addEventListener("click", function () {
        limit += PAGE;
        render();
      });
    }

    document.querySelectorAll(".contact-orbit__select-wrap select").forEach(function (select) {
      var sync = function () {
        select.classList.toggle("has-value", !!select.value);
      };
      select.addEventListener("change", sync);
      sync();
    });

    document.addEventListener("click", function (event) {
      var button = event.target.closest("[data-document-request]");
      if (!button) return;
      var name = button.getAttribute("data-document-request") || "";
      var input = document.querySelector('[name="document"]');
      var note = document.querySelector("[data-document-note]");
      if (input) {
        input.value = name;
        input.dataset.retain = name;
      }
      if (note) {
        note.hidden = !name;
        note.textContent = name ? "Requesting access to: " + name : "";
      }
      var target = document.getElementById("partner");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    render();
  });
})();
