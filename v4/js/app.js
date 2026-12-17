/* Экраны V4-1. Правила просрочки и связей живут в model.js. */
(function () {
  var model = window.Planerka.model;
  var store = window.Planerka.store;
  var calendar = window.Planerka.calendar;
  var icon = window.Planerka.icons.icon;
  var data = store.load();
  var state = {
    page: "overview",
    query: "",
    direction: "",
    status: "",
    late: false,
    openOnly: false,
    due: "",
    blocker: false,
    ownerOnly: false,
    moduleDirection: "",
    cal: {
      cursor: model.moscowToday(),
      view: window.matchMedia("(max-width: 767px)").matches ? "list" : "week",
      openDay: null,
      employees: [],
      directions: [],
      functions: [],
      statuses: [],
      types: []
    }
  };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function today() {
    return model.moscowToday();
  }

  function pageTitle(id) {
    var found = model.PAGES.find(function (page) { return page[0] === id; });
    return found ? found[1] : "Обзор";
  }

  function findTask(id) {
    return data.tasks.find(function (item) { return item.id === id; });
  }

  function findMeeting(id) {
    return data.meetings.find(function (item) { return item.id === id; });
  }

  function findRecord(id) {
    return data.records.find(function (item) { return item.id === id; });
  }

  function taskFilters() {
    return {
      query: state.query,
      direction: state.direction,
      status: state.status,
      late: state.late,
      open: state.openOnly,
      due: state.due,
      blocker: state.blocker,
      owner: state.ownerOnly
    };
  }

  function visibleTasks() {
    return data.tasks.filter(function (task) {
      return model.matchesTaskFilters(task, taskFilters(), today());
    });
  }

  function statusChip(status) {
    var label = model.mapStatus(status) || status || "без статуса";
    return '<span class="status" data-status="' + esc(label) + '">' + esc(label) + "</span>";
  }

  function priorityChip(priority) {
    if (!priority) return "";
    return '<span class="priority" data-priority="' + esc(priority) + '">' + esc(priority) + "</span>";
  }

  function chips(entity) {
    return model.directionLabels(entity).map(function (label) {
      var tone = "center";
      model.DIRECTIONS.forEach(function (direction) {
        if (direction.name === label) tone = direction.id;
      });
      return '<span class="chip" data-tone="' + esc(tone) + '">' + esc(label) + "</span>";
    }).join("");
  }

  function peopleLine(entity) {
    var person = model.employeeName(entity.ownerId) || "не назначен";
    var text = "Ответственный: " + person;
    if (entity.who) text += " · " + entity.who;
    var participants = (entity.participantIds || []).map(model.employeeName).filter(Boolean);
    if (participants.length) text += " · Участники: " + participants.join(", ");
    return text;
  }

  function whenLine(entity, kind) {
    var parts = [];
    if (entity.start && entity.end) {
      parts.push("Интервал: " + calendar.clock(entity.start) + "–" + calendar.clock(entity.end));
    } else {
      parts.push("Время не задано");
    }
    if (kind === "meeting") parts.push("Планёрка, не срок задачи");
    else if (entity.date) parts.push((kind === "task" ? "Срок: " : "Дата: ") + calendar.formatDay(entity.date));
    else parts.push("Дата не задана");
    return parts.join(" · ");
  }

  function entryCard(entity, kind) {
    var overdue = kind === "task" && model.isOverdue(entity, today());
    var title = entity.title || "Без названия";
    var kindText = kind === "meeting"
      ? "Планёрка · " + (entity.type || "")
      : (kind === "record" ? (entity.category || "Запись") : "Задача");
    var flags = "";
    if (overdue) flags += '<p class="flag">Просрочена</p>';
    if (entity.risk) flags += '<p class="flag">Риск</p>';
    if (entity.blocked) flags += '<p class="flag flag-block">Блокировка</p>';
    var blocker = entity.blocker ? '<p class="blocker">Препятствие: ' + esc(entity.blocker) + "</p>" : "";
    var owner = entity.owner ? '<p class="owner-mark">Решение собственника</p>' : "";
    return (
      '<article class="entry">' +
        '<div class="entry-top"><h3>' + esc(title) + "</h3>" +
        '<p class="kind">' + esc(kindText) + "</p>" + statusChip(entity.status) + priorityChip(entity.priority) + "</div>" +
        "<p>" + esc(peopleLine(entity)) + "</p>" +
        "<p>" + esc(whenLine(entity, kind)) + "</p>" +
        '<p class="chips">' + chips(entity) + "</p>" +
        owner + flags + blocker +
        '<button type="button" class="secondary" data-action="open-item" data-kind="' + kind + '" data-id="' + esc(entity.id) + '">Открыть</button>' +
      "</article>"
    );
  }

  function taskTable(tasks) {
    var rows = tasks.map(function (task) {
      var late = model.isOverdue(task, today());
      var meta = model.directionLabels(task).join(", ");
      if (task.owner) meta += " · Решение собственника";
      if (task.category) meta += " · " + task.category;
      return (
        "<tr><td><b>" + esc(task.title) + "</b><br><small>" + esc(meta) + "</small></td>" +
        "<td>" + esc((model.employeeName(task.ownerId) || "не назначен") + (task.who ? " · " + task.who : "")) + "</td>" +
        '<td class="' + (late ? "late" : "") + '">' + esc(task.date) + (late ? "<br>Просрочено" : "") + "</td>" +
        "<td>" + statusChip(task.status) + priorityChip(task.priority) + (task.risk ? '<span class="flag">Риск</span>' : "") + "</td>" +
        '<td><button type="button" class="secondary" data-action="open-item" data-kind="task" data-id="' + esc(task.id) + '">Открыть</button></td></tr>'
      );
    }).join("");
    return '<div class="table-scroll"><table class="data"><thead><tr><th>Задача / направление</th><th>Ответственный</th><th>Срок</th><th>Статус</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5">Нет задач</td></tr>') + "</tbody></table></div>";
  }

  function empty(text) {
    return '<p class="empty">' + esc(text) + "</p>";
  }

  function panel(title, body) {
    return '<section class="panel"><h2>' + esc(title) + "</h2>" + body + "</section>";
  }

  function renderOverview() {
    var day = today();
    var open = data.tasks.filter(function (task) { return !model.isClosed(task.status); });
    var overdue = data.tasks.filter(function (task) { return model.isOverdue(task, day); });
    var owners = data.tasks.filter(function (task) { return task.owner && !model.isClosed(task.status); });
    var current = open.filter(function (task) { return task.date === day || model.intervalOn(task, day); });
    var blockers = open.filter(function (task) { return task.blocker || task.blocked; });
    var approvals = data.tasks.filter(function (task) { return model.mapStatus(task.status) === "На согласовании"; });
    var meetings = data.meetings.filter(function (item) { return item.date >= day; })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var events = data.records.filter(function (item) {
      return item.category === "Мероприятия" && item.date >= day && !model.isClosed(item.status);
    }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var attention = data.tasks.filter(function (task) {
      return model.isOverdue(task, day) || (task.owner && !model.isClosed(task.status));
    });
    var metrics = [
      ["Направления", model.DIRECTIONS.length, "#directions"],
      ["Открытые задачи", open.length, "#tasks?open=1"],
      ["Просрочено", overdue.length, "#tasks?late=1"],
      ["Решения собственников", owners.length, "#owners"]
    ];
    var metricHtml = '<div class="metric-grid">' + metrics.map(function (item) {
      return '<a class="metric" href="' + item[2] + '"><small>' + esc(item[0]) + '</small><strong>' + esc(item[1]) + "</strong></a>";
    }).join("") + "</div>";
    var bars = '<div class="bars">' + model.DIRECTIONS.map(function (direction) {
      var list = data.tasks.filter(function (task) { return (task.directionIds || []).indexOf(direction.id) !== -1; });
      var done = list.filter(function (task) { return model.mapStatus(task.status) === "Выполнена"; }).length;
      var width = list.length ? Math.round(100 * done / list.length) : 0;
      return '<a class="bar-row" href="#tasks?direction=' + direction.id + '"><span><b>' + esc(direction.name) + "</b><small>" + done + " из " + list.length + ' задач</small></span><span class="bar" aria-hidden="true"><i style="width:' + width + '%"></i></span></a>';
    }).join("") + "</div>";
    function cards(list, kind, fallback) {
      if (!list.length) return empty(fallback);
      return list.map(function (item) { return entryCard(item, kind); }).join("");
    }
    return metricHtml +
      '<p class="section-label">Пульс центра считается по записям этого снимка.</p>' +
      '<div class="panel-grid">' +
        panel("Текущие задачи", cards(current, "task", "На сегодня открытых задач нет.")) +
        panel("Просроченные задачи", cards(overdue, "task", "Просроченных задач нет.")) +
        panel("Препятствия", cards(blockers, "task", "Отмеченных препятствий нет.")) +
        panel("Вопросы на согласование", cards(approvals, "task", "Вопросов на согласование нет.")) +
      "</div>" +
      panel("Работа по направлениям", bars) +
      '<div class="panel-grid">' +
        panel("Ближайшие планёрки", cards(meetings, "meeting", "Ближайших планёрок нет.")) +
        panel("Предстоящие мероприятия", cards(events, "record", "Предстоящих мероприятий нет.")) +
      "</div>" +
      panel("Задачи, требующие внимания собственников", taskTable(owners)) +
      panel("Требуют внимания", taskTable(attention));
  }

  function renderDirections() {
    return '<div class="metric-grid">' + model.DIRECTIONS.map(function (direction) {
      var count = data.tasks.filter(function (task) {
        return (task.directionIds || []).indexOf(direction.id) !== -1 && !model.isClosed(task.status);
      }).length;
      var label = count + " " + calendar.plural(count, "открытая задача", "открытые задачи", "открытых задач");
      return '<article class="panel"><h2>' + esc(direction.name) + "</h2><p>" + esc(label) + '</p><a class="primary linkish" href="#tasks?direction=' + direction.id + '">План работы</a></article>';
    }).join("") + "</div>";
  }

  function renderTasks() {
    var options = '<option value="">Все направления</option><option value="center"' + (state.direction === "center" ? " selected" : "") + ">Весь центр</option>" +
      model.DIRECTIONS.map(function (direction) {
        return '<option value="' + direction.id + '"' + (state.direction === direction.id ? " selected" : "") + ">" + esc(direction.name) + "</option>";
      }).join("");
    var statuses = '<option value="">Все статусы</option>' + model.STATUSES.map(function (status) {
      return '<option' + (state.status === status ? " selected" : "") + ">" + esc(status) + "</option>";
    }).join("");
    return '<div class="toolbar">' +
      '<label class="field" for="task-search">Поиск задачи<input id="task-search" type="search" autocomplete="off" value="' + esc(state.query) + '" placeholder="Название"></label>' +
      '<label class="field" for="filter-direction">Направление<select id="filter-direction">' + options + "</select></label>" +
      '<label class="field" for="filter-status">Статус<select id="filter-status">' + statuses + "</select></label>" +
      "</div>" +
      (state.late || state.openOnly || state.due || state.blocker ? '<p class="section-label">Включён дополнительный фильтр обзора. <a href="#tasks">Показать все задачи</a></p>' : "") +
      '<div class="panel" id="results">' + taskTable(visibleTasks()) + "</div>";
  }

  function checkboxGroup(name, items, selected, prefix) {
    return '<div class="check-grid">' + items.map(function (item) {
      var id = (prefix || name) + "-" + String(item.id).replace(/\s+/g, "-");
      var checked = selected.indexOf(item.id) !== -1 ? " checked" : "";
      return '<label class="check" for="' + esc(id) + '"><input id="' + esc(id) + '" type="checkbox" name="' + esc(name) + '" value="' + esc(item.id) + '"' + checked + "><span>" + esc(item.name) + "</span></label>";
    }).join("") + "</div>";
  }

  function checkedIn(root, name) {
    return Array.prototype.map.call(root.querySelectorAll('input[name="' + name + '"]:checked'), function (input) {
      return input.value;
    });
  }

  function renderCalendar() {
    var cal = state.cal;
    var list = calendar.filtered(data, cal);
    var visible = calendar.periodItems(list, cal);
    var tasks = visible.filter(function (item) { return item.kind === "task"; });
    var meetings = visible.filter(function (item) { return item.kind === "meeting"; });
    var records = visible.filter(function (item) { return item.kind === "record"; });
    var types = [["task", "Задача"], ["meeting", "Планёрка"]].concat(Object.keys(model.MODULES).map(function (key) {
      return ["record:" + model.MODULES[key][0], model.MODULES[key][0]];
    }));
    var filters = '<details class="filters-box" open><summary>Фильтры</summary><div class="filters">' +
      "<fieldset><legend>Сотрудник</legend>" + checkboxGroup("cal-employee", model.EMPLOYEES, cal.employees) + "</fieldset>" +
      "<fieldset><legend>Направление</legend>" + checkboxGroup("cal-direction", [{ id: "center", name: "Весь центр" }].concat(model.DIRECTIONS), cal.directions) + "</fieldset>" +
      "<fieldset><legend>Функция</legend>" + checkboxGroup("cal-fn", model.FUNCTIONS, cal.functions) + "</fieldset>" +
      "<fieldset><legend>Статус</legend>" + checkboxGroup("cal-status", model.STATUSES.map(function (status) { return { id: status, name: status }; }), cal.statuses) + "</fieldset>" +
      "<fieldset><legend>Тип записи</legend>" + checkboxGroup("cal-kind", types.map(function (item) { return { id: item[0], name: item[1] }; }), cal.types) + "</fieldset>" +
      '</div><button type="button" class="secondary" data-action="reset-filters">Сбросить фильтры</button></details>';
    var switcher = '<div class="view-switch" role="radiogroup" aria-label="Вид календаря">' +
      ["day", "День", "week", "Неделя", "month", "Месяц", "list", "Список"].reduce(function (html, value, index, source) {
        if (index % 2) return html;
        var id = "view-" + value;
        return html + '<label class="seg" for="' + id + '"><input id="' + id + '" type="radio" name="view" value="' + value + '"' + (cal.view === value ? " checked" : "") + ">" + source[index + 1] + "</label>";
      }, "") + "</div>";
    return '<div class="toolbar">' +
      '<button type="button" class="secondary" data-action="cal-prev">Назад</button>' +
      '<button type="button" class="secondary" data-action="cal-today">Сегодня</button>' +
      '<button type="button" class="secondary" data-action="cal-next">Дальше</button>' +
      '<label class="field" for="cursor-date">Дата<input id="cursor-date" type="date" value="' + esc(cal.cursor) + '"></label>' +
      switcher + "</div>" + filters +
      "<h2 id=\"period-label\">" + esc(calendar.heading(cal)) + "</h2>" +
      '<p class="counter" id="counter" aria-live="polite">В этом периоде: ' + tasks.length + " " + calendar.plural(tasks.length, "задача", "задачи", "задач") +
      " · " + meetings.length + " " + calendar.plural(meetings.length, "планёрка", "планёрки", "планёрок") +
      " · " + records.length + " " + calendar.plural(records.length, "запись", "записи", "записей") +
      ". Повторы по направлениям не суммируются.</p>" +
      (visible.length ? "" : '<p class="empty" id="period-empty">В выбранном периоде записей нет. Сбросьте фильтры или выберите другую дату.</p>') +
      '<div id="cal-board">' + renderBoard(list, cal) + "</div>";
  }

  function dayGroups(list, iso) {
    var groups = { interval: [], untimed: [], deadline: [] };
    list.forEach(function (item) {
      model.buckets(item.entity, iso, item.kind).forEach(function (key) { groups[key].push(item); });
    });
    return [
      ["Интервалы", groups.interval],
      ["Без указанного времени", groups.untimed],
      ["Сроки", groups.deadline]
    ].map(function (group) {
      var body = group[1].length
        ? group[1].map(function (item) { return entryCard(item.entity, item.kind); }).join("")
        : empty("В этом разделе пусто.");
      return panel(group[0], body);
    }).join("");
  }

  function rank(item) {
    if (item.kind === "meeting") return 0;
    if (item.kind === "record" && item.entity.category === "Мероприятия") return 1;
    if (model.isOverdue(item.entity, today())) return 2;
    if (item.entity.start) return 3;
    return 4;
  }

  function renderBoard(list, cal) {
    if (cal.view === "day" || cal.view === "list") {
      var className = cal.view === "day" ? "day-board" : "stack";
      return '<div class="' + className + '">' + dayGroups(list, cal.cursor) + "</div>";
    }
    if (cal.view === "week") {
      var start = model.startOfWeek(cal.cursor);
      var columns = Array.from({ length: 7 }, function (_, index) {
        var iso = model.addDays(start, index);
        var dayItems = list.filter(function (item) { return calendar.touches(item, iso); });
        var mark = iso === today() ? " today" : "";
        return '<section class="day-col' + mark + '"><h3>' + esc(calendar.formatWeekday(iso) + ", " + calendar.formatDay(iso)) + "</h3>" +
          (dayItems.length ? dayItems.map(function (item) { return entryCard(item.entity, item.kind); }).join("") : empty("Пусто")) +
          "</section>";
      }).join("");
      return '<div class="week-scroll"><div class="week-board">' + columns + "</div></div>";
    }
    var cells = calendar.periodDays(cal).map(function (iso) {
      var dayItems = list.filter(function (item) { return calendar.touches(item, iso); })
        .sort(function (a, b) { return rank(a) - rank(b); });
      var outside = iso.slice(0, 7) !== cal.cursor.slice(0, 7) ? " outside" : "";
      var mark = iso === today() ? " today" : "";
      var names = dayItems.slice(0, 2).map(function (item) { return "<li>" + esc(item.entity.title) + "</li>"; }).join("");
      var more = dayItems.length > 2 ? '<span class="more">ещё ' + (dayItems.length - 2) + "</span>" : "";
      var pressed = cal.openDay === iso ? "true" : "false";
      return '<button type="button" class="month-day' + outside + mark + '" data-action="toggle-day" data-day="' + iso + '" aria-pressed="' + pressed + '" aria-label="' + esc(calendar.formatDay(iso)) + '"><span>' + Number(iso.slice(8)) + "</span><ul>" + names + "</ul>" + more + "</button>";
    }).join("");
    var detail = "";
    if (cal.openDay) {
      var openItems = list.filter(function (item) { return calendar.touches(item, cal.openDay); });
      detail = panel(
        calendar.formatWeekday(cal.openDay) + ", " + calendar.formatDay(cal.openDay),
        openItems.length ? openItems.map(function (item) { return entryCard(item.entity, item.kind); }).join("") : empty("На этот день записей нет.")
      );
    }
    return '<div class="month-scroll"><div class="month-head"><span>пн</span><span>вт</span><span>ср</span><span>чт</span><span>пт</span><span>сб</span><span>вс</span></div><div class="month-board">' + cells + "</div></div>" + detail;
  }

  function renderMeetings() {
    if (!data.meetings.length) return empty("Планёрок пока нет.");
    return data.meetings.map(function (meeting) {
      var linked = meeting.task && findTask(meeting.task);
      var action = linked
        ? '<span class="tag">Задача создана</span>'
        : '<button type="button" data-action="meeting-task" data-id="' + esc(meeting.id) + '">Создать задачу из решения</button>';
      return '<article class="panel"><p class="kind">' + esc(meeting.type) + " · " + esc(meeting.date) + "</p><h2>" + esc(meeting.title) + "</h2><p>" + esc(meeting.decision) + "</p><p>" + esc(whenLine(meeting, "meeting")) + '</p><div class="toolbar"><button type="button" class="secondary" data-action="open-item" data-kind="meeting" data-id="' + esc(meeting.id) + '">Редактировать</button>' + action + "</div></article>";
    }).join("");
  }

  function renderModule(pageId) {
    var meta = model.MODULES[pageId];
    var category = meta[0];
    var records = data.records.filter(function (record) {
      if (record.category !== category) return false;
      if (!state.moduleDirection) return true;
      if (state.moduleDirection === "center") return model.directionKeys(record).indexOf("center") !== -1;
      return (record.directionIds || []).indexOf(state.moduleDirection) === -1 ? false : true;
    });
    var options = '<option value="">Все направления</option><option value="center"' + (state.moduleDirection === "center" ? " selected" : "") + ">Весь центр</option>" +
      model.DIRECTIONS.map(function (direction) {
        return '<option value="' + direction.id + '"' + (state.moduleDirection === direction.id ? " selected" : "") + ">" + esc(direction.name) + "</option>";
      }).join("");
    var body = records.map(function (record) {
      var linked = data.tasks.filter(function (task) { return task.link === record.id; });
      return '<article class="panel"><p class="kind">' + esc(model.directionLabels(record).join(", ")) + " · " + esc(record.date) + " · " + esc(record.who || "") + "</p><h2>" + esc(record.title) + "</h2><p>" + esc(record.description) + "</p><p>" + statusChip(record.status) + " · План: " + esc(record.plan || "не задан") + " · Факт: " + esc(record.fact || "не внесён") + "</p>" +
        (record.source ? "<p><small>Источник: " + esc(record.source) + "</small></p>" : "") +
        '<div class="toolbar"><button type="button" class="secondary" data-action="open-item" data-kind="record" data-id="' + esc(record.id) + '">Редактировать</button><button type="button" data-action="record-task" data-id="' + esc(record.id) + '">+ Связанная задача</button></div>' +
        taskTable(linked) + "</article>";
    }).join("");
    return '<p class="section-label">' + esc(meta[1]) + " · единый план центра и направлений</p>" +
      '<div class="toolbar"><label class="field" for="module-direction">Направление<select id="module-direction">' + options + "</select></label></div>" +
      (body || '<div class="panel">Нет записей</div>');
  }

  function renderOwners() {
    var owners = data.tasks.filter(function (task) { return task.owner && !model.isClosed(task.status); });
    return '<p class="section-label">Вопросы, требующие решения собственников</p><div class="panel">' + taskTable(owners) + "</div>";
  }

  function renderView() {
    if (state.page === "overview") return renderOverview();
    if (state.page === "directions") return renderDirections();
    if (state.page === "tasks") return renderTasks();
    if (state.page === "calendar") return renderCalendar();
    if (state.page === "meetings") return renderMeetings();
    if (state.page === "owners") return renderOwners();
    if (model.MODULES[state.page]) return renderModule(state.page);
    return empty("Раздел не найден.");
  }

  function renderActions() {
    var html = '<button type="button" data-action="new-task">+ Новая задача</button>';
    if (state.page === "meetings") html += '<button type="button" class="secondary" data-action="new-meeting">+ Планёрка</button>';
    if (model.MODULES[state.page]) html += '<button type="button" class="secondary" data-action="new-record">+ Добавить</button>';
    if (state.page === "overview") {
      html += '<button type="button" class="secondary" data-action="import-v3">Импорт данных V3</button>';
      html += '<button type="button" class="secondary" data-action="restore-demo">Восстановить демо-данные</button>';
    }
    return html;
  }

  function renderNav() {
    return model.PAGES.map(function (page) {
      var current = page[0] === state.page ? ' aria-current="page"' : "";
      return '<a class="side-link" href="#' + page[0] + '"' + current + ">" + icon(page[0]) + "<span>" + esc(page[1]) + "</span></a>";
    }).join("");
  }

  function render() {
    document.getElementById("nav-links").innerHTML = renderNav();
    document.getElementById("heading").textContent = pageTitle(state.page);
    document.getElementById("crumb").textContent = "ГЛАГОЛЬ / РАБОЧЕЕ ПРОСТРАНСТВО";
    document.getElementById("page-actions").innerHTML = renderActions();
    document.getElementById("view").innerHTML = renderView();
    document.title = pageTitle(state.page) + " — Планёрка";
  }

  function parseHash() {
    var raw = location.hash.replace(/^#/, "");
    var bits = raw.split("?");
    var page = bits[0] || "overview";
    if (!model.PAGES.some(function (item) { return item[0] === page; })) page = "overview";
    var params = new URLSearchParams(bits[1] || "");
    state.page = page;
    state.direction = params.get("direction") || "";
    state.status = params.get("status") || "";
    state.late = params.get("late") === "1";
    state.openOnly = params.get("open") === "1";
    state.due = params.get("due") || "";
    state.blocker = params.get("blocker") === "1";
    state.ownerOnly = params.get("owner") === "1";
    state.moduleDirection = params.get("md") || "";
    state.query = page === "tasks" ? state.query : "";
  }

  function writeTaskHash() {
    var params = new URLSearchParams();
    if (state.direction) params.set("direction", state.direction);
    if (state.status) params.set("status", state.status);
    if (state.late) params.set("late", "1");
    if (state.openOnly) params.set("open", "1");
    if (state.due) params.set("due", state.due);
    if (state.blocker) params.set("blocker", "1");
    if (state.ownerOnly) params.set("owner", "1");
    var next = "tasks" + (params.toString() ? "?" + params.toString() : "");
    if (location.hash.replace(/^#/, "") === next) render();
    else location.hash = next;
  }

  function checkedValues(name) {
    return Array.prototype.map.call(document.querySelectorAll('input[name="' + name + '"]:checked'), function (input) {
      return input.value;
    });
  }

  function readCalendarFilters() {
    var root = document.getElementById("view");
    state.cal.employees = checkedIn(root, "cal-employee");
    state.cal.directions = checkedIn(root, "cal-direction");
    state.cal.functions = checkedIn(root, "cal-fn");
    state.cal.statuses = checkedIn(root, "cal-status");
    state.cal.types = checkedIn(root, "cal-kind");
  }

  function optionList(values, current) {
    var list = values.slice();
    if (current && list.indexOf(current) === -1) list.push(current);
    return list.map(function (value) {
      return '<option value="' + esc(value) + '"' + (value === current ? " selected" : "") + ">" + esc(value) + "</option>";
    }).join("");
  }

  function timeValue(iso, date) {
    if (!iso) return "";
    if (date && String(iso).slice(0, 10) !== date) return "";
    var match = String(iso).match(/T(\d{2}:\d{2})/);
    return match ? match[1] : "";
  }

  function field(label, control, id) {
    return "<label" + (id ? ' for="' + id + '"' : "") + ">" + esc(label) + control + "</label>";
  }

  function directionFieldset(entity) {
    var selected = entity.directionIds || [];
    var center = entity.scope === "center" || entity.dir === "Весь центр";
    return '<fieldset><legend>Направления</legend><label class="check"><input type="checkbox" name="scopeCenter"' + (center ? " checked" : "") + "><span>Весь центр</span></label>" +
      checkboxGroup("direction", model.DIRECTIONS, selected, "form-direction") +
      '<small class="hint">Можно отметить несколько направлений. «Весь центр» оставляет задачу общей.</small></fieldset>';
  }

  function peopleFieldset(entity) {
    var ownerOptions = '<option value="">Не назначен</option>' + model.EMPLOYEES.map(function (person) {
      return '<option value="' + person.id + '"' + (entity.ownerId === person.id ? " selected" : "") + ">" + esc(person.name) + "</option>";
    }).join("");
    return field("Основной ответственный", '<select name="ownerId">' + ownerOptions + "</select>") +
      '<fieldset><legend>Участники</legend>' + checkboxGroup("participant", model.EMPLOYEES, entity.participantIds || [], "form-participant") + "</fieldset>" +
      '<fieldset><legend>Функции</legend>' + checkboxGroup("functionId", model.FUNCTIONS, entity.functionIds || [], "form-function") + "</fieldset>";
  }

  function intervalFields(entity) {
    var split = entity.start && entity.date && String(entity.start).slice(0, 10) !== entity.date;
    var note = split
      ? '<label class="check"><input type="checkbox" name="preserveInterval" checked><span>Сохранить текущий интервал ' + esc(calendar.clock(entity.start) + "–" + calendar.clock(entity.end)) + "</span></label>"
      : "";
    return note + field("Начало, необязательно", '<input name="startTime" type="time" value="' + esc(timeValue(entity.start, entity.date)) + '">') +
      field("Окончание, необязательно", '<input name="endTime" type="time" value="' + esc(timeValue(entity.end, entity.date)) + '">') +
      '<small class="hint">Пустое время не заполняется автоматически.</small>';
  }

  function applyInterval(entity, form, patch) {
    var startTime = form.startTime.value;
    var endTime = form.endTime.value;
    if (startTime || endTime) {
      if (!startTime || !endTime || endTime <= startTime) {
        return "Укажите начало и более позднее окончание в тот же день.";
      }
      patch.start = patch.date + "T" + startTime + ":00+03:00";
      patch.end = patch.date + "T" + endTime + ":00+03:00";
      return "";
    }
    if (form.preserveInterval && form.preserveInterval.checked) return "";
    patch.start = null;
    patch.end = null;
    return "";
  }

  function showFormError(text) {
    var node = document.getElementById("form-error");
    if (node) node.textContent = text;
  }

  function openModal(html) {
    var modal = document.getElementById("modal");
    modal.innerHTML = html;
    modal.showModal();
    var first = modal.querySelector("input, select, textarea, button");
    if (first) first.focus();
  }

  function closeModal() {
    var modal = document.getElementById("modal");
    if (modal.open) modal.close();
  }

  function askConfirm(text) {
    var dialog = document.getElementById("confirm");
    document.getElementById("confirm-text").textContent = text;
    dialog.showModal();
    return new Promise(function (resolve) {
      var yes = document.getElementById("confirm-yes");
      var no = document.getElementById("confirm-no");
      function finish(result) {
        yes.removeEventListener("click", onYes);
        no.removeEventListener("click", onNo);
        dialog.removeEventListener("cancel", onCancel);
        if (dialog.open) dialog.close();
        resolve(result);
      }
      function onYes() { finish(true); }
      function onNo() { finish(false); }
      function onCancel(event) { event.preventDefault(); finish(false); }
      yes.addEventListener("click", onYes);
      no.addEventListener("click", onNo);
      dialog.addEventListener("cancel", onCancel);
    });
  }

  function openTask(id, preset) {
    var existing = id ? findTask(id) : null;
    var task = existing || Object.assign({
      title: "",
      who: model.ROLES[0],
      date: today(),
      status: "Запланирована",
      owner: false,
      category: "Операционная работа",
      directionIds: [],
      scope: "direction",
      functionIds: [],
      ownerId: model.ROLE_EMP ? "" : "",
      participantIds: [],
      priority: "",
      blocker: "",
      blocked: false,
      risk: false,
      start: null,
      end: null,
      link: "",
      dir: ""
    }, preset || {});
    if (!existing && task.who && !task.ownerId) {
      var mapped = { "Директор": "emp_director", "Администратор": "emp_admin", "Педагог": "emp_teacher", "Менеджер проектов": "emp_dev" };
      task.ownerId = mapped[task.who] || "";
    }
    var html = '<form id="taskForm"><h2 id="modal-title">' + (existing ? "Редактирование" : "Новая задача") + "</h2><p id=\"form-error\" class=\"form-error\" role=\"alert\"></p>" +
      field("Название", '<input name="title" required value="' + esc(task.title) + '">', "") +
      directionFieldset(task) +
      field("Категория", '<select name="category">' + optionList(model.CATEGORIES, task.category || "Операционная работа") + "</select>") +
      field("Роль", '<select name="who">' + optionList(model.ROLES, task.who || model.ROLES[0]) + "</select>") +
      peopleFieldset(task) +
      field("Срок", '<input name="date" type="date" required value="' + esc(task.date) + '">') +
      intervalFields(task) +
      field("Статус", '<select name="status">' + optionList(model.STATUSES, model.mapStatus(task.status) || task.status || "Запланирована") + "</select>") +
      field("Приоритет", '<select name="priority"><option value="">Не задан</option>' + optionList(model.PRIORITIES, task.priority || "") + "</select>") +
      '<label class="check"><input type="checkbox" name="owner"' + (task.owner ? " checked" : "") + "><span>Требуется решение собственника</span></label>" +
      '<label class="check"><input type="checkbox" name="blocked"' + (task.blocked ? " checked" : "") + "><span>Блокировка</span></label>" +
      '<label class="check"><input type="checkbox" name="risk"' + (task.risk ? " checked" : "") + "><span>Риск</span></label>" +
      field("Препятствие", '<textarea name="blocker">' + esc(task.blocker || "") + "</textarea>") +
      '<div class="toolbar"><button type="submit">Сохранить</button><button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
      (existing ? '<button type="button" class="danger" data-action="delete-task" data-id="' + esc(existing.id) + '">Удалить</button>' : "") +
      "</div></form>";
    openModal(html);
    document.getElementById("taskForm").dataset.id = existing ? existing.id : "";
    document.getElementById("taskForm").dataset.meetingId = (!existing && preset && preset.meetingId) ? preset.meetingId : "";
    document.getElementById("taskForm").dataset.link = task.link || "";
  }

  function collectRelations(form) {
    var directionIds = checkedIn(form, "direction");
    var center = Boolean(form.scopeCenter && form.scopeCenter.checked);
    var participantIds = checkedIn(form, "participant").filter(function (id) { return id !== form.ownerId.value; });
    var functionIds = checkedIn(form, "functionId");
    var scope = center ? "center" : "direction";
    var dir = directionIds.length ? model.directionName(directionIds[0]) : (center ? "Весь центр" : "");
    return { directionIds: directionIds, scope: scope, participantIds: participantIds, functionIds: functionIds, dir: dir, center: center };
  }

  function saveTaskForm(form) {
    var relations = collectRelations(form);
    if (!relations.directionIds.length && !relations.center) {
      showFormError("Выберите направление или «Весь центр».");
      return;
    }
    var existingId = form.dataset.id;
    var existing = existingId ? findTask(existingId) : null;
    var patch = {
      title: form.title.value.trim(),
      category: form.category.value,
      who: form.who.value,
      ownerId: form.ownerId.value,
      date: form.date.value,
      status: form.status.value,
      priority: form.priority.value,
      owner: form.owner.checked,
      blocked: form.blocked.checked,
      risk: form.risk.checked,
      blocker: form.blocker.value.trim(),
      directionIds: relations.directionIds,
      scope: relations.scope,
      participantIds: relations.participantIds,
      functionIds: relations.functionIds,
      dir: relations.dir
    };
    if (!patch.title) {
      showFormError("Заполните название.");
      return;
    }
    var intervalError = applyInterval(existing || {}, form, patch);
    if (intervalError) {
      showFormError(intervalError);
      return;
    }
    if (existing) {
      data.tasks = data.tasks.map(function (task) {
        return task.id === existing.id ? Object.assign({}, task, patch) : task;
      });
    } else {
      var created = Object.assign({
        id: model.uid(),
        link: form.dataset.link || "",
        meetingId: form.dataset.meetingId || "",
        legacyStatus: ""
      }, patch);
      data.tasks.push(created);
      if (created.meetingId) {
        var meeting = findMeeting(created.meetingId);
        if (meeting && !findTask(meeting.task)) meeting.task = created.id;
      }
    }
    store.save(data);
    closeModal();
    render();
  }

  function openMeeting(id) {
    var meeting = id ? findMeeting(id) : {
      title: "",
      type: "Общая",
      date: today(),
      decision: "",
      task: "",
      ownerId: "emp_director",
      participantIds: [],
      functionIds: ["fn_ops"],
      directionIds: [],
      scope: "center",
      start: null,
      end: null
    };
    var html = '<form id="meetingForm"><h2 id="modal-title">Планёрка</h2><p id="form-error" class="form-error" role="alert"></p>' +
      field("Название", '<input name="title" required value="' + esc(meeting.title) + '">') +
      field("Тип", '<select name="type">' + optionList(model.MEETING_TYPES, meeting.type) + "</select>") +
      field("Дата", '<input name="date" type="date" required value="' + esc(meeting.date) + '">') +
      intervalFields(meeting) +
      field("Решение", '<textarea name="decision" required>' + esc(meeting.decision) + "</textarea>") +
      directionFieldset(meeting) +
      peopleFieldset(meeting) +
      '<div class="toolbar"><button type="submit">Сохранить</button><button type="button" class="secondary" data-action="close-modal">Отмена</button></div></form>';
    openModal(html);
    document.getElementById("meetingForm").dataset.id = meeting.id || "";
  }

  function saveMeetingForm(form) {
    var relations = collectRelations(form);
    var patch = {
      title: form.title.value.trim(),
      type: form.type.value,
      date: form.date.value,
      decision: form.decision.value.trim(),
      ownerId: form.ownerId.value,
      participantIds: relations.participantIds,
      functionIds: relations.functionIds,
      directionIds: relations.directionIds,
      scope: relations.directionIds.length ? relations.scope : "center"
    };
    if (!patch.title || !patch.decision) {
      showFormError("Заполните название и решение.");
      return;
    }
    var intervalError = applyInterval(findMeeting(form.dataset.id) || {}, form, patch);
    if (intervalError) {
      showFormError(intervalError);
      return;
    }
    if (form.dataset.id) {
      data.meetings = data.meetings.map(function (meeting) {
        return meeting.id === form.dataset.id ? Object.assign({}, meeting, patch) : meeting;
      });
    } else {
      data.meetings.push(Object.assign({ id: model.uid(), task: "" }, patch));
    }
    store.save(data);
    closeModal();
    render();
  }

  function openRecord(id) {
    var meta = model.MODULES[state.page];
    var existing = id ? findRecord(id) : null;
    var record = existing || {
      category: meta ? meta[0] : "",
      title: "",
      description: "",
      who: model.ROLES[0],
      date: today(),
      status: "Запланирована",
      plan: "",
      fact: "",
      source: "",
      directionIds: [],
      scope: "direction",
      functionIds: [],
      ownerId: "",
      participantIds: [],
      dir: ""
    };
    var html = '<form id="recordForm"><h2 id="modal-title">' + esc(typeLabel(record.category)) + '</h2><p id="form-error" class="form-error" role="alert"></p>' +
      field("Название", '<input name="title" required value="' + esc(record.title) + '">') +
      directionFieldset(record) +
      field("Роль", '<select name="who">' + optionList(model.ROLES, record.who || model.ROLES[0]) + "</select>") +
      peopleFieldset(record) +
      field("Срок", '<input name="date" type="date" required value="' + esc(record.date) + '">') +
      field("Описание / каналы / результат", '<textarea name="description">' + esc(record.description || "") + "</textarea>") +
      field("Статус", '<select name="status">' + optionList(model.STATUSES, model.mapStatus(record.status) || record.status || "Запланирована") + "</select>") +
      field("План (показатель и единица)", '<input name="plan" value="' + esc(record.plan || "") + '">') +
      field("Факт", '<input name="fact" value="' + esc(record.fact || "") + '">') +
      field("Источник факта", '<input name="source" value="' + esc(record.source || "") + '">') +
      '<div class="toolbar"><button type="submit">Сохранить</button><button type="button" class="secondary" data-action="close-modal">Отмена</button></div></form>';
    openModal(html);
    document.getElementById("recordForm").dataset.id = existing ? existing.id : "";
    document.getElementById("recordForm").dataset.category = record.category;
  }

  function typeLabel(category) {
    var found = Object.keys(model.MODULES).map(function (key) { return model.MODULES[key]; })
      .find(function (item) { return item[0] === category; });
    return found ? found[1] : "Запись";
  }

  function saveRecordForm(form) {
    var relations = collectRelations(form);
    if (!relations.directionIds.length && !relations.center) {
      showFormError("Выберите направление или «Весь центр».");
      return;
    }
    var patch = {
      title: form.title.value.trim(),
      description: form.description.value.trim(),
      who: form.who.value,
      ownerId: form.ownerId.value,
      date: form.date.value,
      status: form.status.value,
      plan: form.plan.value.trim(),
      fact: form.fact.value.trim(),
      source: form.source.value.trim(),
      directionIds: relations.directionIds,
      scope: relations.scope,
      participantIds: relations.participantIds,
      functionIds: relations.functionIds,
      dir: relations.dir,
      category: form.dataset.category
    };
    if (!patch.title) {
      showFormError("Заполните название.");
      return;
    }
    if (form.dataset.id) {
      data.records = data.records.map(function (record) {
        return record.id === form.dataset.id ? Object.assign({}, record, patch) : record;
      });
    } else {
      data.records.push(Object.assign({ id: model.uid(), legacyStatus: "" }, patch));
    }
    store.save(data);
    closeModal();
    render();
  }

  function openByKind(kind, id) {
    if (kind === "task") openTask(id);
    else if (kind === "meeting") openMeeting(id);
    else if (kind === "record") openRecord(id);
  }

  async function removeTask(id) {
    var agreed = await askConfirm("Удалить задачу?");
    if (!agreed) return;
    data.tasks = data.tasks.filter(function (task) { return task.id !== id; });
    store.save(data);
    closeModal();
    render();
  }

  async function importV3() {
    var probe = store.readV3();
    if (!probe.ok) {
      window.alert("В этом браузере нет читаемого снимка V3. Ключ glagol-demo-v1 не изменялся.");
      return;
    }
    var agreed = await askConfirm("Перенести записи из снимка V3 в эту версию? Ключ glagol-demo-v1 не изменится. Совпавшие идентификаторы обновятся, остальные записи этой версии сохранятся.");
    if (!agreed) return;
    var result = store.importV3(data);
    data = result.data;
    render();
    window.alert("Импорт завершён: задачи " + result.incoming.tasks.length + ", планёрки " + result.incoming.meetings.length + ", записи разделов " + result.incoming.records.length + ". Исходный ключ не изменялся.");
  }

  async function restoreDemo() {
    var agreed = await askConfirm("Заменить данные этой версии начальным демонстрационным набором? Ключ glagol-demo-v1 не изменится.");
    if (!agreed) return;
    data = store.save(model.createSeed(today()));
    render();
  }

  function onClick(event) {
    var actionNode = event.target.closest("[data-action]");
    if (!actionNode) {
      var link = event.target.closest("#site-nav a");
      if (link && window.matchMedia("(max-width: 768px)").matches) {
        document.getElementById("site-nav").classList.remove("is-open");
        document.getElementById("nav-toggle").setAttribute("aria-expanded", "false");
      }
      return;
    }
    var action = actionNode.getAttribute("data-action");
    var id = actionNode.getAttribute("data-id");
    if (action === "new-task") openTask(null, null);
    else if (action === "new-meeting") openMeeting(null);
    else if (action === "new-record") openRecord(null);
    else if (action === "open-item") openByKind(actionNode.getAttribute("data-kind"), id);
    else if (action === "close-modal") closeModal();
    else if (action === "delete-task") removeTask(id);
    else if (action === "meeting-task") {
      var meeting = findMeeting(id);
      if (!meeting || (meeting.task && findTask(meeting.task))) return;
      openTask(null, {
        title: meeting.decision,
        dir: "Весь центр",
        scope: "center",
        directionIds: [],
        who: "Директор",
        ownerId: "emp_director",
        date: meeting.date,
        status: "Запланирована",
        owner: false,
        category: "Операционная работа",
        meetingId: meeting.id,
        link: ""
      });
    } else if (action === "record-task") {
      var record = findRecord(id);
      if (!record) return;
      openTask(null, {
        title: record.title,
        dir: record.dir,
        scope: record.scope,
        directionIds: (record.directionIds || []).slice(),
        who: record.who,
        ownerId: record.ownerId,
        functionIds: (record.functionIds || []).slice(),
        participantIds: [],
        date: record.date,
        status: "Запланирована",
        owner: false,
        category: record.category,
        link: record.id
      });
    }     else if (action === "import-v3") importV3();
    else if (action === "restore-demo") restoreDemo();
    else if (action === "reset-filters") {
      state.cal.employees = [];
      state.cal.directions = [];
      state.cal.functions = [];
      state.cal.statuses = [];
      state.cal.types = [];
      render();
    }
    else if (action === "cal-prev") { calendar.shift(state.cal, -1); render(); }
    else if (action === "cal-next") { calendar.shift(state.cal, 1); render(); }
    else if (action === "cal-today") { state.cal.cursor = today(); state.cal.openDay = null; render(); }
    else if (action === "toggle-day") {
      var day = actionNode.getAttribute("data-day");
      state.cal.openDay = state.cal.openDay === day ? null : day;
      render();
    }
  }

  function onChange(event) {
    var target = event.target;
    if (target.id === "filter-direction") {
      state.direction = target.value;
      writeTaskHash();
      return;
    }
    if (target.id === "filter-status") {
      state.status = target.value;
      writeTaskHash();
      return;
    }
    if (target.id === "module-direction") {
      state.moduleDirection = target.value;
      location.hash = state.page + (state.moduleDirection ? "?md=" + encodeURIComponent(state.moduleDirection) : "");
      return;
    }
    if (target.name === "view" && target.checked) {
      state.cal.view = target.value;
      state.cal.openDay = null;
      render();
      return;
    }
    if (target.id === "cursor-date" && target.value) {
      state.cal.cursor = target.value;
      state.cal.openDay = null;
      render();
      return;
    }
    if (target.closest("#view") && ["cal-employee", "cal-direction", "cal-fn", "cal-status", "cal-kind"].indexOf(target.name) !== -1) {
      readCalendarFilters();
      render();
    }
  }

  function onInput(event) {
    if (event.target.id !== "task-search") return;
    state.query = event.target.value;
    var results = document.getElementById("results");
    if (results) results.innerHTML = taskTable(visibleTasks());
  }

  function onSubmit(event) {
    var form = event.target;
    if (form.id === "taskForm" || form.id === "meetingForm" || form.id === "recordForm") {
      event.preventDefault();
      if (form.id === "taskForm") saveTaskForm(form);
      else if (form.id === "meetingForm") saveMeetingForm(form);
      else saveRecordForm(form);
    }
  }

  function bind() {
    document.body.addEventListener("click", onClick);
    document.body.addEventListener("change", onChange);
    document.body.addEventListener("input", onInput);
    document.body.addEventListener("submit", onSubmit);
    document.getElementById("nav-toggle").addEventListener("click", function () {
      var nav = document.getElementById("site-nav");
      var open = nav.classList.toggle("is-open");
      this.setAttribute("aria-expanded", open ? "true" : "false");
    });
    window.addEventListener("hashchange", function () {
      parseHash();
      closeModal();
      render();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      var confirmBox = document.getElementById("confirm");
      if (confirmBox.open) {
        document.getElementById("confirm-no").click();
        return;
      }
      if (document.getElementById("modal").open) closeModal();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("demo-note").textContent = "Демонстрационные данные. Эта версия хранится отдельно в ключе glagol-proto-v4. Переключение разделов не является авторизацией. Один браузер, без синхронизации.";
    document.getElementById("foot").textContent = "Образовательный центр «Глаголь». Учебный прототип V4. Локальные файлы Manrope, Golos Text и Inter в проекте не найдены: интерфейс использует системный шрифт. Полный финансовый контур, сервер, CRM и нейропомощник на этом этапе не подключены.";
    bind();
    if (!location.hash) location.hash = "overview";
    else {
      parseHash();
      render();
    }
  });
})();
