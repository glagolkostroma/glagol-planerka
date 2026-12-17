(function () {
  var TZ = "Europe/Moscow";
  var OPEN_STATUSES = ["выполнена", "отменена"];
  var demo = window.GLAGOL_DEMO;
  var cursor = moscowToday();
  var view = window.matchMedia("(max-width: 767px)").matches ? "list" : "week";
  var openDay = null;

  function moscowToday() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function addDays(iso, days) {
    var parts = iso.split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    date.setUTCDate(date.getUTCDate() + days);
    return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(date.getUTCDate());
  }

  function addMonths(iso, count) {
    var parts = iso.split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1 + count, 1));
    var last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    var day = Math.min(parts[2], last);
    return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(day);
  }

  function startOfWeek(iso) {
    var parts = iso.split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    var weekday = date.getUTCDay();
    var shift = weekday === 0 ? -6 : 1 - weekday;
    return addDays(iso, shift);
  }

  function dayStart(iso) {
    return new Date(iso + "T00:00:00+03:00").getTime();
  }

  function formatDay(iso) {
    var parts = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  }

  function formatWeekday(iso) {
    var parts = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      weekday: "short",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  }

  function formatMonth(iso) {
    var parts = iso.split("-").map(Number);
    return new Intl.DateTimeFormat("ru-RU", {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, 1)));
  }

  function clock(iso) {
    return new Intl.DateTimeFormat("ru-RU", {
      timeZone: TZ,
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(iso));
  }

  function dayKey(iso) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date(iso));
  }

  function nameOf(list, id) {
    var found = list.find(function (item) { return item.id === id; });
    return found ? found.name : id;
  }

  function employee(id) {
    return demo.employees.find(function (item) { return item.id === id; });
  }

  function directionKeys(record) {
    return record.directionIds.length ? record.directionIds.slice() : ["center"];
  }

  function personKeys(record) {
    return [record.ownerId].concat(record.participantIds);
  }

  function selected(name) {
    return Array.prototype.map.call(
      document.querySelectorAll('input[name="' + name + '"]:checked'),
      function (input) { return input.value; }
    );
  }

  function overlaps(selectedIds, recordIds) {
    if (!selectedIds.length) return true;
    return recordIds.some(function (id) { return selectedIds.indexOf(id) !== -1; });
  }

  function filtered() {
    var people = selected("employee");
    var directions = selected("direction");
    var functions = selected("fn");
    return demo.records.filter(function (record) {
      return overlaps(people, personKeys(record))
        && overlaps(directions, directionKeys(record))
        && overlaps(functions, record.functionIds);
    });
  }

  function isClosed(record) {
    return OPEN_STATUSES.indexOf(record.status) !== -1;
  }

  function isOverdue(record, today) {
    return record.kind === "task" && !isClosed(record) && record.dueDate && record.dueDate < today;
  }

  function intervalOn(record, iso) {
    if (!record.start || !record.end) return false;
    var start = new Date(record.start).getTime();
    var end = new Date(record.end).getTime();
    return start < dayStart(addDays(iso, 1)) && end > dayStart(iso);
  }

  function buckets(record, iso) {
    var result = [];
    if (intervalOn(record, iso)) result.push("interval");
    if (record.kind === "task" && !record.start && record.dueDate === iso) result.push("untimed");
    if (record.kind === "task" && record.dueDate === iso && record.start && !intervalOn(record, iso)) result.push("deadline");
    return result;
  }

  function touches(record, iso) {
    return buckets(record, iso).length > 0;
  }

  function periodDays() {
    if (view === "week") {
      var start = startOfWeek(cursor);
      return Array.from({ length: 7 }, function (_, index) { return addDays(start, index); });
    }
    if (view === "month") {
      var parts = cursor.split("-");
      var first = parts[0] + "-" + parts[1] + "-01";
      var gridStart = startOfWeek(first);
      return Array.from({ length: 42 }, function (_, index) { return addDays(gridStart, index); });
    }
    return [cursor];
  }

  function periodRecords(records) {
    var days = periodDays();
    var seen = {};
    var list = [];
    records.forEach(function (record) {
      var hit = days.some(function (iso) {
        if (view === "month" && iso.slice(0, 7) !== cursor.slice(0, 7)) return false;
        return touches(record, iso);
      });
      if (hit && !seen[record.id]) {
        seen[record.id] = true;
        list.push(record);
      }
    });
    return list;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function chips(record) {
    var ids = record.directionIds.length ? record.directionIds : ["center"];
    return ids.map(function (id) {
      var label = id === "center" ? "Весь центр" : nameOf(demo.directions, id);
      return '<span class="chip" data-tone="' + escapeHtml(id) + '">' + escapeHtml(label) + "</span>";
    }).join("");
  }

  function peopleLine(record) {
    var owner = employee(record.ownerId);
    var ownerText = owner ? owner.name : "не назначен";
    var participants = record.participantIds.map(function (id) {
      var person = employee(id);
      return person ? person.name : id;
    });
    var text = "Ответственный: " + ownerText;
    if (participants.length) text += " · Участники: " + participants.join(", ");
    return text;
  }

  function whenLine(record) {
    var parts = [];
    if (record.start && record.end) {
      parts.push("Интервал: " + clock(record.start) + "–" + clock(record.end));
    } else {
      parts.push("Время не задано");
    }
    if (record.kind === "task") {
      parts.push(record.dueDate ? "Срок: " + formatDay(record.dueDate) : "Срок не задан");
    } else {
      parts.push("Встреча, не срок задачи");
    }
    return parts.join(" · ");
  }

  function card(record, today) {
    var kind = record.kind === "meeting"
      ? "Встреча · " + record.meetingType
      : "Задача";
    var overdue = isOverdue(record, today);
    var blocker = record.blocker
      ? '<p class="blocker">Препятствие: ' + escapeHtml(record.blocker) + "</p>"
      : "";
    var overdueText = overdue ? '<p class="flag">Просрочена</p>' : "";
    return (
      '<article class="entry" data-id="' + escapeHtml(record.id) + '">' +
        '<div class="entry-top">' +
          '<h4>' + escapeHtml(record.title) + "</h4>" +
          '<p class="kind">' + escapeHtml(kind) + "</p>" +
          '<p class="status">' + escapeHtml(record.status) + "</p>" +
          overdueText +
        "</div>" +
        "<p>" + escapeHtml(peopleLine(record)) + "</p>" +
        "<p>" + escapeHtml(whenLine(record)) + "</p>" +
        '<p class="chips">' + chips(record) + "</p>" +
        "<p>Дальше: " + escapeHtml(record.nextAction) + "</p>" +
        blocker +
      "</article>"
    );
  }

  function empty(text) {
    return '<p class="empty">' + escapeHtml(text) + "</p>";
  }

  function renderList(records, today) {
    if (!records.length) return empty("В этом списке записей нет.");
    return records.map(function (record) { return card(record, today); }).join("");
  }

  function renderOverview(records) {
    var today = moscowToday();
    var tasks = records.filter(function (record) { return record.kind === "task" && !isClosed(record); });
    var todayTasks = tasks.filter(function (record) {
      return record.dueDate === today || intervalOn(record, today);
    });
    var overdue = tasks.filter(function (record) { return isOverdue(record, today); });
    var blockers = tasks.filter(function (record) { return record.blocker; });
    var approvals = tasks.filter(function (record) { return record.status === "на согласовании"; });
    var meetings = records
      .filter(function (record) { return record.kind === "meeting" && record.start && dayKey(record.start) >= today; })
      .sort(function (a, b) { return new Date(a.start) - new Date(b.start); });

    var blocks = [
      ["Сегодня", todayTasks, "На сегодня задач нет."],
      ["Просрочки", overdue, "Просроченных задач нет."],
      ["Препятствия", blockers, "Отмеченных препятствий нет."],
      ["На согласовании", approvals, "Вопросов на согласование нет."],
      ["Ближайшие планёрки", meetings, "Ближайших встреч нет."]
    ];

    document.getElementById("overview-grid").innerHTML = blocks.map(function (block) {
      return (
        '<section class="panel">' +
          "<h3>" + escapeHtml(block[0]) + "</h3>" +
          (block[1].length ? block[1].map(function (record) { return card(record, today); }).join("") : empty(block[2])) +
        "</section>"
      );
    }).join("");
  }

  function dayGroups(records, iso, today) {
    var groups = { interval: [], untimed: [], deadline: [] };
    records.forEach(function (record) {
      buckets(record, iso).forEach(function (key) { groups[key].push(record); });
    });
    return [
      ["Интервалы", groups.interval],
      ["Задачи без времени", groups.untimed],
      ["Сроки", groups.deadline]
    ].map(function (group) {
      return (
        '<section class="panel">' +
          "<h3>" + escapeHtml(group[0]) + "</h3>" +
          (group[1].length ? group[1].map(function (record) { return card(record, today); }).join("") : empty("В этом разделе пусто.")) +
        "</section>"
      );
    }).join("");
  }

  function shift(step) {
    if (view === "month") cursor = addMonths(cursor, step);
    else if (view === "week") cursor = addDays(cursor, step * 7);
    else cursor = addDays(cursor, step);
    openDay = null;
    render();
  }

  function heading() {
    if (view === "month") return formatMonth(cursor);
    if (view === "week") {
      var start = startOfWeek(cursor);
      return formatDay(start) + " — " + formatDay(addDays(start, 6));
    }
    var prefix = view === "list" ? "Список · " : "";
    return prefix + formatWeekday(cursor) + ", " + formatDay(cursor);
  }

  function renderBoard(records) {
    var today = moscowToday();
    var board = document.getElementById("cal-board");
    if (view === "day" || view === "list") {
      var className = view === "day" ? "day-board" : "stack";
      board.innerHTML = '<div class="' + className + '">' + dayGroups(records, cursor, today) + "</div>";
      return;
    }
    if (view === "week") {
      var start = startOfWeek(cursor);
      var columns = Array.from({ length: 7 }, function (_, index) {
        var iso = addDays(start, index);
        var items = records.filter(function (record) { return touches(record, iso); });
        var title = formatWeekday(iso) + ", " + formatDay(iso);
        var mark = iso === today ? " today" : "";
        return (
          '<section class="day-col' + mark + '">' +
            "<h3>" + escapeHtml(title) + "</h3>" +
            (items.length ? items.map(function (record) { return card(record, today); }).join("") : empty("Пусто")) +
          "</section>"
        );
      }).join("");
      board.innerHTML = '<div class="week-scroll"><div class="week-board">' + columns + "</div></div>";
      return;
    }
    var cells = periodDays().map(function (iso) {
      var items = records.filter(function (record) { return touches(record, iso); })
        .sort(function (a, b) {
          return rank(a, today) - rank(b, today);
        });
      var outside = iso.slice(0, 7) !== cursor.slice(0, 7) ? " outside" : "";
      var mark = iso === today ? " today" : "";
      var names = items.slice(0, 2).map(function (record) {
        return "<li>" + escapeHtml(record.title) + "</li>";
      }).join("");
      var more = items.length > 2
        ? '<span class="more">ещё ' + (items.length - 2) + "</span>"
        : "";
      var pressed = openDay === iso ? "true" : "false";
      return (
        '<button type="button" class="month-day' + outside + mark + '" data-day="' + iso + '" aria-pressed="' + pressed + '" aria-label="' + escapeHtml(formatDay(iso)) + '">' +
          "<span>" + Number(iso.slice(8)) + "</span>" +
          "<ul>" + names + "</ul>" +
          more +
        "</button>"
      );
    }).join("");
    var detail = "";
    if (openDay) {
      var dayItems = records.filter(function (record) { return touches(record, openDay); });
      detail = (
        '<section class="panel day-detail">' +
          "<h3>" + escapeHtml(formatWeekday(openDay) + ", " + formatDay(openDay)) + "</h3>" +
          (dayItems.length ? dayItems.map(function (record) { return card(record, today); }).join("") : empty("На этот день записей нет. Сбросьте фильтры или выберите другую дату.")) +
        "</section>"
      );
    }
    board.innerHTML = (
      '<div class="month-scroll">' +
        '<div class="month-head"><span>пн</span><span>вт</span><span>ср</span><span>чт</span><span>пт</span><span>сб</span><span>вс</span></div>' +
        '<div class="month-board">' + cells + "</div>" +
      "</div>" +
      detail
    );
  }

  function rank(record, today) {
    if (record.kind === "meeting") return 0;
    if (isOverdue(record, today)) return 1;
    if (record.start) return 2;
    return 3;
  }

  function render() {
    var records = filtered();
    var today = moscowToday();
    renderOverview(records);
    document.getElementById("period-label").textContent = heading();
    document.getElementById("cursor-date").value = cursor;
    document.querySelectorAll('input[name="view"]').forEach(function (input) {
      input.checked = input.value === view;
    });
    var visible = periodRecords(records);
    var tasks = visible.filter(function (record) { return record.kind === "task"; });
    var meetings = visible.filter(function (record) { return record.kind === "meeting"; });
    document.getElementById("counter").textContent =
      "В этом периоде: " + tasks.length + " " + plural(tasks.length, "задача", "задачи", "задач") +
      " · " + meetings.length + " " + plural(meetings.length, "встреча", "встречи", "встреч") +
      ". Повторы по направлениям не суммируются.";
    var periodEmpty = !visible.length;
    document.getElementById("period-empty").hidden = !periodEmpty;
    renderBoard(records);
  }

  function plural(count, one, few, many) {
    var mod10 = count % 10;
    var mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function checkbox(name, value, label) {
    var id = name + "-" + value;
    return (
      '<label class="check" for="' + id + '">' +
        '<input id="' + id + '" type="checkbox" name="' + name + '" value="' + escapeHtml(value) + '">' +
        "<span>" + escapeHtml(label) + "</span>" +
      "</label>"
    );
  }

  function buildFilters() {
    var people = demo.employees.map(function (item) {
      return checkbox("employee", item.id, item.name);
    }).join("");
    var directions = checkbox("direction", "center", "Весь центр") + demo.directions.map(function (item) {
      return checkbox("direction", item.id, item.name);
    }).join("");
    var functions = demo.functions.map(function (item) {
      return checkbox("fn", item.id, item.name);
    }).join("");
    document.getElementById("filter-employee").innerHTML = people;
    document.getElementById("filter-direction").innerHTML = directions;
    document.getElementById("filter-function").innerHTML = functions;
  }

  function bind() {
    document.getElementById("filters").addEventListener("submit", function (event) {
      event.preventDefault();
    });
    document.getElementById("filters").addEventListener("change", function () {
      render();
    });
    document.getElementById("reset-filters").addEventListener("click", function () {
      document.querySelectorAll("#filters input").forEach(function (input) { input.checked = false; });
      render();
    });
    document.getElementById("prev-period").addEventListener("click", function () { shift(-1); });
    document.getElementById("next-period").addEventListener("click", function () { shift(1); });
    document.getElementById("today-btn").addEventListener("click", function () {
      cursor = moscowToday();
      openDay = null;
      render();
    });
    document.getElementById("cursor-date").addEventListener("change", function (event) {
      if (event.target.value) {
        cursor = event.target.value;
        openDay = null;
        render();
      }
    });
    document.querySelectorAll('input[name="view"]').forEach(function (input) {
      input.addEventListener("change", function () {
        if (input.checked) {
          view = input.value;
          openDay = null;
          render();
        }
      });
    });
    document.getElementById("cal-board").addEventListener("click", function (event) {
      var button = event.target.closest("[data-day]");
      if (!button) return;
      openDay = openDay === button.getAttribute("data-day") ? null : button.getAttribute("data-day");
      render();
    });
    var nav = document.getElementById("site-nav");
    var toggle = document.getElementById("nav-toggle");
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a") && window.matchMedia("(max-width: 768px)").matches) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    var links = Array.prototype.slice.call(nav.querySelectorAll("a"));
    if (links[0]) links[0].setAttribute("aria-current", "location");
    if ("IntersectionObserver" in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          links.forEach(function (link) {
            if (link.getAttribute("href") === "#" + entry.target.id) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
          });
        });
      }, { rootMargin: "-30% 0px -55% 0px", threshold: 0.01 });
      links.forEach(function (link) {
        var section = document.querySelector(link.getAttribute("href"));
        if (section) observer.observe(section);
      });
    }
  }

  function fail(message) {
    document.getElementById("overview-grid").innerHTML = empty(message);
    document.getElementById("cal-board").innerHTML = empty(message);
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!demo || !demo.records) {
      fail("Демо-данные не загрузились. Обновите страницу.");
      return;
    }
    document.getElementById("demo-note").textContent = demo.label;
    buildFilters();
    bind();
    render();
  });
})();
