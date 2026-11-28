/* =========================================================
   storage.js — LocalStorage + IndexedDB helpers
   No framework, no dependencies.
   ========================================================= */
(function () {
  "use strict";

  var PREFIX = "qrstudio.";
  var DB_NAME = "qrstudio-logos";
  var DB_VERSION = 1;
  var STORE_NAME = "logos";
  var dbPromise = null;

  function getJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(PREFIX + key);
      if (raw === null || raw === undefined) return fallback;
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function setJSON(key, value) {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function remove(key) {
    try {
      window.localStorage.removeItem(PREFIX + key);
      return true;
    } catch (error) {
      return false;
    }
  }

  function openDatabase() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function (resolve) {
      if (!("indexedDB" in window)) {
        resolve(null);
        return;
      }

      var request;
      try {
        request = window.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        resolve(null);
        return;
      }

      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = function () {
        resolve(request.result);
      };
      request.onerror = function () {
        resolve(null);
      };
      request.onblocked = function () {
        resolve(null);
      };
    });

    return dbPromise;
  }

  function withStore(mode, operation) {
    return openDatabase().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        var tx;
        try {
          tx = db.transaction(STORE_NAME, mode);
        } catch (error) {
          resolve(null);
          return;
        }
        var store = tx.objectStore(STORE_NAME);
        var result = null;

        try {
          result = operation(store);
        } catch (error) {
          resolve(null);
          return;
        }

        tx.oncomplete = function () { resolve(result === undefined ? null : result); };
        tx.onerror = function () { resolve(null); };
        tx.onabort = function () { resolve(null); };
      });
    });
  }

  function putLogo(id, dataUrl) {
    if (!id || typeof dataUrl !== "string") return Promise.resolve(false);
    return withStore("readwrite", function (store) {
      store.put(dataUrl, id);
      return true;
    }).then(function (ok) { return ok === true; });
  }

  function getLogo(id) {
    if (!id) return Promise.resolve(null);
    return withStore("readonly", function (store) {
      var request = store.get(id);
      request.onsuccess = function () {
        // The outer transaction resolves before this runs in some browsers,
        // so the value is captured through a request-level promise below.
      };
      return request;
    }).then(function (request) {
      if (!request || !request.result) return null;
      return typeof request.result === "string" ? request.result : null;
    });
  }

  function deleteLogo(id) {
    if (!id) return Promise.resolve(false);
    return withStore("readwrite", function (store) {
      store.delete(id);
      return true;
    }).then(function (ok) { return ok === true; });
  }

  function deleteLogos(ids) {
    if (!Array.isArray(ids) || !ids.length) return Promise.resolve(false);
    return withStore("readwrite", function (store) {
      ids.forEach(function (id) { if (id) store.delete(id); });
      return true;
    }).then(function (ok) { return ok === true; });
  }

  window.QRStorage = {
    getJSON: getJSON,
    setJSON: setJSON,
    remove: remove,
    putLogo: putLogo,
    getLogo: getLogo,
    deleteLogo: deleteLogo,
    deleteLogos: deleteLogos,
    currentLogoKey: "__current__"
  };
})();
