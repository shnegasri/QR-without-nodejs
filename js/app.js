/* =========================================================
   app.js — application orchestration for QR Studio
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var C = window.QRCustomization;

  var state = {
    type: "url",
    fields: {},
    style: C.clone(C.DEFAULTS),
    current: null,
    hasGenerated: false,
    dirty: false,
    renderToken: 0,
    preview: null
  };

  /* ------------------------- Toast UI ------------------------- */
  function iconNode(name) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + name);
    svg.appendChild(use);
    return svg;
  }

  function toast(message, type) {
    var container = $("toast-container");
    if (!container) return;
    var kind = ["success", "error", "info"].indexOf(type) !== -1 ? type : "info";
    var element = document.createElement("div");
    element.className = "toast " + kind;
    element.setAttribute("role", kind === "error" ? "alert" : "status");
    element.appendChild(iconNode(kind === "success" ? "i-check" : kind === "error" ? "i-alert" : "i-info"));
    var text = document.createElement("span");
    text.textContent = message;
    element.appendChild(text);
    container.appendChild(element);

    while (container.children.length > 3) container.removeChild(container.firstElementChild);

    window.setTimeout(function () {
      element.classList.add("is-leaving");
      window.setTimeout(function () {
        if (element.parentNode) element.parentNode.removeChild(element);
      }, 220);
    }, 3600);
  }

  window.UI = { toast: toast };

  /* ------------------------- Small helpers ------------------------- */
  function setStatus(label, kind) {
    var chip = $("preview-status");
    chip.textContent = label;
    if (kind) chip.dataset.state = kind;
    else delete chip.dataset.state;
  }

  function enableActions(enabled) {
    ["btn-download-png", "btn-download-svg", "btn-copy", "btn-save"].forEach(function (id) {
      $(id).disabled = !enabled;
    });
  }

  function markDirty() {
    if (!state.hasGenerated) return;
    state.dirty = true;
    setStatus("Unsaved changes", "dirty");
  }

  function showFormErrors(errors) {
    document.querySelectorAll("#content-fields .field").forEach(function (field) {
      var key = field.getAttribute("data-field");
      var message = errors && errors[key] ? errors[key] : "";
      var errorEl = field.querySelector(".field-error");
      var control = field.querySelector("input, textarea, select");
      field.classList.toggle("has-error", Boolean(message));
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = !message;
      }
      if (control) {
        if (message) control.setAttribute("aria-invalid", "true");
        else control.removeAttribute("aria-invalid");
      }
    });
  }

  function setFormAlert(message) {
    var alert = $("form-alert");
    alert.textContent = "";
    if (!message) {
      alert.hidden = true;
      return;
    }
    alert.appendChild(iconNode("i-alert"));
    var text = document.createElement("span");
    text.textContent = message;
    alert.appendChild(text);
    alert.hidden = false;
  }

  function readFormFields() {
    var values = {};
    document.querySelectorAll("#content-fields [data-key]").forEach(function (control) {
      values[control.dataset.key] = control.value;
    });
    return values;
  }

  function filename(extension) {
    return "qr-studio-" + state.type + "-" + Date.now() + "." + extension;
  }

  /* ------------------------- Theme, nav, hero ------------------------- */
  function initNavigation() {
    var toggle = $("nav-toggle");
    var nav = $("primary-nav");

    toggle.addEventListener("click", function () {
      var open = !nav.classList.contains("is-open");
      nav.classList.toggle("is-open", open);
      document.body.setAttribute("data-nav-open", String(open));
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        nav.classList.remove("is-open");
        document.body.setAttribute("data-nav-open", "false");
        toggle.setAttribute("aria-expanded", "false");
      }
    });

    var links = Array.prototype.slice.call(nav.querySelectorAll(".nav-link"));
    var sections = ["home", "generator", "history", "about"]
      .map(function (id) { return $(id); }).filter(Boolean);

    function setActive(id) {
      links.forEach(function (link) {
        var active = link.getAttribute("href") === "#" + id;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    }

    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(function (entries) {
        var visible = entries.filter(function (entry) { return entry.isIntersecting; })
          .sort(function (a, b) { return b.intersectionRatio - a.intersectionRatio; })[0];
        if (visible) setActive(visible.target.id);
      }, { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.2, 0.6] });
      sections.forEach(function (section) { observer.observe(section); });
    }
  }

  function buildHeroArt() {
    var host = $("hero-qr-art");
    if (!host) return;
    var n = 21;
    var cell = 1;
    var quiet = 1.5;
    var total = n + quiet * 2;
    var parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" role="img" aria-label="Decorative QR illustration">'];
    parts.push('<rect width="' + total + '" height="' + total + '" rx="1.6" fill="#FFFFFF"/>');

    function hash(x, y) {
      var v = Math.imul(x + 11, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(x * y + 3, 1274126177);
      v = Math.imul(v ^ (v >>> 13), 1274126177);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
    }

    function isFinder(x, y) {
      return (x < 7 && y < 7) || (x > n - 8 && y < 7) || (x < 7 && y > n - 8);
    }

    function isCenter(x, y) {
      return x >= 7 && x <= 13 && y >= 7 && y <= 13;
    }

    for (var y = 0; y < n; y += 1) {
      for (var x = 0; x < n; x += 1) {
        if (isFinder(x, y) || isCenter(x, y)) continue;
        if (hash(x, y) > 0.52) {
          var teal = hash(y, x) > 0.62;
          parts.push('<rect x="' + (x + quiet) + '" y="' + (y + quiet) + '" width="' + cell +
            '" height="' + cell + '" rx="0.17" fill="' + (teal ? "#0D9488" : "#0B1F33") + '"/>');
        }
      }
    }

    [[0, 0], [n - 7, 0], [0, n - 7]].forEach(function (origin) {
      var ox = origin[0] + quiet;
      var oy = origin[1] + quiet;
      parts.push('<rect x="' + ox + '" y="' + oy + '" width="7" height="7" rx="1.35" fill="#0B1F33"/>');
      parts.push('<rect x="' + (ox + 1) + '" y="' + (oy + 1) + '" width="5" height="5" rx="1" fill="#FFFFFF"/>');
      parts.push('<rect x="' + (ox + 2) + '" y="' + (oy + 2) + '" width="3" height="3" rx="0.7" fill="#0D9488"/>');
    });

    parts.push('<rect x="' + (7 + quiet) + '" y="' + (7 + quiet) + '" width="7" height="7" rx="1.8" fill="#FFFFFF"/>');
    parts.push('<circle cx="' + (10.5 + quiet) + '" cy="' + (10.5 + quiet) + '" r="2.8" fill="#0D9488"/>');
    parts.push('<text x="' + (10.5 + quiet) + '" y="' + (11.8 + quiet) + '" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="3.4" font-weight="800" text-anchor="middle">Q</text>');
    parts.push("</svg>");
    host.innerHTML = parts.join("");
  }

  /* ------------------------- Content panel ------------------------- */
  function switchType(type) {
    if (!window.QRGenerator.TYPES[type]) return;
    state.type = type;
    document.querySelectorAll(".type-tab").forEach(function (tab) {
      var active = tab.dataset.type === type;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    window.QRGenerator.renderForm(type, state.fields, $("content-fields"));
    showFormErrors({});
    setFormAlert("");
    markDirty();
  }

  function generate() {
    var fields = readFormFields();
    state.fields = fields;
    var result = window.QRGenerator.buildPayload(state.type, fields);
    showFormErrors(result.fieldErrors);

    if (!result.ok) {
      setFormAlert(result.message || "Please check your inputs.");
      setStatus("Needs input", "error");
      toast(result.message || "Please check your inputs.", "error");
      var firstInvalid = $("content-fields").querySelector(".has-error input, .has-error textarea, .has-error select");
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setFormAlert("");
    state.current = { type: state.type, fields: fields, data: result.data };
    state.hasGenerated = true;
    state.dirty = false;
    renderPreview();
    toast("QR code generated and ready to export.", "success");
  }

  function resetContent() {
    state.fields = window.QRGenerator.getDefaultFields(state.type);
    window.QRGenerator.renderForm(state.type, state.fields, $("content-fields"));
    showFormErrors({});
    setFormAlert("");
    markDirty();
    toast("Content fields cleared.", "info");
  }

  /* ------------------------- Preview ------------------------- */
  function renderPreview() {
    if (!state.current || !state.current.data) return;
    var token = ++state.renderToken;
    var loader = $("preview-loader");
    var empty = $("preview-empty");
    var image = $("preview-image");

    loader.hidden = false;
    setStatus("Rendering", "");

    window.QRGenerator.render({
      type: state.current.type,
      fields: state.current.fields,
      data: state.current.data,
      style: state.style
    }).then(function (result) {
      if (token !== state.renderToken) return;
      state.preview = result;
      image.src = result.previewUrl;
      image.hidden = false;
      empty.hidden = true;
      loader.hidden = true;
      $("preview-stage").classList.add("has-qr");
      $("preview-info").hidden = false;
      $("preview-meta-type").textContent = window.QRGenerator.TYPES[state.current.type].label;
      $("preview-meta-content").textContent = state.current.data;
      $("preview-meta-content").title = state.current.data;
      $("preview-meta-ec").textContent = result.style.ec + " — " +
        { L: "Low", M: "Medium", Q: "Quartile", H: "High" }[result.style.ec];
      enableActions(true);
      setStatus(state.dirty ? "Unsaved changes" : "Ready", state.dirty ? "dirty" : "ready");
    }).catch(function (error) {
      if (token !== state.renderToken) return;
      loader.hidden = true;
      setStatus("Error", "error");
      toast(error && error.message ? error.message : "QR rendering failed.", "error");
    });
  }

  function download(format) {
    if (!state.current) return;
    var button = $(format === "png" ? "btn-download-png" : "btn-download-svg");
    button.disabled = true;
    window.QRGenerator.exportBlob({
      type: state.current.type,
      fields: state.current.fields,
      data: state.current.data,
      style: state.style
    }, format).then(function (blob) {
      window.QRGenerator.downloadBlob(blob, filename(format));
      toast(format.toUpperCase() + " downloaded.", "success");
    }).catch(function (error) {
      toast(error && error.message ? error.message : "Export failed.", "error");
    }).then(function () { button.disabled = false; });
  }

  function copyContent() {
    if (!state.current) return;
    window.QRGenerator.copyText(state.current.data).then(function () {
      toast("QR content copied to clipboard.", "success");
    }).catch(function () {
      toast("Copy failed. Select the content and copy manually.", "error");
    });
  }

  /* ------------------------- Customization ------------------------- */
  function bindColorPair(colorId, hexId, apply) {
    var color = $(colorId);
    var hex = $(hexId);
    color.addEventListener("input", function () {
      hex.value = color.value.toUpperCase();
      apply(color.value.toUpperCase());
    });
    hex.addEventListener("input", function () {
      var value = hex.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(value)) {
        color.value = value;
        apply(value.toUpperCase());
      }
    });
    hex.addEventListener("blur", function () {
      hex.value = color.value.toUpperCase();
    });
  }

  function ensureScannableEc() {
    var needsHigh = state.style.pattern === "dots" || Boolean(state.style.logoData);
    if (!needsHigh || state.style.ec === "H") return;
    state.style.ec = "H";
    $("ec-level").value = "H";
    toast("Error correction raised to High for reliable scanning.", "info");
  }

  function markPreset(fg, bg) {
    document.querySelectorAll(".swatch").forEach(function (swatch) {
      var active = swatch.dataset.fg === fg.toUpperCase() && swatch.dataset.bg === bg.toUpperCase();
      swatch.classList.toggle("active", active);
      swatch.setAttribute("aria-pressed", String(active));
    });
  }

  function markPattern(pattern) {
    document.querySelectorAll("#pattern-group .segment").forEach(function (button) {
      var active = button.dataset.pattern === pattern;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function markSize(size) {
    document.querySelectorAll("#size-group .segment").forEach(function (button) {
      var active = Number(button.dataset.size) === Number(size);
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function syncControlsFromStyle() {
    var s = state.style;
    $("fg-color").value = s.fg;
    $("fg-hex").value = s.fg;
    $("bg-color").value = s.bg;
    $("bg-hex").value = s.bg;
    $("ec-level").value = s.ec;
    markPreset(s.fg, s.bg);
    markPattern(s.pattern);
    markSize(s.size);

    $("frame-enabled").checked = s.frame.enabled;
    $("frame-style").value = s.frame.style;
    $("frame-color").value = s.frame.color;
    $("frame-hex").value = s.frame.color;
    $("frame-label").value = s.frame.label;
    $("label-color").value = s.frame.labelColor;
    $("label-hex").value = s.frame.labelColor;
    $("frame-controls").hidden = !s.frame.enabled;
    document.querySelectorAll("#label-presets .chip").forEach(function (chip) {
      chip.classList.toggle("active", chip.dataset.label === s.frame.label);
    });

    updateLogoUI();
  }

  function updateLogoUI() {
    var hasLogo = Boolean(state.style.logoData);
    $("logo-dropzone").hidden = hasLogo;
    $("logo-preview-row").hidden = !hasLogo;
    if (hasLogo) {
      $("logo-preview-img").src = state.style.logoData;
      $("logo-name").textContent = state.style.logoName || "logo";
    }
  }

  function randomId(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function handleLogo(file) {
    var error = $("logo-error");
    error.hidden = true;
    C.readLogoFile(file).then(function (result) {
      // The working logo has one stable key; history gets its own copy when saved.
      return window.QRStorage.putLogo(window.QRStorage.currentLogoKey, result.dataUrl).then(function () {
        state.style.logoId = null;
        state.style.logoData = result.dataUrl;
        state.style.logoName = result.name;
        ensureScannableEc();
        updateLogoUI();
        renderPreview();
        toast("Logo added to your QR code.", "success");
      });
    }).catch(function (err) {
      error.textContent = err && err.message ? err.message : "Could not load that logo.";
      error.hidden = false;
      toast(error.textContent, "error");
    });
  }

  function removeLogo() {
    window.QRStorage.deleteLogo(window.QRStorage.currentLogoKey);
    state.style.logoId = null;
    state.style.logoData = null;
    state.style.logoName = null;
    $("logo-input").value = "";
    $("logo-error").hidden = true;
    updateLogoUI();
    renderPreview();
    toast("Logo removed.", "info");
  }

  function resetStyle() {
    state.style = C.clone(C.DEFAULTS);
    window.QRStorage.deleteLogo(window.QRStorage.currentLogoKey);
    $("logo-input").value = "";
    syncControlsFromStyle();
    renderPreview();
    toast("Style reset to defaults.", "info");
  }

  function initCustomization() {
    var swatches = $("preset-swatches");
    C.PRESETS.forEach(function (preset) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "swatch";
      button.dataset.fg = preset.fg.toUpperCase();
      button.dataset.bg = preset.bg.toUpperCase();
      button.style.background = "linear-gradient(135deg, " + preset.fg + " 0 50%, " + preset.bg + " 50% 100%)";
      button.title = preset.name + " — " + preset.fg + " on " + preset.bg;
      button.setAttribute("aria-label", "Apply " + preset.name + " color preset");
      button.setAttribute("aria-pressed", "false");
      swatches.appendChild(button);
    });

    swatches.addEventListener("click", function (event) {
      var button = event.target.closest(".swatch");
      if (!button) return;
      state.style.fg = button.dataset.fg;
      state.style.bg = button.dataset.bg;
      $("fg-color").value = state.style.fg;
      $("fg-hex").value = state.style.fg;
      $("bg-color").value = state.style.bg;
      $("bg-hex").value = state.style.bg;
      markPreset(state.style.fg, state.style.bg);
      renderPreview();
    });

    bindColorPair("fg-color", "fg-hex", function (value) {
      state.style.fg = value;
      markPreset(state.style.fg, state.style.bg);
      renderPreview();
    });
    bindColorPair("bg-color", "bg-hex", function (value) {
      state.style.bg = value;
      markPreset(state.style.fg, state.style.bg);
      renderPreview();
    });
    bindColorPair("frame-color", "frame-hex", function (value) {
      state.style.frame.color = value;
      renderPreview();
    });
    bindColorPair("label-color", "label-hex", function (value) {
      state.style.frame.labelColor = value;
      renderPreview();
    });

    $("pattern-group").addEventListener("click", function (event) {
      var button = event.target.closest("[data-pattern]");
      if (!button) return;
      state.style.pattern = button.dataset.pattern;
      markPattern(state.style.pattern);
      ensureScannableEc();
      renderPreview();
    });

    $("size-group").addEventListener("click", function (event) {
      var button = event.target.closest("[data-size]");
      if (!button) return;
      state.style.size = Number(button.dataset.size);
      markSize(state.style.size);
      renderPreview();
    });

    $("ec-level").addEventListener("change", function () {
      state.style.ec = $("ec-level").value;
      ensureScannableEc();
      renderPreview();
    });

    $("frame-enabled").addEventListener("change", function () {
      state.style.frame.enabled = $("frame-enabled").checked;
      $("frame-controls").hidden = !state.style.frame.enabled;
      renderPreview();
    });

    $("frame-style").addEventListener("change", function () {
      state.style.frame.style = $("frame-style").value;
      renderPreview();
    });

    $("label-presets").addEventListener("click", function (event) {
      var chip = event.target.closest("[data-label]");
      if (!chip) return;
      $("frame-label").value = chip.dataset.label;
      state.style.frame.label = chip.dataset.label;
      document.querySelectorAll("#label-presets .chip").forEach(function (item) {
        item.classList.toggle("active", item === chip);
      });
      renderPreview();
    });

    $("frame-label").addEventListener("input", function () {
      var value = $("frame-label").value.slice(0, 28);
      state.style.frame.label = value;
      document.querySelectorAll("#label-presets .chip").forEach(function (item) {
        item.classList.toggle("active", item.dataset.label === value);
      });
      renderPreview();
    });

    var dropzone = $("logo-dropzone");
    var input = $("logo-input");
    dropzone.addEventListener("click", function () { input.click(); });
    dropzone.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        input.click();
      }
    });
    input.addEventListener("change", function () {
      if (input.files && input.files[0]) handleLogo(input.files[0]);
    });
    ["dragenter", "dragover"].forEach(function (eventName) {
      dropzone.addEventListener(eventName, function (event) {
        event.preventDefault();
        dropzone.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach(function (eventName) {
      dropzone.addEventListener(eventName, function (event) {
        event.preventDefault();
        dropzone.classList.remove("dragover");
      });
    });
    dropzone.addEventListener("drop", function (event) {
      var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) handleLogo(file);
    });
    $("btn-remove-logo").addEventListener("click", removeLogo);
    $("btn-reset-style").addEventListener("click", resetStyle);
  }

  /* ------------------------- History ------------------------- */
  function historyOptions() {
    return {
      container: $("history-grid"),
      empty: $("history-empty"),
      count: $("history-count"),
      toast: toast,
      onReuse: reuseRecord,
      onChange: function () {
        window.QRHistory.render(historyOptions());
      }
    };
  }

  function saveToHistory() {
    if (!state.current) {
      toast("Generate a QR code before saving it.", "error");
      return;
    }
    var style = C.normalizeStyle(state.style);
    style.logoData = null;

    // Store the active logo under its own compact history key.
    if (state.style.logoData && !style.logoId) {
      var historyLogoId = randomId("logo");
      window.QRStorage.putLogo(historyLogoId, state.style.logoData);
      style.logoId = historyLogoId;
    }

    var record = {
      id: randomId("qr"),
      createdAt: Date.now(),
      type: state.current.type,
      fields: state.current.fields,
      data: state.current.data,
      style: style
    };
    if (!window.QRHistory.save(record)) {
      toast("History is full (30 items). Remove one to save another.", "error");
      return;
    }
    window.QRHistory.render(historyOptions());
    toast("Saved to history.", "success");
  }

  function reuseRecord(config) {
    state.type = window.QRGenerator.TYPES[config.type] ? config.type : "url";
    state.fields = Object.assign(window.QRGenerator.getDefaultFields(state.type), config.fields || {});
    switchType(state.type);
    state.style = C.normalizeStyle(config.style);
    ensureScannableEc();
    // Keep the history copy intact; the editor gets its own working copy.
    state.style.logoId = null;
    if (state.style.logoData) window.QRStorage.putLogo(window.QRStorage.currentLogoKey, state.style.logoData);
    else window.QRStorage.deleteLogo(window.QRStorage.currentLogoKey);
    state.current = { type: state.type, fields: state.fields, data: config.data };
    state.hasGenerated = true;
    state.dirty = false;
    syncControlsFromStyle();
    renderPreview();
    $("generator").scrollIntoView({ behavior: "smooth", block: "start" });
    toast("QR code loaded into the generator.", "success");
  }

  function initHistory() {
    $("btn-save").addEventListener("click", saveToHistory);
    window.QRHistory.render(historyOptions());

    var modal = $("confirm-modal");
    var previousFocus = null;

    function closeModal() {
      modal.hidden = true;
      if (previousFocus && previousFocus.focus) previousFocus.focus();
    }

    $("btn-clear-history").addEventListener("click", function () {
      if (!window.QRHistory.load().length) {
        toast("History is already empty.", "info");
        return;
      }
      previousFocus = document.activeElement;
      modal.hidden = false;
      $("confirm-cancel").focus();
    });
    $("confirm-cancel").addEventListener("click", closeModal);
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });
    document.addEventListener("keydown", function (event) {
      if (!modal.hidden && event.key === "Escape") closeModal();
    });
    $("confirm-accept").addEventListener("click", function () {
      var count = window.QRHistory.clearRecords();
      closeModal();
      window.QRHistory.render(historyOptions());
      toast(count + (count === 1 ? " QR code" : " QR codes") + " removed from history.", "success");
    });
  }

  /* ------------------------- Boot ------------------------- */
  function init() {
    window.QRTheme.init();

    $("copyright-year").textContent = String(new Date().getFullYear());
    buildHeroArt();
    initNavigation();

    state.fields = window.QRGenerator.getDefaultFields(state.type);
    window.QRGenerator.renderForm(state.type, state.fields, $("content-fields"));

    document.querySelectorAll(".type-tab").forEach(function (tab) {
      tab.addEventListener("click", function () { switchType(tab.dataset.type); });
    });
    $("content-form").addEventListener("submit", function (event) {
      event.preventDefault();
      generate();
    });
    $("content-fields").addEventListener("input", markDirty);
    $("content-fields").addEventListener("change", markDirty);
    $("btn-reset").addEventListener("click", resetContent);

    $("btn-download-png").addEventListener("click", function () { download("png"); });
    $("btn-download-svg").addEventListener("click", function () { download("svg"); });
    $("btn-copy").addEventListener("click", copyContent);

    initCustomization();
    syncControlsFromStyle();
    initHistory();

    // Restore the working logo across refreshes (stored in IndexedDB).
    window.QRStorage.getLogo(window.QRStorage.currentLogoKey).then(function (dataUrl) {
      if (!dataUrl || state.style.logoData) return;
      state.style.logoData = dataUrl;
      state.style.logoName = "Restored logo";
      ensureScannableEc();
      syncControlsFromStyle();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
