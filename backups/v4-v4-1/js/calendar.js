/* Календарь — вид поверх задач, планёрок и записей одного снимка. */
(function () {
  var model = window.Planerka.model;

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function formatDay(iso) {
    var parts = String(iso).split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  }

  function formatWeekday(iso) {
    var parts = String(iso).split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      weekday: "short",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  }

  function formatMonth(iso) {
    var parts = String(iso).split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, 1)));
  }

  function clock(iso) {
    return new Intl.DateTimeFormat("ru-RU", {
      timeZone: model.TZ,
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(iso));
  }

  function plural(count, one, few, many) {
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function items(data) {
    return data.tasks.map(function (entity) {
      return { id: entity.id, kind: "task", typeId: "task", entity: entity };
    }).concat(data.meetings.map(function (entity) {
      return { id: entity.id, kind: "meeting", typeId: "meeting", entity: entity };
    })).concat(data.records.map(function (entity) {
      return { id: entity.id, kind: "record", typeId: "record:" + entity.category, entity: entity };
    }));
  }

  function filtered(data, cal) {
    return items(data).filter(function (item) {
      var entity = item.entity;
      var status = entity.status ? [model.mapStatus(entity.status) || entity.status] : [];
      return model.overlaps(cal.employees, model.personKeys(entity))
        && model.overlaps(cal.directions, model.directionKeys(entity))
        && model.overlaps(cal.functions, entity.functionIds || [])
        && model.overlaps(cal.statuses, status)
        && model.overlaps(cal.types, [item.typeId]);
    });
  }

  function periodDays(cal) {
    if (cal.view === "week") {
      var start = model.startOfWeek(cal.cursor);
      return Array.from({ length: 7 }, function (_, index) { return model.addDays(start, index); });
    }
    if (cal.view === "month") {
      var parts = cal.cursor.split("-");
      var first = parts[0] + "-" + parts[1] + "-01";
      var gridStart = model.startOfWeek(first);
      return Array.from({ length: 42 }, function (_, index) { return model.addDays(gridStart, index); });
    }
    return [cal.cursor];
  }

  function touches(item, iso) {
    return model.buckets(item.entity, iso, item.kind).length > 0;
  }

  function periodItems(list, cal) {
    var days = periodDays(cal);
    var seen = {};
    var result = [];
    list.forEach(function (item) {
      var hit = days.some(function (iso) {
        if (cal.view === "month" && iso.slice(0, 7) !== cal.cursor.slice(0, 7)) return false;
        return touches(item, iso);
      });
      if (hit && !seen[item.id]) {
        seen[item.id] = true;
        result.push(item);
      }
    });
    return result;
  }

  function heading(cal) {
    if (cal.view === "month") return formatMonth(cal.cursor);
    if (cal.view === "week") {
      var start = model.startOfWeek(cal.cursor);
      return formatDay(start) + " — " + formatDay(model.addDays(start, 6));
    }
    var prefix = cal.view === "list" ? "Список · " : "";
    return prefix + formatWeekday(cal.cursor) + ", " + formatDay(cal.cursor);
  }

  function shift(cal, step) {
    if (cal.view === "month") cal.cursor = model.addMonths(cal.cursor, step);
    else if (cal.view === "week") cal.cursor = model.addDays(cal.cursor, step * 7);
    else cal.cursor = model.addDays(cal.cursor, step);
    cal.openDay = null;
  }

  window.Planerka.calendar = {
    formatDay: formatDay,
    formatWeekday: formatWeekday,
    clock: clock,
    plural: plural,
    filtered: filtered,
    periodItems: periodItems,
    touches: touches,
    heading: heading,
    shift: shift,
    periodDays: periodDays
  };
})();
