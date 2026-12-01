var ImpactPreview = createClass({
  render: function () {
    var data = this.props.entry.get("data");
    var title = data.get("title") || "Untitled";
    var status = data.get("status") || "draft";
    var blocks = data.get("blocks");
    var items = [];
    if (blocks && blocks.forEach) {
      blocks.forEach(function (block, index) {
        var type = block.get("type") || "block";
        var label = block.get("text") || block.get("label") || block.get("heading") || "";
        items.push(h("li", { key: index }, label ? type + ": " + label : type));
      });
    }
    return h(
      "article",
      { className: "impact-admin-preview" },
      h(
        "p",
        { className: "impact-admin-preview__status" },
        status === "published"
          ? "Status is Published. The public page is created the next time the site builds."
          : "Draft or archived. This item is not written to the public website."
      ),
      h("p", { className: "impact-admin-preview__kicker" }, data.get("category") || "No category"),
      h("h1", null, title),
      data.get("subtitle") ? h("p", { className: "impact-admin-preview__sub" }, data.get("subtitle")) : null,
      data.get("summary") ? h("p", { className: "impact-admin-preview__summary" }, data.get("summary")) : null,
      data.get("projectStatus") ? h("p", null, data.get("projectStatus")) : null,
      items.length ? h("ol", null, items) : null
    );
  },
});

CMS.registerPreviewTemplate("impact", ImpactPreview);
CMS.registerPreviewStyle("/admin/preview.css");
