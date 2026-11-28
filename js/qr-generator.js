/* =========================================================
   qr-generator.js — QR types, validation, payload builders
   and qr-code-styling rendering / exports.
   ========================================================= */
(function () {
  "use strict";

  var CDN_SOURCES = [
    "https://cdn.jsdelivr.net/npm/qr-code-styling@1.6.0/lib/qr-code-styling.js",
    "https://unpkg.com/qr-code-styling@1.6.0/lib/qr-code-styling.js",
    "https://cdn.jsdelivr.net/npm/qr-code-styling@1.5.1/lib/qr-code-styling.js"
  ];

  var libraryPromise = null;

  function clean(value) {
    return String(value === null || value === undefined ? "" : value).trim();
  }

  function digitsFromPhone(raw) {
    var value = clean(raw);
    var plus = value.charAt(0) === "+" ? "+" : "";
    var digits = value.replace(/\D/g, "");
    return plus + digits;
  }

  function validPhone(raw) {
    var phone = digitsFromPhone(raw);
    var digits = phone.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15 ? phone : null;
  }

  function escapeWifi(value) {
    return clean(value).replace(/\\/g, "\\\\").replace(/;/g, "\\;")
      .replace(/,/g, "\\,").replace(/:/g, "\\:").replace(/"/g, '\\"');
  }

  var TYPES = {
    url: {
      label: "Website URL",
      icon: "i-link",
      fields: [{
        key: "url", label: "Website URL", type: "url", required: true,
        placeholder: "https://example.com",
        hint: "Add https:// if your link has no scheme — we'll handle it."
      }],
      build: function (fields) {
        var value = clean(fields.url);
        var errors = {};
        if (!value) {
          errors.url = "Enter a website URL.";
          return { ok: false, fieldErrors: errors, message: "Please enter a website URL." };
        }
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value)) value = "https://" + value;
        try {
          var parsed = new URL(value);
          if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("bad protocol");
          if (!parsed.hostname || (parsed.hostname.indexOf(".") === -1 && parsed.hostname !== "localhost")) {
            throw new Error("bad host");
          }
          var data = parsed.href;
          if (data.length > 2000) throw new Error("too long");
          return { ok: true, data: data, fieldErrors: errors };
        } catch (error) {
          errors.url = "Enter a valid web address, for example example.com";
          return { ok: false, fieldErrors: errors, message: "That doesn't look like a valid URL." };
        }
      }
    },

    text: {
      label: "Plain text",
      icon: "i-type",
      fields: [{
        key: "text", label: "Your text", type: "textarea", required: true,
        placeholder: "Type anything you want to encode…",
        hint: "Up to 2,000 characters. Static content — it cannot be edited later."
      }],
      build: function (fields) {
        var value = clean(fields.text);
        var errors = {};
        if (!value) {
          errors.text = "Enter some text.";
          return { ok: false, fieldErrors: errors, message: "Please enter some text." };
        }
        if (value.length > 2000) {
          errors.text = "Keep it under 2,000 characters.";
          return { ok: false, fieldErrors: errors, message: "The text is too long." };
        }
        return { ok: true, data: value, fieldErrors: errors };
      }
    },

    email: {
      label: "Email address",
      icon: "i-mail",
      fields: [
        { key: "email", label: "Email address", type: "email", required: true, placeholder: "hello@example.com" },
        { key: "subject", label: "Subject", type: "text", required: false, placeholder: "Let's connect" },
        { key: "message", label: "Message", type: "textarea", required: false, placeholder: "Optional message…" }
      ],
      build: function (fields) {
        var address = clean(fields.email);
        var subject = clean(fields.subject);
        var message = clean(fields.message);
        var errors = {};
        if (!address) errors.email = "Enter an email address.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address)) errors.email = "Enter a valid email address.";
        if (subject.length > 120) errors.subject = "Subject is too long (120 characters max).";
        if (message.length > 500) errors.message = "Message is too long (500 characters max).";
        if (Object.keys(errors).length) {
          return { ok: false, fieldErrors: errors, message: "Check the email details and try again." };
        }
        var data = "mailto:" + address;
        var params = [];
        if (subject) params.push("subject=" + encodeURIComponent(subject));
        if (message) params.push("body=" + encodeURIComponent(message));
        if (params.length) data += "?" + params.join("&");
        return { ok: true, data: data, fieldErrors: errors };
      }
    },

    phone: {
      label: "Phone number",
      icon: "i-phone",
      fields: [{
        key: "phone", label: "Phone number", type: "tel", required: true,
        placeholder: "+1 555 123 4567",
        hint: "Include your country code, for example +44 or +1."
      }],
      build: function (fields) {
        var phone = validPhone(fields.phone);
        if (!phone) {
          return {
            ok: false,
            fieldErrors: { phone: "Enter a valid phone number (7–15 digits)." },
            message: "Enter a valid phone number."
          };
        }
        return { ok: true, data: "tel:" + phone, fieldErrors: {} };
      }
    },

    wifi: {
      label: "Wi-Fi network",
      icon: "i-wifi",
      fields: [
        { key: "ssid", label: "Network name (SSID)", type: "text", required: true, placeholder: "My Home Network" },
        {
          key: "security", label: "Security type", type: "select", required: true,
          options: [{ value: "WPA", label: "WPA / WPA2 / WPA3" }, { value: "WEP", label: "WEP" }, { value: "nopass", label: "None" }]
        },
        {
          key: "password", label: "Password", type: "password", required: false,
          placeholder: "Network password",
          hint: "Skipped automatically when security is set to None."
        }
      ],
      build: function (fields) {
        var ssid = clean(fields.ssid);
        var security = clean(fields.security) || "WPA";
        var password = security === "nopass" ? "" : clean(fields.password);
        var errors = {};
        if (!ssid) errors.ssid = "Enter the network name.";
        else if (ssid.length > 32) errors.ssid = "Network name is too long (32 characters max).";
        if (["WPA", "WEP", "nopass"].indexOf(security) === -1) errors.security = "Choose a security type.";
        if (password.length > 63) errors.password = "Password is too long (63 characters max).";
        if (Object.keys(errors).length) {
          return { ok: false, fieldErrors: errors, message: "Check the Wi-Fi details and try again." };
        }
        var data = "WIFI:T:" + security + ";S:" + escapeWifi(ssid) + ";" +
          (password ? "P:" + escapeWifi(password) + ";" : "") + ";";
        return { ok: true, data: data, fieldErrors: {} };
      }
    },

    sms: {
      label: "SMS message",
      icon: "i-message",
      fields: [
        { key: "phone", label: "Phone number", type: "tel", required: true, placeholder: "+1 555 123 4567" },
        {
          key: "message", label: "Message", type: "textarea", required: true,
          placeholder: "Type your message…",
          hint: "Line breaks are converted to spaces for reliable scanning."
        }
      ],
      build: function (fields) {
        var phone = validPhone(fields.phone);
        var message = clean(fields.message);
        var errors = {};
        if (!phone) errors.phone = "Enter a valid phone number (7–15 digits).";
        if (!message) errors.message = "Enter a message.";
        else if (message.length > 500) errors.message = "Message is too long (500 characters max).";
        if (Object.keys(errors).length) {
          return { ok: false, fieldErrors: errors, message: "Check the SMS details and try again." };
        }
        return { ok: true, data: "SMSTO:" + phone + ":" + message.replace(/\s*\r?\n\s*/g, " "), fieldErrors: {} };
      }
    }
  };

  function getDefaultFields(type) {
    var config = TYPES[type] || TYPES.url;
    var values = {};
    config.fields.forEach(function (field) {
      values[field.key] = field.type === "select" ? (field.options[0] ? field.options[0].value : "") : "";
    });
    return values;
  }

  function buildPayload(type, fields) {
    var config = TYPES[type];
    if (!config) return { ok: false, data: "", fieldErrors: {}, message: "Unknown QR type." };
    var result = config.build(fields || {});
    result.data = result.ok ? result.data : "";
    return result;
  }

  function renderForm(type, values, container) {
    var config = TYPES[type] || TYPES.url;
    var source = values || {};
    container.textContent = "";

    config.fields.forEach(function (field) {
      var wrapper = document.createElement("div");
      wrapper.className = "field";
      wrapper.setAttribute("data-field", field.key);

      var label = document.createElement("label");
      label.className = "field-label";
      label.setAttribute("for", "field-" + field.key);
      label.textContent = field.label;
      if (field.required) {
        var star = document.createElement("span");
        star.className = "required";
        star.textContent = " *";
        label.appendChild(star);
      }

      var control;
      if (field.type === "textarea") {
        control = document.createElement("textarea");
        control.rows = 4;
      } else if (field.type === "select") {
        control = document.createElement("select");
        (field.options || []).forEach(function (option) {
          var el = document.createElement("option");
          el.value = option.value;
          el.textContent = option.label;
          control.appendChild(el);
        });
      } else {
        control = document.createElement("input");
        control.type = field.type;
        if (field.type === "url") control.inputMode = "url";
        if (field.type === "tel") control.inputMode = "tel";
        if (field.type === "email") control.inputMode = "email";
      }

      control.id = "field-" + field.key;
      control.name = field.key;
      control.dataset.key = field.key;
      control.placeholder = field.placeholder || "";
      control.value = source[field.key] === undefined || source[field.key] === null ? "" : String(source[field.key]);
      if (field.required) control.setAttribute("aria-required", "true");

      var hint = null;
      if (field.hint) {
        hint = document.createElement("small");
        hint.className = "field-hint";
        hint.id = "hint-" + field.key;
        hint.textContent = field.hint;
        control.setAttribute("aria-describedby", "hint-" + field.key);
      }

      var error = document.createElement("small");
      error.className = "field-error";
      error.id = "error-" + field.key;
      error.setAttribute("role", "alert");
      error.hidden = true;

      wrapper.appendChild(label);
      wrapper.appendChild(control);
      if (hint) wrapper.appendChild(hint);
      wrapper.appendChild(error);
      container.appendChild(wrapper);
    });
  }

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = url;
      script.async = true;
      script.onload = function () { resolve(url); };
      script.onerror = function () { reject(new Error("Could not load " + url)); };
      document.head.appendChild(script);
    });
  }

  function loadLibrary() {
    if (window.QRCodeStyling) return Promise.resolve(window.QRCodeStyling);
    if (libraryPromise) return libraryPromise;

    var chain = Promise.reject(new Error("No QR library source"));
    CDN_SOURCES.forEach(function (url) {
      chain = chain.catch(function () { return loadScript(url); });
    });

    libraryPromise = chain.then(function () {
      if (!window.QRCodeStyling) throw new Error("QR library did not initialise.");
      return window.QRCodeStyling;
    }).catch(function (error) {
      libraryPromise = null;
      throw new Error("The QR engine could not be loaded. Check your internet connection and try again.");
    });

    return libraryPromise;
  }

  function withTimeout(promise, ms, message) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        window.setTimeout(function () { reject(new Error(message)); }, ms);
      })
    ]);
  }

  function dotType(pattern) {
    // "classy" keeps the dotted look but scans reliably at every export size.
    return pattern === "dots" ? "classy" : pattern;
  }

  function cornerTypes(pattern) {
    if (pattern === "rounded" || pattern === "dots") return { square: "extra-rounded", dot: "dot" };
    return { square: "square", dot: "square" };
  }

  function createInstance(config) {
    var style = window.QRCustomization.normalizeStyle(config.style);
    var corners = cornerTypes(style.pattern);
    var options = {
      width: style.size,
      height: style.size,
      type: "svg",
      data: config.data,
      margin: 2,
      qrOptions: { errorCorrectionLevel: style.ec },
      dotsOptions: { type: dotType(style.pattern), color: style.fg },
      cornersSquareOptions: { type: corners.square, color: style.fg },
      cornersDotOptions: { type: corners.dot, color: style.fg },
      backgroundOptions: { color: style.bg, round: 0 },
      imageOptions: {
        imageSize: 0.28,
        margin: 2,
        crossOrigin: "anonymous",
        saveAsBlob: true,
        hideBackgroundDots: true
      }
    };
    if (style.logoData) options.image = style.logoData;
    return new window.QRCodeStyling(options);
  }

  function render(config) {
    return loadLibrary().then(function () {
      var style = window.QRCustomization.normalizeStyle(config.style);
      var instance = createInstance(config);
      return withTimeout(instance.getRawData("svg"), 20000, "QR rendering timed out. Try a different logo.").then(function (blob) {
        return blob.text ? blob.text() : new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onload = function () { resolve(reader.result); };
          reader.onerror = reject;
          reader.readAsText(blob);
        });
      }).then(function (qrSvg) {
        var layout = window.QRCustomization.buildLayout(style.size, style);
        var finalSvg = window.QRCustomization.composeSvg(qrSvg, layout, style.size);
        return {
          svg: finalSvg,
          qrSvg: qrSvg,
          layout: layout,
          previewUrl: window.QRCustomization.svgToDataUri(finalSvg),
          instance: instance,
          style: style
        };
      });
    });
  }

  function exportBlob(config, format) {
    return loadLibrary().then(function () {
      var style = window.QRCustomization.normalizeStyle(config.style);
      var instance = createInstance(config);
      var layout = window.QRCustomization.buildLayout(style.size, style);

      if (format === "svg") {
        return withTimeout(instance.getRawData("svg"), 20000, "SVG export timed out.").then(function (blob) {
          return blob.text ? blob.text() : new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = reject;
            reader.readAsText(blob);
          });
        }).then(function (qrSvg) {
          var finalSvg = window.QRCustomization.composeSvg(qrSvg, layout, style.size);
          return new Blob([finalSvg], { type: "image/svg+xml;charset=utf-8" });
        });
      }

      return withTimeout(instance.getRawData("png"), 20000, "PNG export timed out.").then(function (blob) {
        return window.QRCustomization.composePng(blob, layout, style.size, 1);
      });
    });
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        var ok = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (ok) resolve();
        else reject(new Error("Copy was blocked by the browser."));
      } catch (error) {
        document.body.removeChild(textarea);
        reject(error);
      }
    });
  }

  window.QRGenerator = {
    TYPES: TYPES,
    getDefaultFields: getDefaultFields,
    buildPayload: buildPayload,
    renderForm: renderForm,
    loadLibrary: loadLibrary,
    createInstance: createInstance,
    render: render,
    exportBlob: exportBlob,
    downloadBlob: downloadBlob,
    copyText: copyText
  };
})();
