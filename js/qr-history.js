/* =========================================================
   qr-history.js — compact local history (settings only)
   Thumbnails are regenerated from saved settings on demand.
   ========================================================= */
(function () {
  "use strict";

  var STORAGE_KEY = "history.v1";
  var MAX_ITEMS = 30;
  var SVG_NS = "http://www.w3.org/2000/svg";

  function load() {
    var raw = window.QRStorage.getJSON(STORAGE_KEY, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (item) {
      return item && typeof item === "object" && typeof item.id === "string" &&
        typeof item.data === "string" && item.style && typeof item.style === "object";
    }).slice(0, MAX_ITEMS);
  }

  function persist(list) {
    return window.QRStorage.setJSON(STORAGE_KEY, list.slice(0, MAX_ITEMS));
  }

  function save(record) {
    var list = load().filter(function (item) { return item.id !== record.id; });
    if (list.length >= MAX_ITEMS) return null;
    list.unshift(record);
    if (!persist(list)) return null;
    return record;
  }

  function remove(id) {
    var record = load().filter(function (item) { return item.id === id; })[0];
    var list = load().filter(function (item) { return item.id !== id; });
    persist(list);
    if (record && record.style && record.style.logoId) {
      window.QRStorage.deleteLogo(record.style.logoId);
    }
    return record || null;
  }

  function clearRecords() {
    var list = load();
    var logoIds = list.map(function (item) {
      return item.style && item.style.logoId ? item.style.logoId : null;
    }).filter(Boolean);
    window.QRStorage.deleteLogos(logoIds);
    window.QRStorage.setJSON(STORAGE_KEY, []);
    return list.length;
  }

  function hydrate(record) {
    var style = window.QRCustomization.normalizeStyle(record.style);
    return Promise.resolve().then(function () {
      if (!style.logoId) return null;
      return window.QRStorage.getLogo(style.logoId);
    }).then(function (logoData) {
      style.logoData = logoData || null;
      return {
        id: record.id,
        type: record.type,
        fields: record.fields || {},
        data: record.data,
        createdAt: record.createdAt,
        style: style
      };
    });
  }

  function icon(name) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#" + name);
    svg.appendChild(use);
    return svg;
  }

  function actionButton(action, iconName, label) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "icon-btn";
    button.dataset.action = action;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.appendChild(icon(iconName));
    return button;
  }

  function formatDate(timestamp) {
    var date = new Date(timestamp);
    if (isNaN(date.getTime())) return "Unknown date";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function typeLabel(type) {
    var config = window.QRGenerator.TYPES[type];
    return config ? config.label : String(type || "QR code");
  }

  function createCard(record, callbacks, observer) {
    var card = document.createElement("article");
    card.className = "history-card";
    card.dataset.id = record.id;

    var thumb = document.createElement("div");
    thumb.className = "history-thumb";
    var placeholder = document.createElementNS(SVG_NS, "svg");
    placeholder.setAttribute("class", "icon");
    placeholder.setAttribute("aria-hidden", "true");
    var use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#i-qr");
    placeholder.appendChild(use);
    thumb.appendChild(placeholder);
    card.appendChild(thumb);

    var body = document.createElement("div");
    body.className = "history-card-body";

    var top = document.createElement("div");
    top.className = "history-card-top";

    var type = document.createElement("span");
    type.className = "history-type";
    type.textContent = typeLabel(record.type);

    var date = document.createElement("time");
    date.className = "history-date";
    date.dateTime = new Date(record.createdAt).toISOString();
    date.textContent = formatDate(record.createdAt);
    top.appendChild(type);
    top.appendChild(date);

    var content = document.createElement("p");
    content.className = "history-content";
    content.textContent = record.data;
    content.title = record.data;

    var actions = document.createElement("div");
    actions.className = "history-actions";
    var download = actionButton("download", "i-download", "Download PNG");
    var reuse = actionButton("reuse", "i-edit", "Reuse and edit");
    var del = actionButton("delete", "i-trash", "Delete this QR code");
    actions.appendChild(download);
    actions.appendChild(reuse);
    actions.appendChild(del);

    actions.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-action]");
      if (!button) return;
      var action = button.dataset.action;

      if (action === "download") {
        button.disabled = true;
        hydrate(record).then(function (config) {
          return window.QRGenerator.exportBlob(config, "png");
        }).then(function (blob) {
          var filename = "qr-studio-" + record.type + "-" + Date.now() + ".png";
          window.QRGenerator.downloadBlob(blob, filename);
          if (callbacks.toast) callbacks.toast("QR code downloaded.", "success");
        }).catch(function () {
          if (callbacks.toast) callbacks.toast("Download failed. Please try again.", "error");
        }).then(function () { button.disabled = false; });
      }

      if (action === "reuse") {
        hydrate(record).then(function (config) {
          if (callbacks.onReuse) callbacks.onReuse(config);
        });
      }

      if (action === "delete") {
        remove(record.id);
        if (callbacks.toast) callbacks.toast("QR code deleted.", "success");
        if (callbacks.onChange) callbacks.onChange();
      }
    });

    body.appendChild(top);
    body.appendChild(content);
    body.appendChild(actions);
    card.appendChild(body);

    if (observer) {
      observer.observe(thumb);
    } else {
      loadThumbnail(record, thumb);
    }
    return card;
  }

  function loadThumbnail(record, thumb) {
    var img = thumb.querySelector("img");
    if (img) return;
    hydrate(record).then(function (config) {
      return window.QRGenerator.render(config);
    }).then(function (result) {
      if (!thumb.isConnected) return;
      thumb.textContent = "";
      var image = document.createElement("img");
      image.src = result.previewUrl;
      image.alt = "QR code thumbnail";
      thumb.appendChild(image);
    }).catch(function () {
      // Keep the generic QR icon if the CDN is unavailable.
    });
  }

  function render(options) {
    var container = options.container;
    var empty = options.empty;
    var count = options.count;
    var list = load();

    if (count) count.textContent = list.length + (list.length === 1 ? " saved" : " saved");
    if (empty) empty.hidden = list.length !== 0;
    container.textContent = "";
    if (!list.length) return;

    var observer = null;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var thumb = entry.target;
          var record = load().filter(function (item) {
            return thumb.parentElement && thumb.parentElement.dataset.id === item.id;
          })[0];
          if (record) loadThumbnail(record, thumb);
          observer.unobserve(thumb);
        });
      }, { rootMargin: "120px" });
    }

    var fragment = document.createDocumentFragment();
    list.forEach(function (record) {
      fragment.appendChild(createCard(record, options, observer));
    });
    container.appendChild(fragment);
  }

  window.QRHistory = {
    load: load,
    save: save,
    remove: remove,
    clearRecords: clearRecords,
    hydrate: hydrate,
    render: render
  };
})();
