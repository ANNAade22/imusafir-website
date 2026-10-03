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
