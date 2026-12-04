/* Offline-Betrieb: App-Dateien zwischenspeichern. API-Aufrufe (Claude, Microsoft) laufen nie über den Cache. */
var CACHE = "todo-v2";
var ASSETS = ["./", "./index.html", "./style.css", "./manifest.webmanifest", "./auth.html",
              "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
              "./js/app.js", "./js/datum.js", "./js/parser.js", "./js/planer.js", "./js/ki.js", "./js/outlook.js", "./js/ics.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
    .then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  var eigene = url.origin === location.origin;
  var bibliothek = url.hostname === "esm.sh";
  if (!eigene && !bibliothek) return;

  // Eigene Dateien: erst Netz (damit Updates sofort da sind), offline aus dem Cache.
  // Bibliotheken von esm.sh ändern sich nie (feste Version): erst Cache.
  if (eigene) {
    e.respondWith(fetch(e.request).then(function (res) {
      var kopie = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, kopie); });
      return res;
    }).catch(function () {
      return caches.match(e.request).then(function (hit) { return hit || caches.match("./index.html"); });
    }));
  } else {
    e.respondWith(caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        var kopie = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, kopie); });
        return res;
      });
    }));
  }
});
