/* Хранилище V4: ключ glagol-proto-v4 + локальные вложения через IndexedDB. Ключ V3 только на чтение. */
(function () {
  var V4_KEY = "glagol-proto-v4";
  var V3_KEY = "glagol-demo-v1";
  var MAX_FILE_BYTES = 5 * 1024 * 1024;
  var model = window.Planerka.model;

  function blank() {
    return model.createSeed(model.moscowToday());
  }

  function applyCatalog(data) {
    var seed = blank();
    data.schemaVersion = 5;
    data.tasks = Array.isArray(data.tasks) ? data.tasks.map(model.normalizeTask) : [];
    data.meetings = Array.isArray(data.meetings) ? data.meetings.map(model.normalizeMeeting) : [];
    data.records = Array.isArray(data.records) ? data.records.map(model.normalizeRecord) : [];
    data.channels = Array.isArray(data.channels) && data.channels.length
      ? data.channels.map(model.normalizeChannel)
      : seed.channels;
    data.publications = Array.isArray(data.publications)
      ? data.publications.map(model.normalizePublication)
      : seed.publications;
    data.directionPassports = data.directionPassports && typeof data.directionPassports === "object"
      ? Object.assign({}, seed.directionPassports, data.directionPassports)
      : seed.directionPassports;
    return data;
  }

  function load() {
    try {
      var raw = localStorage.getItem(V4_KEY);
      if (!raw) return save(blank());
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object" || !Array.isArray(data.tasks)) return save(blank());
      return applyCatalog(data);
    } catch (error) {
      return save(blank());
    }
  }

  function save(data) {
    data.schemaVersion = 5;
    try {
      localStorage.setItem(V4_KEY, JSON.stringify(data));
    } catch (error) {
      window.alert("Браузер не разрешил сохранить данные. Изменения доступны до закрытия страницы.");
    }
    return data;
  }

  function readV3() {
    var raw = localStorage.getItem(V3_KEY);
    if (!raw) return { ok: false, reason: "empty" };
    try {
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") return { ok: false, reason: "invalid" };
      return {
        ok: true,
        tasks: Array.isArray(data.tasks) ? data.tasks.map(model.normalizeTask) : [],
        meetings: Array.isArray(data.meetings) ? data.meetings.map(model.normalizeMeeting) : [],
        records: Array.isArray(data.records) ? data.records.map(model.normalizeRecord) : []
      };
    } catch (error) {
      return { ok: false, reason: "invalid" };
    }
  }

  function mergeById(localList, incoming) {
    var map = {};
    localList.forEach(function (item) { map[item.id] = item; });
    incoming.forEach(function (item) {
      map[item.id] = Object.assign({}, map[item.id] || {}, item);
    });
    return Object.keys(map).map(function (id) { return map[id]; });
  }

  function importV3(current) {
    var incoming = readV3();
    if (!incoming.ok) return { data: current, incoming: incoming };
    var next = Object.assign({}, current);
    if (incoming.tasks.length) next.tasks = mergeById(current.tasks, incoming.tasks);
    if (incoming.meetings.length) next.meetings = mergeById(current.meetings, incoming.meetings);
    if (incoming.records.length) next.records = mergeById(current.records, incoming.records);
    save(next);
    return { data: next, incoming: incoming };
  }

  function exportJson(data) {
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "planerka-v4-" + model.moscowToday() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* Локальное хранилище вложений IndexedDB — бинарные файлы НЕ пишутся в localStorage. */
  var dbPromise = null;
  function openFilesDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB недоступен в этом браузере."));
        return;
      }
      var req = window.indexedDB.open("glagol-v4-files", 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains("blobs")) db.createObjectStore("blobs", { keyPath: "id" });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("Ошибка открытия IndexedDB.")); };
    });
    return dbPromise;
  }

  function putFile(file) {
    if (file.size > MAX_FILE_BYTES) {
      return Promise.reject(new Error("Файл превышает локальный лимит 5 МБ."));
    }
    var id = "att_" + model.uid();
    return openFilesDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("blobs", "readwrite");
        tx.objectStore("blobs").put({ id: id, blob: file, name: file.name, type: file.type, size: file.size });
        tx.oncomplete = function () {
          resolve({ id: id, name: file.name, type: file.type || "application/octet-stream", size: file.size, storedInIdb: true });
        };
        tx.onerror = function () { reject(tx.error || new Error("Не удалось сохранить файл локально.")); };
      });
    });
  }

  function getFile(id) {
    return openFilesDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("blobs", "readonly");
        var req = tx.objectStore("blobs").get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function removeFile(id) {
    return openFilesDb().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction("blobs", "readwrite");
        tx.objectStore("blobs").delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  window.Planerka.store = {
    V4_KEY: V4_KEY,
    V3_KEY: V3_KEY,
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    load: load,
    save: save,
    readV3: readV3,
    importV3: importV3,
    exportJson: exportJson
  };

  window.Planerka.files = {
    put: putFile,
    get: getFile,
    remove: removeFile,
    maxBytes: MAX_FILE_BYTES
  };
})();
