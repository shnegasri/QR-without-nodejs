/* =========================================================
   qr-customization.js — style defaults, frame composition,
   safe SVG logo handling and export rendering helpers.
   ========================================================= */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  var DEFAULTS = {
    fg: "#0B1F33",
    bg: "#FFFFFF",
    pattern: "square",
    size: 512,
    ec: "M",
    logoId: null,
    logoData: null,
    logoName: null,
    frame: {
      enabled: false,
      style: "card",
      color: "#0B1F33",
      label: "VISIT WEBSITE",
      labelColor: "#FFFFFF"
    }
  };

  var PRESETS = [
    { name: "Classic navy", fg: "#0B1F33", bg: "#FFFFFF" },
    { name: "Teal mist", fg: "#0D9488", bg: "#E6FFFB" },
    { name: "Midnight", fg: "#E6FFFB", bg: "#0B1F33" },
    { name: "Graphite", fg: "#1E293B", bg: "#F1F5F9" },
    { name: "Ocean", fg: "#0F766E", bg: "#F0FDFA" },
    { name: "Rose", fg: "#9F1239", bg: "#FFF1F2" }
  ];

  var FRAME_LABELS = ["SCAN ME", "VISIT WEBSITE", "CONTACT US", "CONNECT WITH US"];

  function isHex(value) {
    return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
  }

  function normalizeHex(value, fallback) {
    return isHex(value) ? value.toUpperCase() : fallback;
  }

  function normalizeStyle(raw) {
    var s = raw && typeof raw === "object" ? raw : {};
    var f = s.frame && typeof s.frame === "object" ? s.frame : {};
    var pattern = ["square", "rounded", "dots"].indexOf(s.pattern) !== -1 ? s.pattern : DEFAULTS.pattern;
    var size = [256, 512, 1024].indexOf(Number(s.size)) !== -1 ? Number(s.size) : DEFAULTS.size;
    var ec = ["L", "M", "Q", "H"].indexOf(s.ec) !== -1 ? s.ec : DEFAULTS.ec;
    var frameStyle = ["card", "banner", "outline", "ribbon"].indexOf(f.style) !== -1 ? f.style : DEFAULTS.frame.style;

    return {
      fg: normalizeHex(s.fg, DEFAULTS.fg),
      bg: normalizeHex(s.bg, DEFAULTS.bg),
      pattern: pattern,
      size: size,
      ec: ec,
      logoId: typeof s.logoId === "string" && s.logoId ? s.logoId : null,
      logoData: typeof s.logoData === "string" && s.logoData.indexOf("data:image/") === 0 ? s.logoData : null,
      logoName: typeof s.logoName === "string" ? s.logoName.slice(0, 120) : null,
      frame: {
        enabled: f.enabled === true,
        style: frameStyle,
        color: normalizeHex(f.color, DEFAULTS.frame.color),
        label: typeof f.label === "string" ? f.label.slice(0, 28) : DEFAULTS.frame.label,
        labelColor: normalizeHex(f.labelColor, DEFAULTS.frame.labelColor)
      }
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /* ------------------------- Frame layout ------------------------- */

  function buildLayout(size, style) {
    var frame = style.frame;
    var s = size || style.size || 512;

    if (!frame.enabled) {
      return {
        width: s, height: s, qrX: 0, qrY: 0, qrSize: s,
        background: null, bands: [], label: null,
        stroke: null
      };
    }

    var pad = Math.max(20, Math.round(s * 0.055));
    var labelSize = Math.max(15, Math.round(s * 0.045));
    var bandH = Math.max(42, Math.round(s * 0.11));
    var radius = Math.max(12, Math.round(s * 0.045));
    var label = {
      text: (frame.label || "SCAN ME").trim() || "SCAN ME",
      size: labelSize,
      fill: frame.labelColor,
      weight: 800
    };
    var layout;

    switch (frame.style) {
      case "banner":
        layout = {
          width: s + 2 * pad,
          height: s + 2 * pad + bandH,
          qrX: pad, qrY: pad + bandH, qrSize: s,
          background: { fill: frame.color, radius: radius },
          bands: [], stroke: null,
          label: Object.assign({}, label, { x: (s + 2 * pad) / 2, y: pad + bandH * 0.68 })
        };
        break;

      case "outline": {
        var outer = Math.round(pad * 1.25);
        var w = s + 2 * outer;
        layout = {
          width: w,
          height: s + 2 * outer + bandH,
          qrX: outer, qrY: outer, qrSize: s,
          background: { fill: style.bg, radius: radius },
          bands: [],
          stroke: { color: frame.color, width: Math.max(3, Math.round(s * 0.012)) },
          label: Object.assign({}, label, {
            x: w / 2,
            y: outer + s + outer + bandH * 0.7,
            fill: frame.color
          })
        };
        break;
      }

      case "ribbon": {
        var bandHeight = Math.round(bandH * 0.88);
        var rw = s + 2 * pad;
        var bandY = Math.round(pad * 0.4);
        layout = {
          width: rw,
          height: s + 2 * pad + bandHeight,
          qrX: pad, qrY: bandY + bandHeight + Math.round(pad * 0.4), qrSize: s,
          background: { fill: style.bg, radius: Math.round(radius * 0.7) },
          bands: [{
            x: Math.round(pad * 0.5), y: bandY,
            w: rw - pad, h: bandHeight,
            fill: frame.color, radius: Math.round(bandHeight * 0.28)
          }],
          stroke: null,
          label: Object.assign({}, label, {
            x: rw / 2,
            y: bandY + bandHeight * 0.7
          })
        };
        break;
      }

      case "card":
      default: {
        var cw = s + 2 * pad;
        layout = {
          width: cw,
          height: s + 2 * pad + bandH,
          qrX: pad, qrY: pad, qrSize: s,
          background: { fill: frame.color, radius: radius },
          bands: [],
          stroke: null,
          label: Object.assign({}, label, {
            x: cw / 2,
            y: pad + s + pad + bandH * 0.7
          })
        };
      }
    }

    return layout;
  }

  function escapeXml(value) {
    return String(value).replace(/[<>&"']/g, function (ch) {
      return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[ch];
    });
  }

  function rectMarkup(rect, extra) {
    if (!rect) return "";
    return '<rect x="' + rect.x + '" y="' + rect.y + '" width="' + rect.w + '" height="' + rect.h +
      '" rx="' + (rect.radius || 0) + '" fill="' + escapeXml(rect.fill || "none") + '"' + (extra || "") + '/>';
  }

  function composeSvg(qrSvgText, layout, qrSize) {
    var inner = String(qrSvgText || "").replace(/<\?xml[^>]*\?>/gi, "").trim();
    var href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(inner);
    var parts = [
      '<svg xmlns="' + SVG_NS + '" width="' + layout.width + '" height="' + layout.height +
      '" viewBox="0 0 ' + layout.width + ' ' + layout.height + '">'
    ];

    if (layout.background) {
      var stroke = layout.stroke
        ? ' stroke="' + escapeXml(layout.stroke.color) + '" stroke-width="' + layout.stroke.width + '"'
        : "";
      parts.push(rectMarkup({
        x: 0, y: 0, w: layout.width, h: layout.height,
        radius: layout.background.radius, fill: layout.background.fill
      }, stroke));
    }

    (layout.bands || []).forEach(function (band) { parts.push(rectMarkup(band)); });

    parts.push('<image x="' + layout.qrX + '" y="' + layout.qrY + '" width="' + (qrSize || layout.qrSize) +
      '" height="' + (qrSize || layout.qrSize) + '" href="' + href + '" preserveAspectRatio="xMidYMid meet"/>');

    if (layout.label) {
      parts.push('<text x="' + layout.label.x + '" y="' + layout.label.y + '" fill="' + escapeXml(layout.label.fill) +
        '" font-family="Arial, Helvetica, sans-serif" font-size="' + layout.label.size +
        '" font-weight="' + layout.label.weight + '" text-anchor="middle" letter-spacing="1.2">' +
        escapeXml(layout.label.text) + "</text>");
    }

    parts.push("</svg>");
    return parts.join("");
  }

  function svgToDataUri(svgText) {
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText);
  }

  function blobToImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode the QR image."));
      };
      img.src = url;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var radius = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function composePng(qrPngBlob, layout, qrSize, scale) {
    var factor = scale && scale > 0 ? scale : 1;
    return blobToImage(qrPngBlob).then(function (img) {
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(layout.width * factor);
      canvas.height = Math.round(layout.height * factor);
      var ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is not available in this browser.");
      ctx.scale(factor, factor);

      if (layout.background) {
        roundRectPath(ctx, 0, 0, layout.width, layout.height, layout.background.radius);
        ctx.fillStyle = layout.background.fill;
        ctx.fill();
        if (layout.stroke) {
          ctx.lineWidth = layout.stroke.width;
          ctx.strokeStyle = layout.stroke.color;
          ctx.stroke();
        }
      }

      (layout.bands || []).forEach(function (band) {
        roundRectPath(ctx, band.x, band.y, band.w, band.h, band.radius || 0);
        ctx.fillStyle = band.fill;
        ctx.fill();
      });

      ctx.drawImage(img, layout.qrX, layout.qrY, qrSize || layout.qrSize, qrSize || layout.qrSize);

      if (layout.label) {
        ctx.fillStyle = layout.label.fill;
        ctx.font = layout.label.weight + " " + layout.label.size + "px Arial, Helvetica, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(layout.label.text, layout.label.x, layout.label.y, layout.width - 12);
      }

      return new Promise(function (resolve, reject) {
        try {
          canvas.toBlob(function (blob) {
            if (blob) resolve(blob);
            else reject(new Error("PNG export failed."));
          }, "image/png");
        } catch (error) {
          reject(error);
        }
      });
    });
  }

  /* ------------------------- Safe SVG logo upload ------------------------- */

  var TAGS = {
    svg: "svg", g: "g", path: "path", rect: "rect", circle: "circle", ellipse: "ellipse",
    line: "line", polyline: "polyline", polygon: "polygon", text: "text", tspan: "tspan",
    defs: "defs", lineargradient: "linearGradient", radialgradient: "radialGradient",
    stop: "stop", title: "title", desc: "desc", clippath: "clipPath", mask: "mask"
  };

  var ATTR_NAMES = {
    viewbox: "viewBox", gradientunits: "gradientUnits", gradienttransform: "gradientTransform",
    stopcolor: "stop-color", stopopacity: "stop-opacity", fillopacity: "fill-opacity",
    fillrule: "fill-rule", strokewidth: "stroke-width", strokelinecap: "stroke-linecap",
    strokelinejoin: "stroke-linejoin", strokeopacity: "stroke-opacity",
    clippath: "clip-path", cliprule: "clip-rule", fontfamily: "font-family",
    fontsize: "font-size", fontweight: "font-weight", textanchor: "text-anchor",
    dominantbaseline: "dominant-baseline", preserveaspectratio: "preserveAspectRatio",
    vectoreffect: "vector-effect"
  };

  var ALLOWED_ATTRS = {
    viewbox: 1, width: 1, height: 1, x: 1, y: 1, x1: 1, y1: 1, x2: 1, y2: 1,
    cx: 1, cy: 1, r: 1, rx: 1, ry: 1, d: 1, points: 1,
    fill: 1, fillopacity: 1, fillrule: 1, stroke: 1, strokewidth: 1,
    strokelinecap: 1, strokelinejoin: 1, strokeopacity: 1, opacity: 1,
    transform: 1, offset: 1, stopcolor: 1, stopopacity: 1,
    gradientunits: 1, gradienttransform: 1, fx: 1, fy: 1,
    fontfamily: 1, fontsize: 1, fontweight: 1, textanchor: 1,
    dominantbaseline: 1, preserveaspectratio: 1, clippath: 1, cliprule: 1,
    vectoreffect: 1, id: 1, xmlns: 1
  };

  var TEXT_TAGS = { text: 1, tspan: 1, title: 1, desc: 1 };

  function attrKey(name) {
    return name.toLowerCase().replace(/-/g, "");
  }

  function sanitizeAttribute(name, value) {
    var v = String(value);
    if (/javascript:|data:|url\s*\(|@import|expression\s*\(/i.test(v)) return null;
    if (v.length > 500) return null;
    var key = attrKey(name);
    if (key === "id" && !/^[A-Za-z0-9_-]{1,64}$/.test(v)) return null;
    if (key === "clippath") return null;
    var outputName = ATTR_NAMES[key] || name;
    return outputName + '="' + escapeXml(v) + '"';
  }

  function sanitizeSvg(source) {
    var text = String(source || "").trim();
    if (!text || text.length > 1024 * 1024) throw new Error("This SVG file is empty or too large.");

    var doc = new DOMParser().parseFromString(text, "image/svg+xml");
    if (!doc || doc.getElementsByTagName("parsererror").length || !doc.documentElement) {
      throw new Error("This SVG file could not be read.");
    }
    if (doc.documentElement.localName.toLowerCase() !== "svg") {
      throw new Error("The file is not a valid SVG image.");
    }

    var count = 0;
    function clean(node, depth) {
      if (!node || node.nodeType !== 1 || depth > 30 || count > 400) return "";
      var tag = TAGS[node.localName.toLowerCase()];
      if (!tag) return "";
      count += 1;

      var attrs = [];
      for (var i = 0; i < node.attributes.length; i += 1) {
        var attr = node.attributes[i];
        if (!ALLOWED_ATTRS[attrKey(attr.name)]) continue;
        var safe = sanitizeAttribute(attr.name, attr.value);
        if (safe) attrs.push(safe);
      }

      var inner = "";
      if (TEXT_TAGS[node.localName.toLowerCase()]) {
        inner = escapeXml((node.textContent || "").slice(0, 200));
      } else {
        for (var c = 0; c < node.childNodes.length; c += 1) {
          inner += clean(node.childNodes[c], depth + 1);
        }
      }

      return "<" + tag + (attrs.length ? " " + attrs.join(" ") : "") + ">" + inner + "</" + tag + ">";
    }

    var cleaned = clean(doc.documentElement, 0);
    if (!cleaned) throw new Error("This SVG contains no supported drawing elements.");

    // Guarantee a namespace and explicit dimensions so the logo renders in the QR.
    if (!/ xmlns=/.test(cleaned)) cleaned = cleaned.replace("<svg", '<svg xmlns="' + SVG_NS + '"');
    if (!/ width=/.test(cleaned)) cleaned = cleaned.replace("<svg", '<svg width="100" height="100"');
    if (!/ height=/.test(cleaned)) cleaned = cleaned.replace("<svg", '<svg height="100"');

    return svgToDataUri(cleaned);
  }

  function readFile(file, asText) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error("The file could not be read.")); };
      if (asText) reader.readAsText(file);
      else reader.readAsDataURL(file);
    });
  }

  function readLogoFile(file) {
    return Promise.resolve().then(function () {
      if (!file) throw new Error("Please choose an image file.");
      var name = String(file.name || "logo").toLowerCase();
      var type = String(file.type || "").toLowerCase();
      var isSvg = type === "image/svg+xml" || /\.svg$/.test(name);
      var isRaster = type === "image/png" || type === "image/jpeg" || /\.(png|jpe?g)$/.test(name);
      if (!isSvg && !isRaster) throw new Error("Use a PNG, JPG or SVG image.");
      if (file.size > 2 * 1024 * 1024) throw new Error("Logo must be smaller than 2 MB.");
      if (file.size === 0) throw new Error("That file is empty.");

      if (isSvg) {
        return readFile(file, true).then(function (text) {
          return { dataUrl: sanitizeSvg(text), name: file.name || "logo.svg" };
        });
      }
      return readFile(file, false).then(function (dataUrl) {
        return { dataUrl: dataUrl, name: file.name || "logo" };
      });
    });
  }

  window.QRCustomization = {
    DEFAULTS: DEFAULTS,
    PRESETS: PRESETS,
    FRAME_LABELS: FRAME_LABELS,
    normalizeStyle: normalizeStyle,
    clone: clone,
    buildLayout: buildLayout,
    composeSvg: composeSvg,
    composePng: composePng,
    svgToDataUri: svgToDataUri,
    blobToImage: blobToImage,
    sanitizeSvg: sanitizeSvg,
    readLogoFile: readLogoFile
  };
})();
