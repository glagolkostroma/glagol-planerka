/* Управленческий календарь: день, 2 дня, неделя, месяц, произвольный период, список. */
(function () {
  var model = window.Planerka.model;

  function formatDay(iso) {
    var parts = String(iso).split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  }

  function formatShortDay(iso) {
    var parts = String(iso).split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "short",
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

  function clockMinutes(iso) {
    var text = clock(iso);
    var bits = text.split(":").map(Number);
    return (bits[0] || 0) * 60 + (bits[1] || 0);
  }

  function plural(count, one, few, many) {
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function visualType(item) {
    if (item.kind === "task") return "task";
    if (item.kind === "meeting") return "meeting";
    if (item.kind === "publication") return "publication";
    if (item.kind === "record" && item.entity.category === "Мероприятия") return "event";
    return "record";
  }

  function items(data) {
    var tasks = (data.tasks || []).map(function (entity) {
      return { id: entity.id, kind: "task", typeId: "task", entity: entity };
    });
    var meetings = (data.meetings || []).map(function (entity) {
      return { id: entity.id, kind: "meeting", typeId: "meeting", entity: entity };
    });
    var records = (data.records || []).map(function (entity) {
      return { id: entity.id, kind: "record", typeId: "record:" + entity.category, entity: entity };
    });
    var pubs = (data.publications || []).map(function (entity) {
      return { id: entity.id, kind: "publication", typeId: "publication", entity: entity };
    });
    return tasks.concat(meetings, records, pubs);
  }

  function matchesRecordLink(item, recordId) {
    if (!recordId) return true;
    var e = item.entity;
    return item.id === recordId || e.link === recordId || e.meetingId === recordId ||
      e.eventId === recordId || e.campaignId === recordId || e.smmRecordId === recordId ||
      e.publicationId === recordId || e.occasionId === recordId;
  }

  function filtered(data, cal) {
    return items(data).filter(function (item) {
      var entity = item.entity;
      var status = entity.status ? [model.mapStatus(entity.status) || entity.status] : [];
      var people = model.personKeysByRole(entity, item.kind, cal.roleMode || "all");
      return model.overlaps(cal.employees, people)
        && model.overlaps(cal.directions, model.directionKeys(entity))
        && model.overlaps(cal.functions, entity.functionIds || [])
        && model.overlaps(cal.statuses, status)
        && model.overlaps(cal.types, [item.typeId])
        && matchesRecordLink(item, cal.recordId || "");
    });
  }

  function periodDays(cal) {
    if (cal.view === "twoDays") {
      return [cal.cursor, model.addDays(cal.cursor, 1)];
    }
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
    if (cal.view === "range") {
      var from = cal.rangeFrom || cal.cursor;
      var to = cal.rangeTo || model.addDays(from, 6);
      if (to < from) { var tmp = from; from = to; to = tmp; }
      var span = Math.min(62, Math.max(0, model.diffDays(from, to)));
      return Array.from({ length: span + 1 }, function (_, index) { return model.addDays(from, index); });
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
    if (cal.view === "twoDays") {
      return formatShortDay(cal.cursor) + " — " + formatDay(model.addDays(cal.cursor, 1));
    }
    if (cal.view === "week") {
      var start = model.startOfWeek(cal.cursor);
      return formatShortDay(start) + " — " + formatDay(model.addDays(start, 6));
    }
    if (cal.view === "range") {
      var days = periodDays(cal);
      return formatShortDay(days[0]) + " — " + formatDay(days[days.length - 1]);
    }
    var prefix = cal.view === "list" ? "Список · " : "";
    return prefix + formatWeekday(cal.cursor) + ", " + formatDay(cal.cursor);
  }

  function shift(cal, step) {
    if (cal.view === "month") cal.cursor = model.addMonths(cal.cursor, step);
    else if (cal.view === "week") cal.cursor = model.addDays(cal.cursor, step * 7);
    else if (cal.view === "twoDays") cal.cursor = model.addDays(cal.cursor, step * 2);
    else if (cal.view === "range") {
      var days = periodDays(cal);
      var jump = days.length * step;
      cal.rangeFrom = model.addDays(days[0], jump);
      cal.rangeTo = model.addDays(days[days.length - 1], jump);
      cal.cursor = cal.rangeFrom;
    } else {
      cal.cursor = model.addDays(cal.cursor, step);
    }
    cal.openDay = null;
  }

  function hourBounds(list, days) {
    var minH = 9;
    var maxH = 19;
    days.forEach(function (iso) {
      list.forEach(function (item) {
        if (!model.intervalOn(item.entity, iso)) return;
        var s = Math.floor(clockMinutes(item.entity.start) / 60);
        var e = Math.ceil(clockMinutes(item.entity.end) / 60);
        if (s < minH) minH = Math.max(0, s);
        if (e > maxH) maxH = Math.min(24, e);
      });
    });
    return { startHour: minH, endHour: Math.max(minH + 1, maxH) };
  }

  window.Planerka.calendar = {
    formatDay: formatDay,
    formatShortDay: formatShortDay,
    formatWeekday: formatWeekday,
    formatMonth: formatMonth,
    clock: clock,
    clockMinutes: clockMinutes,
    plural: plural,
    visualType: visualType,
    filtered: filtered,
    periodItems: periodItems,
    touches: touches,
    heading: heading,
    shift: shift,
    periodDays: periodDays,
    hourBounds: hourBounds
  };
})();
