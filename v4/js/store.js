/* Снимок V4 пишется только в glagol-proto-v4. Ключ V3 допускается читать. */
(function () {
  var V4_KEY = "glagol-proto-v4";
  var V3_KEY = "glagol-demo-v1";
  var model = window.Planerka.model;

  function blank() {
    return model.createSeed(model.moscowToday());
  }

  function applyCatalog(data) {
    data.schemaVersion = 4;
    data.tasks = Array.isArray(data.tasks) ? data.tasks.map(model.normalizeTask) : [];
    data.meetings = Array.isArray(data.meetings) ? data.meetings.map(model.normalizeMeeting) : [];
    data.records = Array.isArray(data.records) ? data.records.map(model.normalizeRecord) : [];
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
    data.schemaVersion = 4;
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

  window.Planerka.store = {
    V4_KEY: V4_KEY,
    V3_KEY: V3_KEY,
    load: load,
    save: save,
    readV3: readV3,
    importV3: importV3
  };
})();
