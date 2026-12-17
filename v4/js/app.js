/* Главный контроллер «Планёрки» V4: 16 разделов, единый источник данных, календарь, история, навигация. */
(function () {
  var model = window.Planerka.model;
  var store = window.Planerka.store;
  var calendar = window.Planerka.calendar;
  var modals = window.Planerka.modals;
  var icon = window.Planerka.icons.icon;

  var data = store.load();
  var navStack = [];

  var state = {
    page: "overview",
    overviewPeriod: "all",
    overviewFrom: model.addDays(model.moscowToday(), -30),
    overviewTo: model.moscowToday(),
    tasksTab: "list",
    histFrom: model.addDays(model.moscowToday(), -30),
    histTo: model.addDays(model.moscowToday(), 30),
    histEmp: "",
    histDir: "",
    query: "",
    direction: "",
    status: "",
    employee: "",
    priority: "",
    late: false,
    openOnly: false,
    due: "",
    from: "",
    to: "",
    blocker: false,
    ownerOnly: false,
    link: "",
    moduleDirection: "",
    channelsTab: "plan",
    pubChannel: "",
    pubStatus: "",
    pubEmp: "",
    finTab: "consolidated",
    cal: {
      cursor: model.moscowToday(),
      view: window.matchMedia("(max-width: 767px)").matches ? "list" : "week",
      rangeFrom: model.startOfWeek(model.moscowToday()),
      rangeTo: model.addDays(model.startOfWeek(model.moscowToday()), 13),
      openDay: null,
      employees: [],
      roleMode: "all",
      directions: [],
      functions: [],
      statuses: [],
      types: [],
      recordId: ""
    }
  };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function today() { return model.moscowToday(); }

  function pageTitle(id) {
    var found = model.PAGES.find(function (p) { return p[0] === id; });
    return found ? found[1] : "Обзор";
  }

  function toast(message, isError) {
    var region = document.getElementById("toast-region");
    if (!region) return;
    var node = document.createElement("div");
    node.className = "toast" + (isError ? " error" : "");
    node.textContent = message;
    region.appendChild(node);
    setTimeout(function () { node.remove(); }, 2800);
  }

  function snapshotNav(label) {
    return {
      hash: location.hash || ("#" + state.page),
      label: label || pageTitle(state.page),
      overviewPeriod: state.overviewPeriod,
      overviewFrom: state.overviewFrom,
      overviewTo: state.overviewTo,
      tasksTab: state.tasksTab,
      channelsTab: state.channelsTab,
      finTab: state.finTab,
      cal: JSON.parse(JSON.stringify(state.cal))
    };
  }

  function pushNavAndGo(targetHash) {
    navStack.push(snapshotNav(pageTitle(state.page)));
    if (navStack.length > 12) navStack.shift();
    location.hash = targetHash.replace(/^#/, "");
  }

  function goBack() {
    var prev = navStack.pop();
    if (!prev) return;
    state.overviewPeriod = prev.overviewPeriod;
    state.overviewFrom = prev.overviewFrom;
    state.overviewTo = prev.overviewTo;
    state.tasksTab = prev.tasksTab;
    state.channelsTab = prev.channelsTab;
    state.finTab = prev.finTab;
    state.cal = prev.cal;
    if (location.hash === prev.hash) {
      parseHash();
      render();
    } else {
      location.hash = prev.hash.replace(/^#/, "");
    }
  }

  function statusChip(status) {
    var label = model.mapStatus(status) || status || "без статуса";
    return '<span class="status" data-status="' + esc(label) + '">' + esc(label) + "</span>";
  }

  function priorityChip(priority) {
    if (!priority) return "";
    return '<span class="priority" data-priority="' + esc(priority) + '">' + esc(priority) + "</span>";
  }

  function dirChips(entity) {
    return model.directionLabels(entity).map(function (label) {
      var tone = "center";
      model.DIRECTIONS.forEach(function (d) { if (d.name === label) tone = d.id; });
      return '<span class="chip" data-tone="' + esc(tone) + '">' + esc(label) + "</span>";
    }).join("");
  }

  function formatMoney(val) {
    if (val === null || val === undefined || val === "") return '<span class="muted">не задано</span>';
    return '<span class="num">' + Number(val).toLocaleString("ru-RU") + " ₽</span>";
  }

  function peopleLine(entity, kind) {
    if (kind === "publication") {
      var parts = [];
      if (entity.authorId) parts.push("Автор: " + model.employeeName(entity.authorId));
      if (entity.approverId) parts.push("Согл.: " + model.employeeName(entity.approverId));
      if (entity.publisherId) parts.push("Публ.: " + model.employeeName(entity.publisherId));
      return parts.join(" · ") || "Роли не назначены";
    }
    var owner = model.employeeName(entity.ownerId) || "не назначен";
    var text = owner + (entity.who ? " (" + entity.who + ")" : "");
    var parts2 = (entity.participantIds || []).map(model.employeeName).filter(Boolean);
    if (parts2.length) text += " · +" + parts2.join(", ");
    return text;
  }

  function whenLine(entity, kind) {
    var bits = [];
    if (entity.start && entity.end) {
      bits.push(calendar.clock(entity.start) + "–" + calendar.clock(entity.end));
    } else {
      bits.push("Без времени");
    }
    if (kind === "meeting") bits.push(entity.date ? calendar.formatShortDay(entity.date) + " · планёрка" : "Планёрка");
    else if (kind === "publication") bits.push("Публ.: " + (entity.date ? calendar.formatShortDay(entity.date) : "не задана"));
    else if (entity.date) bits.push((kind === "task" ? "Срок: " : "Дата: ") + calendar.formatShortDay(entity.date));
    else bits.push("Дата не задана");
    return bits.join(" · ");
  }

  function entryCard(entity, kind) {
    var overdue = kind === "task" && model.isOverdue(entity, today());
    var vType = kind === "record" && entity.category === "Мероприятия" ? "event" : kind;
    var kindLabel = kind === "meeting" ? "Планёрка · " + (entity.type || "")
      : (kind === "publication" ? ((model.channelById(data, entity.channelId) || {}).name || "Публикация")
      : (kind === "record" ? (entity.category || "Запись") : "Задача"));
    return (
      '<article class="entry' + (overdue ? " is-overdue" : "") + '" data-kind="' + esc(vType) + '">' +
        '<div class="entry-head">' +
          '<button type="button" class="entry-title" data-action="open-item" data-kind="' + esc(kind) + '" data-id="' + esc(entity.id) + '">' + esc(entity.title || "Без названия") + "</button>" +
          '<div class="badge-row">' +
            '<span class="type-pill" data-type="' + esc(vType) + '">' + esc(kindLabel) + "</span>" +
            statusChip(entity.status) +
            priorityChip(entity.priority) +
            (overdue ? '<span class="flag">Просрочена</span>' : "") +
            (entity.owner ? '<span class="flag owner">Собственник</span>' : "") +
            (entity.risk ? '<span class="flag">Риск</span>' : "") +
            (entity.blocked ? '<span class="flag block">Блокировка</span>' : "") +
          "</div>" +
        "</div>" +
        '<p class="entry-meta">' + esc(peopleLine(entity, kind)) + " · " + esc(whenLine(entity, kind)) + "</p>" +
        '<div class="chips">' + dirChips(entity) + "</div>" +
        (entity.blocker ? '<p class="entry-blocker">Препятствие: ' + esc(entity.blocker) + "</p>" : "") +
      "</article>"
    );
  }

  function taskFilters() {
    return {
      query: state.query,
      direction: state.direction,
      status: state.status,
      employee: state.employee,
      priority: state.priority,
      late: state.late,
      open: state.openOnly,
      due: state.due,
      from: state.from,
      to: state.to,
      blocker: state.blocker,
      owner: state.ownerOnly,
      link: state.link
    };
  }

  function visibleTasks() {
    return data.tasks.filter(function (task) {
      return model.matchesTaskFilters(task, taskFilters(), today());
    });
  }

  function taskTable(tasks) {
    var rows = tasks.map(function (task) {
      var late = model.isOverdue(task, today());
      var linkedRec = task.link ? data.records.find(function (r) { return r.id === task.link; }) : null;
      var linkedMt = task.meetingId ? data.meetings.find(function (m) { return m.id === task.meetingId; }) : null;
      var linkedPub = task.publicationId ? data.publications.find(function (p) { return p.id === task.publicationId; }) : null;
      var linkHtml = "";
      if (linkedRec) linkHtml += ' <button type="button" class="ghost sm" data-action="open-item" data-kind="record" data-id="' + esc(linkedRec.id) + '">↗ ' + esc(linkedRec.title) + "</button>";
      if (linkedMt) linkHtml += ' <button type="button" class="ghost sm" data-action="open-item" data-kind="meeting" data-id="' + esc(linkedMt.id) + '">↗ ' + esc(linkedMt.title) + "</button>";
      if (linkedPub) linkHtml += ' <button type="button" class="ghost sm" data-action="open-item" data-kind="publication" data-id="' + esc(linkedPub.id) + '">↗ ' + esc(linkedPub.title) + "</button>";
      var moved = task.originalDate && task.date && task.originalDate !== task.date
        ? '<span class="row-sub">Перенос с ' + esc(task.originalDate) + "</span>"
        : "";
      return (
        "<tr>" +
          "<td>" +
            '<button type="button" class="row-title" data-action="open-item" data-kind="task" data-id="' + esc(task.id) + '">' + esc(task.title) + "</button>" +
            '<div class="chips" style="margin-top:4px;">' + dirChips(task) +
              (task.category ? '<span class="tag">' + esc(task.category) + "</span>" : "") +
              (task.owner ? '<span class="flag owner">Собственник</span>' : "") +
            "</div>" +
            (linkHtml ? '<div style="margin-top:2px;">' + linkHtml + "</div>" : "") +
          "</td>" +
          "<td>" + esc(peopleLine(task, "task")) + "</td>" +
          '<td class="num ' + (late ? "late" : "") + '">' + esc(task.date || "—") +
            (task.start ? '<span class="row-sub">' + esc(calendar.clock(task.start) + "–" + calendar.clock(task.end)) + "</span>" : "") +
            (late ? '<span class="row-sub late">Просрочено</span>' : "") + moved +
          "</td>" +
          '<td><div class="badge-row">' + statusChip(task.status) + priorityChip(task.priority) +
            (task.risk ? '<span class="flag">Риск</span>' : "") +
            (task.blocked ? '<span class="flag block">Блокировка</span>' : "") +
          "</div></td>" +
          '<td><button type="button" class="secondary sm" data-action="open-item" data-kind="task" data-id="' + esc(task.id) + '">Открыть</button></td>' +
        "</tr>"
      );
    }).join("");
    return '<div class="table-scroll"><table class="data"><thead><tr><th>Задача и связи</th><th>Ответственный</th><th>Срок</th><th>Статус и признаки</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" class="empty">Нет задач по выбранным условиям.</td></tr>') + "</tbody></table></div>";
  }

  function overviewRange() {
    var d = today();
    if (state.overviewPeriod === "today") return { from: d, to: d };
    if (state.overviewPeriod === "week") {
      var s = model.startOfWeek(d);
      return { from: s, to: model.addDays(s, 6) };
    }
    if (state.overviewPeriod === "month") {
      var first = d.slice(0, 7) + "-01";
      var next = model.addMonths(first, 1);
      return { from: first, to: model.addDays(next, -1) };
    }
    if (state.overviewPeriod === "custom") return { from: state.overviewFrom, to: state.overviewTo };
    return { from: "", to: "" };
  }

  /* ---------- 1. ОБЗОР РУКОВОДИТЕЛЯ ---------- */
  function renderOverview() {
    var day = today();
    var range = overviewRange();
    var qPeriod = (range.from ? "&from=" + range.from : "") + (range.to ? "&to=" + range.to : "");
    var scopedTasks = data.tasks.filter(function (t) { return model.inPeriod(t.date, range.from, range.to); });

    var priorityTasks = scopedTasks.filter(function (t) { return !model.isClosed(t.status) && ["Высокий", "Критический"].indexOf(t.priority) !== -1; });
    var overdue = scopedTasks.filter(function (t) { return model.isOverdue(t, day); });
    var inWork = scopedTasks.filter(function (t) { return model.mapStatus(t.status) === "В работе"; });
    var approvals = scopedTasks.filter(function (t) { return model.mapStatus(t.status) === "На согласовании"; });
    var rework = scopedTasks.filter(function (t) { return model.mapStatus(t.status) === "Требует доработки"; });
    var done = scopedTasks.filter(function (t) { return model.mapStatus(t.status) === "Выполнена"; });
    var blockers = scopedTasks.filter(function (t) { return !model.isClosed(t.status) && (t.blocker || t.blocked || t.risk); });
    var owners = scopedTasks.filter(function (t) { return t.owner && !model.isClosed(t.status); });

    var meetings = data.meetings.filter(function (m) {
      return range.from ? model.inPeriod(m.date, range.from, range.to) : m.date >= day;
    }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });

    var events = data.records.filter(function (r) {
      return r.category === "Мероприятия" && !model.isClosed(r.status) && (range.from ? model.inPeriod(r.date, range.from, range.to) : r.date >= day);
    }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });

    var pubs = data.publications.filter(function (p) {
      return p.status !== "Отменена" && (range.from ? model.inPeriod(p.date, range.from, range.to) : p.date >= day);
    }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });

    var attention = scopedTasks.filter(function (t) {
      return model.isOverdue(t, day) || (t.owner && !model.isClosed(t.status));
    });

    var periodBar =
      '<div class="toolbar between" style="margin-bottom:14px;">' +
        '<div class="seg-group" role="group" aria-label="Период обзора">' +
          [["all", "Всё время"], ["today", "Сегодня"], ["week", "Неделя"], ["month", "Месяц"], ["custom", "Период"]].map(function (p) {
            return '<button type="button" class="seg-btn' + (state.overviewPeriod === p[0] ? " is-active" : "") + '" data-action="ov-period" data-val="' + p[0] + '">' + p[1] + "</button>";
          }).join("") +
        "</div>" +
        (state.overviewPeriod === "custom"
          ? '<div class="toolbar"><label class="field inline"><span>с</span><input type="date" id="ov-from" value="' + esc(state.overviewFrom) + '"></label><label class="field inline"><span>по</span><input type="date" id="ov-to" value="' + esc(state.overviewTo) + '"></label></div>'
          : '<div class="toolbar"><button type="button" class="secondary sm" data-action="go-push" data-href="#tasks?tab=history">' + icon("history") + ' История работы</button><button type="button" class="secondary sm" data-action="go-push" data-href="#calendar">' + icon("calendar") + " Календарь</button></div>") +
      "</div>";

    var kpis = [
      ["Приоритетные задачи", priorityTasks.length, "#tasks?priority=high&open=1" + qPeriod, "tone-rework", "Высокий и критический"],
      ["Просрочено", overdue.length, "#tasks?late=1" + qPeriod, "tone-danger", "Открытые задачи"],
      ["В работе", inWork.length, "#tasks?status=" + encodeURIComponent("В работе") + qPeriod, "tone-info", "Текущее исполнение"],
      ["На согласовании", approvals.length, "#tasks?status=" + encodeURIComponent("На согласовании") + qPeriod, "tone-approval", "Ждут решения"],
      ["Требуют доработки", rework.length, "#tasks?status=" + encodeURIComponent("Требует доработки") + qPeriod, "tone-rework", "Возвращены"],
      ["Выполнено", done.length, "#tasks?status=" + encodeURIComponent("Выполнена") + qPeriod, "tone-success", "Завершённые"],
      ["Препятствия и риски", blockers.length, "#tasks?blocker=1" + qPeriod, "tone-warning", "Блокировки и риски"],
      ["Решения собственников", owners.length, "#owners", "tone-approval", "Очередь собственников"]
    ];

    var kpiHtml = '<div class="kpi-grid">' + kpis.map(function (k) {
      return '<button type="button" class="kpi-card ' + k[3] + '" data-action="go-push" data-href="' + esc(k[2]) + '">' +
        '<span class="kpi-label">' + esc(k[0]) + "</span>" +
        '<strong class="kpi-val">' + k[1] + "</strong>" +
        '<span class="kpi-sub">' + esc(k[4]) + "</span>" +
      "</button>";
    }).join("") + "</div>";

    var dirBars = '<div class="bars">' + model.DIRECTIONS.map(function (dir) {
      var list = scopedTasks.filter(function (t) { return (t.directionIds || []).indexOf(dir.id) !== -1; });
      var doneCount = list.filter(function (t) { return model.mapStatus(t.status) === "Выполнена"; }).length;
      var openCount = list.filter(function (t) { return !model.isClosed(t.status); }).length;
      var pct = list.length ? Math.round(100 * doneCount / list.length) : 0;
      return '<div class="bar-row">' +
        '<button type="button" class="row-title" style="flex:1 1 auto;" data-action="go-push" data-href="#tasks?direction=' + dir.id + qPeriod + '">' +
          '<span class="bar-meta"><b>' + esc(dir.name) + "</b><small>Выполнено " + doneCount + " из " + list.length + " · открытых: " + openCount + "</small></span>" +
        "</button>" +
        '<span class="bar-track" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' +
        '<button type="button" class="ghost sm" data-action="cal-jump" data-dir="' + dir.id + '" title="Открыть направление в календаре">' + icon("calendar") + "</button>" +
      "</div>";
    }).join("") + "</div>";

    var planFactRows = data.records.map(function (r) {
      return '<tr><td><button type="button" class="row-title" data-action="open-item" data-kind="record" data-id="' + esc(r.id) + '">' + esc(r.title) + '</button><span class="row-sub">' + esc(r.category) + " · " + esc(model.directionLabels(r).join(", ")) + "</span></td>" +
        "<td>" + esc(r.plan || "не задан") + "</td>" +
        "<td>" + esc(r.fact || "не внесён") + "</td>" +
        "<td>" + statusChip(r.status) + "</td></tr>";
    }).join("");

    return periodBar + kpiHtml +
      '<div class="panel-grid">' +
        '<section class="panel"><div class="panel-head"><h2>Результаты по направлениям</h2><button type="button" class="ghost sm" data-action="go-push" data-href="#directions">Все 5 →</button></div>' + dirBars + "</section>" +
        '<section class="panel"><div class="panel-head"><h2>Ближайшие планёрки</h2><button type="button" class="ghost sm" data-action="go-push" data-href="#meetings">Раздел →</button></div>' +
          (meetings.length ? meetings.slice(0, 4).map(function (m) { return entryCard(m, "meeting"); }).join("") : '<p class="empty">Ближайших планёрок в выбранном периоде нет.</p>') +
        "</section>" +
      "</div>" +
      '<div class="panel-grid">' +
        '<section class="panel"><div class="panel-head"><h2>Мероприятия</h2><button type="button" class="ghost sm" data-action="go-push" data-href="#events">Все →</button></div>' +
          (events.length ? events.slice(0, 4).map(function (e) { return entryCard(e, "record"); }).join("") : '<p class="empty">Предстоящих мероприятий нет.</p>') +
        "</section>" +
        '<section class="panel"><div class="panel-head"><h2>Ближайшие публикации</h2><button type="button" class="ghost sm" data-action="go-push" data-href="#channels">Каналы →</button></div>' +
          (pubs.length ? pubs.slice(0, 4).map(function (p) { return entryCard(p, "publication"); }).join("") : '<p class="empty">Запланированных публикаций нет.</p>') +
        "</section>" +
      "</div>" +
      '<section class="panel"><div class="panel-head"><h2>Требуют внимания</h2><span class="muted" style="font-size:12px;">Просроченные задачи и вопросы собственников</span></div>' + taskTable(attention) + "</section>" +
      '<section class="panel"><div class="panel-head"><h2>План и факт по разделам</h2><span class="muted" style="font-size:12px;">По фактическим данным записей</span></div>' +
        '<div class="table-scroll"><table class="data"><thead><tr><th>Запись / раздел</th><th>План</th><th>Факт</th><th>Статус</th></tr></thead><tbody>' + planFactRows + "</tbody></table></div>" +
      "</section>";
  }

  /* ---------- 2. НАПРАВЛЕНИЯ ДЕЯТЕЛЬНОСТИ ---------- */
  function renderDirections() {
    var finRows = model.consolidatedFinance(data);
    var totalOpen = data.tasks.filter(function (t) { return !model.isClosed(t.status); }).length;
    var totalCampaigns = data.records.filter(function (r) { return r.category === "Маркетинг и набор"; }).length;
    var totalEvents = data.records.filter(function (r) { return r.category === "Мероприятия"; }).length;

    var summary =
      '<div class="kpi-grid">' +
        '<button type="button" class="kpi-card" data-action="go-push" data-href="#tasks?open=1"><span class="kpi-label">Открытые задачи центра</span><strong class="kpi-val">' + totalOpen + '</strong><span class="kpi-sub">Уникальные задачи без дублей</span></button>' +
        '<button type="button" class="kpi-card tone-info" data-action="go-push" data-href="#marketing"><span class="kpi-label">Кампании маркетинга</span><strong class="kpi-val">' + totalCampaigns + '</strong><span class="kpi-sub">Общий план и направления</span></button>' +
        '<button type="button" class="kpi-card tone-warning" data-action="go-push" data-href="#events"><span class="kpi-label">Мероприятия</span><strong class="kpi-val">' + totalEvents + '</strong><span class="kpi-sub">Свод центра</span></button>' +
        '<button type="button" class="kpi-card tone-pub" data-action="go-push" data-href="#channels"><span class="kpi-label">Публикации</span><strong class="kpi-val">' + data.publications.length + '</strong><span class="kpi-sub">Во всех каналах</span></button>' +
      "</div>";

    var cards = '<div class="card-grid">' + model.DIRECTIONS.map(function (dir) {
      var openCount = data.tasks.filter(function (t) { return (t.directionIds || []).indexOf(dir.id) !== -1 && !model.isClosed(t.status); }).length;
      var doneCount = data.tasks.filter(function (t) { return (t.directionIds || []).indexOf(dir.id) !== -1 && model.mapStatus(t.status) === "Выполнена"; }).length;
      var dirRecs = data.records.filter(function (r) { return (r.directionIds || []).indexOf(dir.id) !== -1; });
      var dirBudget = finRows.filter(function (r) { return r.directions.indexOf(dir.name) !== -1 && r.requested !== null; })
        .reduce(function (sum, r) { return sum + r.requested; }, 0);
      var pass = (data.directionPassports && data.directionPassports[dir.id]) || {};
      var lead = model.employeeName(pass.leadId) || "не назначен";
      return (
        '<article class="card-box">' +
          '<div class="card-box-head">' +
            '<div><h2>' + esc(dir.name) + '</h2><p class="entry-meta">Ведущий: ' + esc(lead) + "</p></div>" +
            '<span class="tag">' + openCount + " " + calendar.plural(openCount, "открытая", "открытые", "открытых") + "</span>" +
          "</div>" +
          '<div class="kv-grid">' +
            '<div class="kv-item"><small>Продукты</small><b>' + esc(pass.products ? pass.products.slice(0, 72) + (pass.products.length > 72 ? "…" : "") : "Не заполнен паспорт") + "</b></div>" +
            '<div class="kv-item"><small>Формат и возраст</small><b>' + esc(pass.ageFormat || "—") + "</b></div>" +
            '<div class="kv-item"><small>Записи и задачи</small><b>Выполнено ' + doneCount + " · разделов: " + dirRecs.length + "</b></div>" +
            '<div class="kv-item"><small>Запрошенный бюджет</small><b>' + (dirBudget ? formatMoney(dirBudget) : '<span class="muted">не задан</span>') + "</b></div>" +
          "</div>" +
          (pass.qualityNote ? '<p class="entry-meta">Качество: ' + esc(pass.qualityNote) + "</p>" : "") +
          '<div class="toolbar">' +
            '<button type="button" class="sm" data-action="go-push" data-href="#tasks?direction=' + dir.id + '">План работы</button>' +
            '<button type="button" class="secondary sm" data-action="cal-jump" data-dir="' + dir.id + '">' + icon("calendar") + " Календарь</button>" +
            '<button type="button" class="secondary sm" data-action="edit-passport" data-id="' + dir.id + '">Паспорт</button>' +
          "</div>" +
        "</article>"
      );
    }).join("") + "</div>";

    return summary + cards;
  }

  /* ---------- 3. ЗАДАЧИ И ИСТОРИЯ РАБОТЫ ---------- */
  function renderTasks() {
    var tabSwitch =
      '<div class="toolbar between" style="margin-bottom:12px;">' +
        '<div class="seg-group">' +
          '<button type="button" class="seg-btn' + (state.tasksTab === "list" ? " is-active" : "") + '" data-action="tasks-tab" data-tab="list">Список задач</button>' +
          '<button type="button" class="seg-btn' + (state.tasksTab === "history" ? " is-active" : "") + '" data-action="tasks-tab" data-tab="history">' + icon("history") + " История работы</button>" +
        "</div>" +
      "</div>";

    if (state.tasksTab === "history") return tabSwitch + renderWorkHistory();

    var dirOpts = '<option value="">Все направления</option><option value="center"' + (state.direction === "center" ? " selected" : "") + ">Весь центр</option>" +
      model.DIRECTIONS.map(function (d) { return '<option value="' + d.id + '"' + (state.direction === d.id ? " selected" : "") + ">" + esc(d.name) + "</option>"; }).join("");
    var stOpts = '<option value="">Все статусы</option>' + model.STATUSES.map(function (s) {
      return '<option value="' + esc(s) + '"' + (state.status === s ? " selected" : "") + ">" + esc(s) + "</option>";
    }).join("");
    var empOpts = '<option value="">Все сотрудники</option>' + model.EMPLOYEES.map(function (e) {
      return '<option value="' + e.id + '"' + (state.employee === e.id ? " selected" : "") + ">" + esc(e.name) + "</option>";
    }).join("");
    var prioOpts = '<option value="">Любой приоритет</option><option value="high"' + (state.priority === "high" ? " selected" : "") + ">Высокий и критический</option>" +
      model.PRIORITIES.map(function (p) { return '<option value="' + esc(p) + '"' + (state.priority === p ? " selected" : "") + ">" + esc(p) + "</option>"; }).join("");

    var hasExtra = state.late || state.openOnly || state.due || state.blocker || state.ownerOnly || state.from || state.to || state.link || state.direction || state.status || state.employee || state.priority || state.query;
    var list = visibleTasks();

    return tabSwitch +
      '<div class="cal-bar">' +
        '<div class="toolbar">' +
          '<input id="task-search" type="search" autocomplete="off" value="' + esc(state.query) + '" placeholder="Поиск по названию, препятствию, результату…" style="flex:1 1 220px;">' +
          '<select id="filter-direction" aria-label="Направление" style="width:auto;min-width:160px;">' + dirOpts + "</select>" +
          '<select id="filter-status" aria-label="Статус" style="width:auto;min-width:150px;">' + stOpts + "</select>" +
          '<select id="filter-employee" aria-label="Сотрудник" style="width:auto;min-width:150px;">' + empOpts + "</select>" +
          '<select id="filter-priority" aria-label="Приоритет" style="width:auto;min-width:140px;">' + prioOpts + "</select>" +
          (hasExtra ? '<button type="button" class="secondary sm" data-action="reset-task-filters">Сбросить</button>' : "") +
        "</div>" +
      "</div>" +
      '<p class="entry-meta" style="margin-bottom:8px;">Показано задач: <strong>' + list.length + "</strong> из " + data.tasks.length + "</p>" +
      '<div class="panel" id="results">' + taskTable(list) + "</div>";
  }

  function renderWorkHistory() {
    var h = model.computeHistory(data, state.histFrom, state.histTo, state.histEmp, state.histDir);
    var empOpts = '<option value="">Все сотрудники</option>' + model.EMPLOYEES.map(function (e) {
      return '<option value="' + e.id + '"' + (state.histEmp === e.id ? " selected" : "") + ">" + esc(e.name) + "</option>";
    }).join("");
    var dirOpts = '<option value="">Все направления</option><option value="center"' + (state.histDir === "center" ? " selected" : "") + ">Весь центр</option>" +
      model.DIRECTIONS.map(function (d) { return '<option value="' + d.id + '"' + (state.histDir === d.id ? " selected" : "") + ">" + esc(d.name) + "</option>"; }).join("");

    var bar =
      '<div class="cal-bar">' +
        '<div class="toolbar">' +
          '<label class="field inline"><span>с</span><input type="date" id="hist-from" value="' + esc(state.histFrom) + '"></label>' +
          '<label class="field inline"><span>по</span><input type="date" id="hist-to" value="' + esc(state.histTo) + '"></label>' +
          '<select id="hist-emp" aria-label="Сотрудник" style="width:auto;">' + empOpts + "</select>" +
          '<select id="hist-dir" aria-label="Направление" style="width:auto;">' + dirOpts + "</select>" +
          '<button type="button" class="secondary sm" data-action="hist-preset" data-days="7">7 дней</button>' +
          '<button type="button" class="secondary sm" data-action="hist-preset" data-days="30">30 дней</button>' +
          '<button type="button" class="secondary sm" data-action="hist-preset" data-days="0">Всё время</button>' +
        "</div>" +
      "</div>";

    var kpis =
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><span class="kpi-label">Назначено за период</span><strong class="kpi-val">' + h.tasks.length + "</strong></div>" +
        '<div class="kpi-card tone-success"><span class="kpi-label">Выполнено</span><strong class="kpi-val">' + h.done.length + "</strong></div>" +
        '<div class="kpi-card tone-danger"><span class="kpi-label">Просрочено</span><strong class="kpi-val">' + h.overdue.length + "</strong></div>" +
        '<div class="kpi-card tone-warning"><span class="kpi-label">Перенесено по сроку</span><strong class="kpi-val">' + h.rescheduled.length + "</strong></div>" +
        '<div class="kpi-card tone-rework"><span class="kpi-label">Возвращено на доработку</span><strong class="kpi-val">' + h.rework.length + "</strong></div>" +
        '<div class="kpi-card tone-warning"><span class="kpi-label">Препятствия / риски</span><strong class="kpi-val">' + h.blockers.length + "</strong></div>" +
        '<div class="kpi-card tone-info"><span class="kpi-label">С зафиксированным результатом</span><strong class="kpi-val">' + h.results.length + "</strong></div>" +
        '<div class="kpi-card tone-approval"><span class="kpi-label">Встречи и мероприятия</span><strong class="kpi-val">' + (h.meetings.length + h.events.length) + "</strong></div>" +
      "</div>";

    var rows = h.tasks.map(function (t) {
      var lastHist = (t.history || []).slice(0, 3).map(function (x) { return x.at + ": " + (x.label || x.field) + " " + x.from + " → " + x.to; }).join("<br>");
      return "<tr>" +
        '<td><button type="button" class="row-title" data-action="open-item" data-kind="task" data-id="' + esc(t.id) + '">' + esc(t.title) + "</button>" +
        '<span class="row-sub">' + esc(peopleLine(t, "task")) + "</span></td>" +
        '<td class="num">' + esc(t.originalDate || t.date) + (t.originalDate && t.originalDate !== t.date ? '<span class="row-sub late">→ ' + esc(t.date) + "</span>" : "") + "</td>" +
        "<td>" + statusChip(t.status) + "</td>" +
        "<td>" + esc(t.result || "—") + (t.blocker ? '<span class="row-sub late">Препятствие: ' + esc(t.blocker) + "</span>" : "") + "</td>" +
        '<td><small class="muted">' + (lastHist || "Изменений не зафиксировано") + "</small></td>" +
      "</tr>";
    }).join("");

    var eventsBlock =
      '<div class="panel-grid">' +
        '<section class="panel"><h2>Планёрки периода (' + h.meetings.length + ")</h2>" +
          (h.meetings.length ? h.meetings.map(function (m) { return entryCard(m, "meeting"); }).join("") : '<p class="empty">В выбранном периоде планёрок нет.</p>') +
        "</section>" +
        '<section class="panel"><h2>Мероприятия периода (' + h.events.length + ")</h2>" +
          (h.events.length ? h.events.map(function (e) { return entryCard(e, "record"); }).join("") : '<p class="empty">В выбранном периоде мероприятий нет.</p>') +
        "</section>" +
      "</div>";

    return bar + kpis +
      '<section class="panel"><h2>Детализация задач и зафиксированной истории</h2>' +
        '<div class="table-scroll"><table class="data"><thead><tr><th>Задача и сотрудник</th><th>Первонач. / тек. срок</th><th>Статус</th><th>Результат и препятствия</th><th>Журнал изменений</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="5" class="empty">За выбранный период задач нет.</td></tr>') +
        "</tbody></table></div>" +
      "</section>" + eventsBlock;
  }

  /* ---------- 4. ПОЛНОЦЕННЫЙ УПРАВЛЕНЧЕСКИЙ КАЛЕНДАРЬ ---------- */
  function renderCalendar() {
    var cal = state.cal;
    var list = calendar.filtered(data, cal);
    var visible = calendar.periodItems(list, cal);
    var tasksCount = visible.filter(function (i) { return i.kind === "task"; }).length;
    var mtCount = visible.filter(function (i) { return i.kind === "meeting"; }).length;
    var pubCount = visible.filter(function (i) { return i.kind === "publication"; }).length;
    var recCount = visible.filter(function (i) { return i.kind === "record"; }).length;

    var typeItems = [
      { id: "task", name: "Задача" },
      { id: "meeting", name: "Планёрка" },
      { id: "publication", name: "Публикация" }
    ].concat(Object.keys(model.MODULES).map(function (k) {
      return { id: "record:" + model.MODULES[k][0], name: model.MODULES[k][0] };
    }));
    var statusItems = model.STATUSES.concat(["В подготовке", "Готова", "Опубликована", "Проведена"]).map(function (s) {
      return { id: s, name: s };
    });

    var activeFilters = cal.employees.length + cal.directions.length + cal.functions.length + cal.statuses.length + cal.types.length + (cal.roleMode !== "all" ? 1 : 0) + (cal.recordId ? 1 : 0);

    var views = [["day", "День"], ["twoDays", "2 дня"], ["week", "Неделя"], ["month", "Месяц"], ["range", "Период"], ["list", "Список"]];
    var viewSwitch = '<div class="seg-group" role="group" aria-label="Режим календаря">' +
      views.map(function (v) {
        return '<button type="button" class="seg-btn' + (cal.view === v[0] ? " is-active" : "") + '" data-action="cal-view" data-view="' + v[0] + '">' + v[1] + "</button>";
      }).join("") + "</div>";

    var roleOpts = [
      ["all", "Любая роль"],
      ["owner", "Ответственный / автор"],
      ["participant", "Соисполнитель / участник"],
      ["approver", "Согласующий"],
      ["publisher", "Публикующий"]
    ].map(function (r) {
      return '<option value="' + r[0] + '"' + (cal.roleMode === r[0] ? " selected" : "") + ">" + r[1] + "</option>";
    }).join("");

    var rangePickers = cal.view === "range"
      ? '<label class="field inline"><span>с</span><input id="cal-from" type="date" value="' + esc(cal.rangeFrom) + '"></label>' +
        '<label class="field inline"><span>по</span><input id="cal-to" type="date" value="' + esc(cal.rangeTo) + '"></label>'
      : '<input id="cursor-date" type="date" aria-label="Выбрать дату" value="' + esc(cal.cursor) + '" style="width:auto;">';

    var projectTag = "";
    if (cal.recordId) {
      var ref = data.records.find(function (r) { return r.id === cal.recordId; }) ||
        data.meetings.find(function (m) { return m.id === cal.recordId; }) ||
        data.publications.find(function (p) { return p.id === cal.recordId; });
      projectTag = '<button type="button" class="secondary sm" data-action="cal-clear-record">Проект: ' + esc(ref ? ref.title : cal.recordId) + " ×</button>";
    }

    var toolbar =
      '<div class="cal-bar">' +
        '<div class="cal-row">' +
          '<div class="toolbar">' +
            '<button type="button" class="secondary sm" data-action="cal-prev" aria-label="Предыдущий период">←</button>' +
            '<button type="button" class="secondary sm" data-action="cal-today">Сегодня</button>' +
            '<button type="button" class="secondary sm" data-action="cal-next" aria-label="Следующий период">→</button>' +
            rangePickers +
            '<h2 class="cal-period-title" id="period-label">' + esc(calendar.heading(cal)) + "</h2>" +
          "</div>" +
          viewSwitch +
        "</div>" +
        '<div class="cal-row">' +
          '<div class="cal-filters">' +
            modals.multiSelect({ name: "cal-employee", prefix: "Сотрудники", placeholder: "Все", items: model.EMPLOYEES, selected: cal.employees }) +
            '<select id="cal-role" aria-label="Роль участия" style="width:auto;min-height:36px;">' + roleOpts + "</select>" +
            modals.multiSelect({ name: "cal-direction", prefix: "Направления", placeholder: "Все", items: [{ id: "center", name: "Весь центр" }].concat(model.DIRECTIONS), selected: cal.directions }) +
            modals.multiSelect({ name: "cal-fn", prefix: "Функции", placeholder: "Все", items: model.FUNCTIONS, selected: cal.functions }) +
            modals.multiSelect({ name: "cal-status", prefix: "Статусы", placeholder: "Все", items: statusItems, selected: cal.statuses }) +
            modals.multiSelect({ name: "cal-kind", prefix: "Типы", placeholder: "Все", items: typeItems, selected: cal.types }) +
            projectTag +
            (activeFilters ? '<button type="button" class="ghost sm" data-action="reset-filters">Сбросить (' + activeFilters + ")</button>" : "") +
          "</div>" +
        "</div>" +
      "</div>";

    var metaStrip =
      '<div class="cal-meta-strip">' +
        '<span id="counter" aria-live="polite">В периоде (уникальные): <strong>' +
          tasksCount + "</strong> " + calendar.plural(tasksCount, "задача", "задачи", "задач") +
          " · <strong>" + mtCount + "</strong> " + calendar.plural(mtCount, "планёрка", "планёрки", "планёрок") +
          " · <strong>" + pubCount + "</strong> " + calendar.plural(pubCount, "публикация", "публикации", "публикаций") +
          " · <strong>" + recCount + "</strong> " + calendar.plural(recCount, "запись", "записи", "записей") +
        "</span>" +
        '<div class="cal-legend">' +
          '<span class="legend-item"><i class="legend-dot" style="background:var(--info)"></i>Задача</span>' +
          '<span class="legend-item"><i class="legend-dot" style="background:var(--approval)"></i>Планёрка</span>' +
          '<span class="legend-item"><i class="legend-dot" style="background:#D97706"></i>Мероприятие</span>' +
          '<span class="legend-item"><i class="legend-dot" style="background:var(--pub)"></i>Публикация</span>' +
          '<span class="legend-item"><i class="legend-dot" style="background:var(--brand-secondary)"></i>Запись раздела</span>' +
          '<span class="legend-item"><i class="legend-dot" style="background:var(--danger)"></i>Просрочка</span>' +
        "</div>" +
      "</div>";

    return toolbar + metaStrip +
      (visible.length ? "" : '<div class="panel"><p class="empty" id="period-empty">В выбранном периоде записей нет. Измените дату или сбросьте фильтры.</p></div>') +
      '<div id="cal-board">' + renderCalendarBoard(list, cal) + "</div>";
  }

  function calPill(item, timedStyle) {
    var e = item.entity;
    var vType = calendar.visualType(item);
    var overdue = item.kind === "task" && model.isOverdue(e, today());
    var timeLabel = e.start && e.end ? calendar.clock(e.start) + "–" + calendar.clock(e.end) : "Без времени";
    var sub = timeLabel + " · " + (model.employeeName(e.ownerId || e.authorId) || e.who || model.directionLabels(e)[0]);
    var cls = "cal-pill" + (overdue ? " is-overdue" : "") + (timedStyle ? " cal-timed" : "");
    return '<button type="button" class="' + cls + '" data-type="' + esc(vType) + '" data-action="open-item" data-kind="' + esc(item.kind) + '" data-id="' + esc(item.id) + '"' + (timedStyle ? ' style="' + timedStyle + '"' : "") + ">" +
      '<span class="cal-pill-title">' + esc(e.title) + "</span>" +
      '<span class="cal-pill-sub">' + esc(sub) + "</span>" +
    "</button>";
  }

  function renderTimelineGrid(list, days) {
    var bounds = calendar.hourBounds(list, days);
    var hours = [];
    for (var h = bounds.startHour; h < bounds.endHour; h++) hours.push(h);
    var laneHeight = hours.length * 48;
    var colCls = days.length === 1 ? "cols-1" : (days.length === 2 ? "cols-2" : "cols-7");
    var todayIso = today();

    var headHtml = '<div class="cal-head-cell">МСК</div>' + days.map(function (iso) {
      return '<div class="cal-head-cell' + (iso === todayIso ? " is-today" : "") + '">' +
        '<span class="cal-head-day">' + esc(calendar.formatWeekday(iso)) + "</span>" +
        esc(calendar.formatShortDay(iso)) +
      "</div>";
    }).join("");

    var alldayHtml = '<div class="cal-allday-label">Без времени<br>и сроки</div>' + days.map(function (iso) {
      var untimed = list.filter(function (item) {
        var b = model.buckets(item.entity, iso, item.kind);
        return b.indexOf("untimed") !== -1 || b.indexOf("deadline") !== -1;
      });
      return '<div class="cal-allday-cell' + (iso === todayIso ? " is-today" : "") + '">' +
        (untimed.length ? untimed.map(function (item) { return calPill(item, ""); }).join("") : '<span class="muted" style="font-size:11px;">—</span>') +
      "</div>";
    }).join("");

    var timeCol = '<div class="cal-time-col" style="height:' + laneHeight + 'px;">' +
      hours.map(function (hr) {
        return '<div class="cal-hour-label">' + String(hr).padStart(2, "0") + ":00</div>";
      }).join("") + "</div>";

    var lanes = days.map(function (iso) {
      var timed = list.filter(function (item) { return model.intervalOn(item.entity, iso); })
        .sort(function (a, b) { return calendar.clockMinutes(a.entity.start) - calendar.clockMinutes(b.entity.start); });
      var blocks = timed.map(function (item, idx) {
        var startMin = calendar.clockMinutes(item.entity.start);
        var endMin = Math.max(startMin + 30, calendar.clockMinutes(item.entity.end));
        var top = Math.max(0, Math.round((startMin - bounds.startHour * 60) * 48 / 60));
        var height = Math.max(38, Math.round((endMin - startMin) * 48 / 60));
        var shift = (idx % 2) * 4;
        return calPill(item, "top:" + top + "px;height:" + height + "px;left:" + (4 + shift) + "px;");
      }).join("");
      return '<div class="cal-day-lane' + (iso === todayIso ? " is-today" : "") + '" style="height:' + laneHeight + 'px;">' + blocks + "</div>";
    }).join("");

    return '<div class="cal-grid-scroll"><div class="cal-grid ' + colCls + '">' + headHtml + alldayHtml + timeCol + lanes + "</div></div>";
  }

  function renderCalendarBoard(list, cal) {
    if (cal.view === "day" || cal.view === "twoDays" || cal.view === "week") {
      return renderTimelineGrid(list, calendar.periodDays(cal));
    }
    if (cal.view === "list" || cal.view === "range") {
      var days = calendar.periodDays(cal);
      var todayIso = today();
      if (cal.view === "list") {
        var iso = cal.cursor;
        var g = { interval: [], untimed: [], deadline: [] };
        list.forEach(function (item) {
          model.buckets(item.entity, iso, item.kind).forEach(function (k) { g[k].push(item); });
        });
        return [["Интервалы с временем", g.interval], ["Без указанного времени", g.untimed], ["Сроки", g.deadline]].map(function (pair) {
          return '<section class="panel"><h2>' + pair[0] + " (" + pair[1].length + ")</h2>" +
            (pair[1].length ? pair[1].map(function (i) { return entryCard(i.entity, i.kind); }).join("") : '<p class="empty">Пусто.</p>') +
          "</section>";
        }).join("");
      }
      var nonEmpty = days.filter(function (d) { return list.some(function (i) { return calendar.touches(i, d); }); });
      if (!nonEmpty.length) return "";
      return nonEmpty.map(function (d) {
        var dayItems = list.filter(function (i) { return calendar.touches(i, d); });
        return '<section class="panel"><div class="panel-head"><h2>' + esc(calendar.formatWeekday(d) + ", " + calendar.formatDay(d)) + (d === todayIso ? ' <span class="tag">Сегодня</span>' : "") + '</h2><span class="muted" style="font-size:12px;">' + dayItems.length + " зап.</span></div>" +
          dayItems.map(function (i) { return entryCard(i.entity, i.kind); }).join("") +
        "</section>";
      }).join("");
    }

    /* Месяц */
    var todayIso2 = today();
    var cells = calendar.periodDays(cal).map(function (iso) {
      var dayItems = list.filter(function (item) { return calendar.touches(item, iso); });
      var outside = iso.slice(0, 7) !== cal.cursor.slice(0, 7) ? " outside" : "";
      var mark = iso === todayIso2 ? " today" : "";
      var pressed = cal.openDay === iso ? "true" : "false";
      var chipsHtml = dayItems.slice(0, 3).map(function (item) {
        var ov = item.kind === "task" && model.isOverdue(item.entity, todayIso2);
        return '<span class="month-chip' + (ov ? " is-overdue" : "") + '" data-type="' + esc(calendar.visualType(item)) + '">' + esc(item.entity.title) + "</span>";
      }).join("");
      var more = dayItems.length > 3 ? '<span class="month-more">+ ещё ' + (dayItems.length - 3) + "</span>" : "";
      return '<button type="button" class="month-day' + outside + mark + '" data-action="toggle-day" data-day="' + iso + '" aria-pressed="' + pressed + '" aria-label="' + esc(calendar.formatDay(iso)) + '">' +
        '<span class="month-num"><span>' + Number(iso.slice(8)) + "</span>" + (dayItems.length ? '<small class="muted">' + dayItems.length + "</small>" : "") + "</span>" +
        '<div class="month-items">' + chipsHtml + "</div>" + more +
      "</button>";
    }).join("");

    var detail = "";
    if (cal.openDay) {
      var openItems = list.filter(function (item) { return calendar.touches(item, cal.openDay); });
      detail = '<section class="panel" style="margin-top:12px;"><div class="panel-head"><h2>' + esc(calendar.formatWeekday(cal.openDay) + ", " + calendar.formatDay(cal.openDay)) + '</h2><button type="button" class="sm" data-action="new-task-day" data-day="' + esc(cal.openDay) + '">+ Задача на этот день</button></div>' +
        (openItems.length ? openItems.map(function (i) { return entryCard(i.entity, i.kind); }).join("") : '<p class="empty">На этот день записей нет.</p>') +
      "</section>";
    }
    return '<div class="month-scroll"><div class="month-head"><span>пн</span><span>вт</span><span>ср</span><span>чт</span><span>пт</span><span>сб</span><span>вс</span></div><div class="month-board">' + cells + "</div></div>" + detail;
  }

  /* ---------- 5. ПЛАНЁРКИ ---------- */
  function renderMeetings() {
    if (!data.meetings.length) return '<div class="panel"><p class="empty">Планёрок пока нет.</p></div>';
    return data.meetings.map(function (mt) {
      var linked = mt.task ? data.tasks.find(function (t) { return t.id === mt.task; }) : null;
      var taskAction = linked
        ? '<button type="button" class="secondary sm" data-action="open-item" data-kind="task" data-id="' + esc(linked.id) + '">' + icon("link") + " Задача: " + esc(linked.title) + "</button>"
        : '<button type="button" class="sm" data-action="meeting-task" data-id="' + esc(mt.id) + '">Создать задачу из решения</button>';
      return (
        '<article class="panel">' +
          '<div class="panel-head">' +
            '<div><div class="badge-row" style="margin-bottom:4px;"><span class="type-pill" data-type="meeting">' + esc(mt.type) + "</span>" + statusChip(mt.status || "Запланирована") + '<span class="muted" style="font-size:12px;">' + esc(whenLine(mt, "meeting")) + "</span></div><h2>" + esc(mt.title) + "</h2></div>" +
            '<div class="toolbar"><button type="button" class="secondary sm" data-action="open-item" data-kind="meeting" data-id="' + esc(mt.id) + '">Открыть</button><button type="button" class="ghost sm" data-action="cal-jump" data-record="' + esc(mt.id) + '">' + icon("calendar") + "</button></div>" +
          "</div>" +
          '<div class="kv-grid" style="margin-bottom:10px;">' +
            '<div class="kv-item"><small>Решение</small><b>' + esc(mt.decision || "—") + "</b></div>" +
            '<div class="kv-item"><small>Ведущий и участники</small><b>' + esc(peopleLine(mt, "meeting")) + "</b></div>" +
            (mt.agenda ? '<div class="kv-item"><small>Повестка</small><span>' + esc(mt.agenda) + "</span></div>" : "") +
            (mt.questions ? '<div class="kv-item"><small>Вопросы и препятствия</small><span>' + esc(mt.questions) + "</span></div>" : "") +
            (mt.protocol ? '<div class="kv-item"><small>Протокол / итог</small><span>' + esc(mt.protocol) + "</span></div>" : "") +
          "</div>" +
          '<div class="toolbar">' + taskAction + (linked ? '<span class="tag">Задача создана</span>' : "") + "</div>" +
        "</article>"
      );
    }).join("");
  }

  /* ---------- 9. КАНАЛЫ И ПУБЛИКАЦИИ (16-Й РАЗДЕЛ) ---------- */
  function renderChannelsPage() {
    var tabs =
      '<div class="toolbar between" style="margin-bottom:12px;">' +
        '<div class="seg-group">' +
          '<button type="button" class="seg-btn' + (state.channelsTab === "plan" ? " is-active" : "") + '" data-action="ch-tab" data-tab="plan">Редакционный план (' + data.publications.length + ")</button>" +
          '<button type="button" class="seg-btn' + (state.channelsTab === "occasions" ? " is-active" : "") + '" data-action="ch-tab" data-tab="occasions">По поводам</button>' +
          '<button type="button" class="seg-btn' + (state.channelsTab === "directory" ? " is-active" : "") + '" data-action="ch-tab" data-tab="directory">Справочник каналов (' + data.channels.length + ")</button>" +
        "</div>" +
      "</div>";

    if (state.channelsTab === "directory") {
      var chCards = '<div class="card-grid">' + data.channels.map(function (ch) {
        var count = data.publications.filter(function (p) { return p.channelId === ch.id; }).length;
        return '<article class="card-box">' +
          '<div class="card-box-head"><div><h2>' + esc(ch.name) + '</h2><p class="entry-meta">' + esc(ch.platform) + " · Ответственный: " + esc(model.employeeName(ch.ownerId) || "не назначен") + "</p></div>" +
          (ch.isIndependent ? '<span class="tag">Независимый проект</span>' : statusChip(ch.active ? "Утверждён" : "Архивный")) + "</div>" +
          (ch.notes ? '<p class="entry-meta">' + esc(ch.notes) + "</p>" : "") +
          '<div class="toolbar between"><span class="muted" style="font-size:12px;">Публикаций: <strong>' + count + '</strong></span><button type="button" class="secondary sm" data-action="edit-channel" data-id="' + esc(ch.id) + '">Редактировать</button></div>' +
        "</article>";
      }).join("") + "</div>";
      return tabs + chCards;
    }

    var filteredPubs = data.publications.filter(function (p) {
      if (state.pubChannel && p.channelId !== state.pubChannel) return false;
      if (state.pubStatus && p.status !== state.pubStatus) return false;
      if (state.pubEmp && [p.authorId, p.approverId, p.publisherId].indexOf(state.pubEmp) === -1) return false;
      return true;
    });

    var filterBar =
      '<div class="cal-bar"><div class="toolbar">' +
        '<select id="pub-filter-channel" aria-label="Канал" style="width:auto;"><option value="">Все каналы</option>' +
          data.channels.map(function (c) { return '<option value="' + esc(c.id) + '"' + (state.pubChannel === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") +
        "</select>" +
        '<select id="pub-filter-status" aria-label="Статус" style="width:auto;"><option value="">Все статусы</option>' +
          model.PUB_STATUSES.map(function (s) { return '<option value="' + esc(s) + '"' + (state.pubStatus === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") +
        "</select>" +
        '<select id="pub-filter-emp" aria-label="Участник" style="width:auto;"><option value="">Все сотрудники</option>' +
          model.EMPLOYEES.map(function (e) { return '<option value="' + esc(e.id) + '"' + (state.pubEmp === e.id ? " selected" : "") + ">" + esc(e.name) + "</option>"; }).join("") +
        "</select>" +
      "</div></div>";

    if (state.channelsTab === "occasions") {
      var groups = {};
      filteredPubs.forEach(function (p) {
        var key = p.occasionId || p.id;
        groups[key] = groups[key] || { occasion: p.occasion || p.title, eventDate: p.eventDate, items: [] };
        groups[key].items.push(p);
      });
      var occHtml = Object.keys(groups).map(function (k) {
        var g = groups[k];
        var first = g.items[0];
        return '<section class="panel"><div class="panel-head"><div><h2>' + esc(g.occasion) + "</h2>" +
          (g.eventDate ? '<p class="entry-meta">Дата события: ' + esc(calendar.formatDay(g.eventDate)) + "</p>" : "") +
          '</div><button type="button" class="secondary sm" data-action="adapt-pub" data-id="' + esc(first.id) + '">+ Адаптация на другую площадку</button></div>' +
          g.items.map(function (p) { return entryCard(p, "publication"); }).join("") +
        "</section>";
      }).join("");
      return tabs + filterBar + (occHtml || '<div class="panel"><p class="empty">Публикаций нет.</p></div>');
    }

    var cards = filteredPubs.map(function (p) {
      var ch = model.channelById(data, p.channelId);
      var ev = p.eventId ? data.records.find(function (r) { return r.id === p.eventId; }) : null;
      return (
        '<article class="panel">' +
          '<div class="panel-head">' +
            '<div><div class="badge-row" style="margin-bottom:4px;"><span class="type-pill" data-type="publication">' + esc(ch ? ch.name : "Канал") + "</span>" + statusChip(p.status) + (p.rubric ? '<span class="tag">' + esc(p.rubric) + "</span>" : "") + (p.attachments && p.attachments.length ? '<span class="tag">' + icon("clip") + " " + p.attachments.length + "</span>" : "") + "</div>" +
            '<h2><button type="button" class="row-title" style="font-size:15px;" data-action="open-item" data-kind="publication" data-id="' + esc(p.id) + '">' + esc(p.title) + "</button></h2></div>" +
            '<div class="toolbar">' +
              '<button type="button" class="secondary sm" data-action="copy-text" data-id="' + esc(p.id) + '">' + icon("copy") + " Текст</button>" +
              '<button type="button" class="secondary sm" data-action="adapt-pub" data-id="' + esc(p.id) + '">+ Адаптация</button>' +
              '<button type="button" class="secondary sm" data-action="open-item" data-kind="publication" data-id="' + esc(p.id) + '">Открыть</button>' +
            "</div>" +
          "</div>" +
          '<p class="entry-meta"><strong>Повод:</strong> ' + esc(p.occasion) + (ev ? ' · <button type="button" class="ghost sm" data-action="open-item" data-kind="record" data-id="' + esc(ev.id) + '">Мероприятие: ' + esc(ev.title) + "</button>" : "") + "</p>" +
          '<div class="kv-grid" style="margin:8px 0;">' +
            '<div class="kv-item"><small>Дата публикации</small><b>' + esc(p.date || "не задана") + (p.start ? " · " + calendar.clock(p.start) : "") + "</b></div>" +
            '<div class="kv-item"><small>Дата мероприятия</small><b>' + esc(p.eventDate || "—") + "</b></div>" +
            '<div class="kv-item"><small>Роли подготовки</small><b>' + esc(peopleLine(p, "publication")) + "</b></div>" +
            '<div class="kv-item"><small>Ссылка и результат</small><b>' + (p.publishedUrl ? '<a href="' + esc(p.publishedUrl) + '" target="_blank" rel="noopener">Открыть публикацию ↗</a>' : '<span class="muted">ещё не опубликовано</span>') + "</b></div>" +
          "</div>" +
          (p.text ? '<p style="font-size:13px;background:var(--surface-subtle);padding:8px 10px;border-radius:6px;margin:6px 0 0;">' + esc(p.text) + "</p>" : "") +
        "</article>"
      );
    }).join("");

    return tabs + filterBar + (cards || '<div class="panel"><p class="empty">Публикаций по выбранным фильтрам нет.</p></div>');
  }

  /* ---------- 15. ФИНАНСОВЫЙ ПЛАН (КОНСОЛИДАЦИЯ БЕЗ ДУБЛЕЙ) ---------- */
  function renderFinancePage() {
    var rows = model.consolidatedFinance(data);
    var sumReq = rows.reduce(function (s, r) { return s + (r.requested || 0); }, 0);
    var sumApp = rows.reduce(function (s, r) { return s + (r.approved || 0); }, 0);
    var sumExp = rows.reduce(function (s, r) { return s + (r.expense || 0); }, 0);
    var sumPay = rows.reduce(function (s, r) { return s + (r.payment || 0); }, 0);

    var tabs =
      '<div class="toolbar between" style="margin-bottom:12px;">' +
        '<div class="seg-group">' +
          '<button type="button" class="seg-btn' + (state.finTab === "consolidated" ? " is-active" : "") + '" data-action="fin-tab" data-tab="consolidated">Свод без дублей (' + rows.length + ")</button>" +
          '<button type="button" class="seg-btn' + (state.finTab === "reports" ? " is-active" : "") + '" data-action="fin-tab" data-tab="reports">БДР / БДДС / Сезонность</button>' +
          '<button type="button" class="seg-btn' + (state.finTab === "calendar" ? " is-active" : "") + '" data-action="fin-tab" data-tab="calendar">Платёжный календарь</button>' +
          '<button type="button" class="seg-btn' + (state.finTab === "items" ? " is-active" : "") + '" data-action="fin-tab" data-tab="items">Статьи плана</button>' +
        "</div>" +
      "</div>";

    var kpis =
      '<div class="kpi-grid">' +
        '<div class="kpi-card"><span class="kpi-label">Запрошено (свод по ссылкам)</span><strong class="kpi-val">' + sumReq.toLocaleString("ru-RU") + ' ₽</strong><span class="kpi-sub">Без двойного учёта</span></div>' +
        '<div class="kpi-card tone-info"><span class="kpi-label">Утверждено</span><strong class="kpi-val">' + sumApp.toLocaleString("ru-RU") + ' ₽</strong><span class="kpi-sub">Согласованный лимит</span></div>' +
        '<div class="kpi-card tone-warning"><span class="kpi-label">Расход факт (БДР)</span><strong class="kpi-val">' + sumExp.toLocaleString("ru-RU") + ' ₽</strong><span class="kpi-sub">По введённым строкам</span></div>' +
        '<div class="kpi-card tone-success"><span class="kpi-label">Оплаты факт (БДДС)</span><strong class="kpi-val">' + sumPay.toLocaleString("ru-RU") + ' ₽</strong><span class="kpi-sub">Движение денег</span></div>' +
      "</div>";

    if (state.finTab === "items") return tabs + kpis + renderModule("finance");

    if (state.finTab === "calendar") {
      var dated = rows.slice().sort(function (a, b) { return String(a.date || "").localeCompare(String(b.date || "")); });
      var payRows = dated.map(function (r) {
        return '<tr><td class="num">' + esc(r.date || "не задана") + '</td><td><button type="button" class="row-title" data-action="open-item" data-kind="record" data-id="' + esc(r.sourceId) + '">' + esc(r.title) + "</button><span class=\"row-sub\">" + esc(r.section) + '</span></td><td>' + esc(r.periodType) + '</td><td class="num">' + formatMoney(r.approved !== null ? r.approved : r.requested) + '</td><td class="num">' + formatMoney(r.payment) + "</td></tr>";
      }).join("");
      return tabs + kpis +
        '<section class="panel"><h2>Платёжный календарь (по датам оплат и срокам статей)</h2>' +
          '<div class="table-scroll"><table class="data"><thead><tr><th>Дата</th><th>Статья / источник</th><th>Период</th><th class="num">План / утверждено</th><th class="num">Оплачено</th></tr></thead><tbody>' + payRows + "</tbody></table></div>" +
        "</section>";
    }

    if (state.finTab === "reports") {
      return tabs + kpis +
        '<div class="panel-grid">' +
          '<section class="panel"><h2>БДР и БДДС (управленческий срез)</h2>' +
            '<p class="entry-meta">Считается строго по введённым статьям разделов без додумывания остатков и бухгалтерских проводок.</p>' +
            '<div class="kv-grid" style="margin-top:10px;">' +
              '<div class="kv-item"><small>Утверждённые расходы (БДР план)</small><b>' + formatMoney(sumApp) + "</b></div>" +
              '<div class="kv-item"><small>Фактические расходы (БДР факт)</small><b>' + formatMoney(sumExp) + "</b></div>" +
              '<div class="kv-item"><small>Оплаты (БДДС факт)</small><b>' + formatMoney(sumPay) + "</b></div>" +
              '<div class="kv-item"><small>Начальный остаток / кассовый разрыв</small><b class="muted">Не задан — введите остаток при расчёте</b></div>' +
            "</div>" +
          "</section>" +
          '<section class="panel"><h2>Сезонность, 4-недельные периоды и распределение</h2>' +
            '<p class="entry-meta">Четырёхнедельные периоды оплаты обучения ведутся отдельным типом периода в карточках статей. Коэффициенты сезонности и процент распределения общих расходов не зашиваются вымышленными числами — настраиваются в правилах конкретной статьи.</p>' +
          "</section>" +
        "</div>";
    }

    var tableRows = rows.map(function (r) {
      return '<tr><td><button type="button" class="row-title" data-action="open-item" data-kind="record" data-id="' + esc(r.sourceId) + '">' + esc(r.title) + "</button>" +
        '<span class="row-sub">' + esc(r.section + " · " + r.directions.join(", ")) + (r.origin === "linked" ? " · ссылка на исходную запись" : "") + "</span></td>" +
        "<td>" + esc(r.finType) + (r.ownerApproval ? ' <span class="flag owner">Собственник</span>' : "") + "</td>" +
        '<td class="num">' + formatMoney(r.requested) + "</td>" +
        '<td class="num">' + formatMoney(r.approved) + "</td>" +
        '<td class="num">' + formatMoney(r.commitment) + "</td>" +
        '<td class="num">' + formatMoney(r.expense) + "</td>" +
        '<td class="num">' + formatMoney(r.payment) + "</td></tr>";
    }).join("");

    return tabs + kpis +
      '<section class="panel"><div class="panel-head"><h2>Консолидированный бюджет центра</h2><span class="muted" style="font-size:12px;">Нажатие открывает исходную карточку раздела</span></div>' +
        '<div class="table-scroll"><table class="data"><thead><tr><th>Статья и источник</th><th>Вид</th><th class="num">Запрошено</th><th class="num">Утверждено</th><th class="num">Обязательство</th><th class="num">Расход</th><th class="num">Платёж</th></tr></thead><tbody>' + tableRows + "</tbody></table></div>" +
      "</section>";
  }

  /* ---------- ТЕМАТИЧЕСКИЕ РАЗДЕЛЫ (V3 + РАСШИРЕНИЕ) ---------- */
  function renderTeamExtra() {
    var cards = '<div class="kpi-grid">' + model.EMPLOYEES.map(function (emp) {
      var open = data.tasks.filter(function (t) { return !model.isClosed(t.status) && model.personKeys(t, "task").indexOf(emp.id) !== -1; }).length;
      var late = data.tasks.filter(function (t) { return model.isOverdue(t, today()) && model.personKeys(t, "task").indexOf(emp.id) !== -1; }).length;
      return '<div class="card-box" style="padding:12px;">' +
        '<div><h3>' + esc(emp.name) + '</h3><p class="entry-meta">' + esc(emp.role) + " · Открыто: <strong>" + open + "</strong>" + (late ? ' · <span class="late">Просрочено: ' + late + "</span>" : "") + "</p></div>" +
        '<div class="toolbar">' +
          '<button type="button" class="secondary sm" data-action="go-push" data-href="#tasks?employee=' + emp.id + '">Задачи</button>' +
          '<button type="button" class="secondary sm" data-action="cal-jump" data-emp="' + emp.id + '">Календарь</button>' +
          '<button type="button" class="ghost sm" data-action="emp-history" data-emp="' + emp.id + '">История</button>' +
        "</div>" +
      "</div>";
    }).join("") + "</div>";
    return cards;
  }

  function renderModule(pageId) {
    var meta = model.MODULES[pageId];
    var category = meta[0];
    var records = data.records.filter(function (r) {
      if (r.category !== category) return false;
      if (!state.moduleDirection) return true;
      if (state.moduleDirection === "center") return model.directionKeys(r).indexOf("center") !== -1;
      return (r.directionIds || []).indexOf(state.moduleDirection) !== -1;
    });
    var dirOpts = '<option value="">Все направления</option><option value="center"' + (state.moduleDirection === "center" ? " selected" : "") + ">Весь центр</option>" +
      model.DIRECTIONS.map(function (d) { return '<option value="' + d.id + '"' + (state.moduleDirection === d.id ? " selected" : "") + ">" + esc(d.name) + "</option>"; }).join("");

    var body = records.map(function (r) {
      var linked = data.tasks.filter(function (t) { return t.link === r.id; });
      var m = r.meta || {};
      var extras = [];
      if (m.horizon) extras.push("Горизонт: " + m.horizon);
      if (m.audience) extras.push("Аудитория: " + m.audience);
      if (m.funnelStage) extras.push("Воронка: " + m.funnelStage);
      if (m.strategyType) extras.push("Тип: " + m.strategyType);
      if (m.platforms) extras.push("Площадки: " + m.platforms);
      if (m.eventType) extras.push(m.eventType + (m.stage ? " · " + m.stage : ""));
      if (m.location) extras.push("Место: " + m.location);
      if (m.hrType) extras.push(m.hrType + (m.shiftInfo ? " · " + m.shiftInfo : ""));
      if (m.docType) extras.push(m.docType + (m.docStatus ? " · " + m.docStatus : "") + (m.version ? " v" + m.version : ""));
      if (m.budgetPlanned) extras.push("Бюджет план: " + Number(m.budgetPlanned).toLocaleString("ru-RU") + " ₽");
      var pubCount = pageId === "events" ? data.publications.filter(function (p) { return p.eventId === r.id; }).length : 0;

      return (
        '<article class="panel">' +
          '<div class="panel-head">' +
            '<div>' +
              '<div class="badge-row" style="margin-bottom:4px;">' + dirChips(r) + statusChip(r.status) + '<span class="muted" style="font-size:12px;">' + esc(r.date + " · " + peopleLine(r, "record")) + "</span></div>" +
              '<h2><button type="button" class="row-title" style="font-size:15.5px;" data-action="open-item" data-kind="record" data-id="' + esc(r.id) + '">' + esc(r.title) + "</button></h2>" +
            "</div>" +
            '<div class="toolbar">' +
              '<button type="button" class="secondary sm" data-action="open-item" data-kind="record" data-id="' + esc(r.id) + '">Редактировать</button>' +
              '<button type="button" class="sm" data-action="record-task" data-id="' + esc(r.id) + '">+ Задача</button>' +
              (pageId === "events" ? '<button type="button" class="secondary sm" data-action="new-pub-for-event" data-id="' + esc(r.id) + '">+ Публикация' + (pubCount ? " (" + pubCount + ")" : "") + "</button>" : "") +
              '<button type="button" class="ghost sm" data-action="cal-jump" data-record="' + esc(r.id) + '" title="Показать в календаре">' + icon("calendar") + "</button>" +
            "</div>" +
          "</div>" +
          (r.description ? '<p style="margin-bottom:8px;">' + esc(r.description) + "</p>" : "") +
          (extras.length ? '<p class="entry-meta" style="margin-bottom:8px;">' + esc(extras.join(" · ")) + "</p>" : "") +
          '<p class="entry-meta" style="margin-bottom:10px;">План: <strong>' + esc(r.plan || "не задан") + "</strong> · Факт: <strong>" + esc(r.fact || "не внесён") + "</strong>" + (r.source ? " · Источник: " + esc(r.source) : "") + "</p>" +
          (linked.length ? taskTable(linked) : '<p class="empty" style="padding:4px 0;">Связанных задач пока нет.</p>') +
        "</article>"
      );
    }).join("");

    return (pageId === "team" ? renderTeamExtra() : "") +
      '<div class="cal-bar"><div class="toolbar between">' +
        '<span class="entry-meta">' + esc(meta[1]) + " · единый план центра и направлений</span>" +
        '<select id="module-direction" aria-label="Фильтр по направлению" style="width:auto;min-width:190px;">' + dirOpts + "</select>" +
      "</div></div>" +
      (body || '<div class="panel"><p class="empty">Нет записей по выбранному направлению.</p></div>');
  }

  /* ---------- 16. СОБСТВЕННИКИ ---------- */
  function renderOwners() {
    var owners = data.tasks.filter(function (t) { return t.owner && !model.isClosed(t.status); });
    var finOwners = model.consolidatedFinance(data).filter(function (r) { return r.ownerApproval; });
    return '<section class="panel"><div class="panel-head"><h2>Задачи, требующие решения собственников (' + owners.length + ")</h2></div>" + taskTable(owners) + "</section>" +
      (finOwners.length
        ? '<section class="panel"><h2>Финансовые статьи на согласование собственников (' + finOwners.length + ')</h2><div class="table-scroll"><table class="data"><thead><tr><th>Статья</th><th>Направления</th><th class="num">Запрошено</th><th>Статус</th></tr></thead><tbody>' +
          finOwners.map(function (f) {
            return '<tr><td><button type="button" class="row-title" data-action="open-item" data-kind="record" data-id="' + esc(f.sourceId) + '">' + esc(f.title) + "</button></td><td>" + esc(f.directions.join(", ")) + '</td><td class="num">' + formatMoney(f.requested) + "</td><td>" + statusChip(f.status) + "</td></tr>";
          }).join("") + "</tbody></table></div></section>"
        : "");
  }

  /* ---------- РЕНДЕР ОБОЛОЧКИ ---------- */
  function renderView() {
    if (state.page === "overview") return renderOverview();
    if (state.page === "directions") return renderDirections();
    if (state.page === "tasks") return renderTasks();
    if (state.page === "calendar") return renderCalendar();
    if (state.page === "meetings") return renderMeetings();
    if (state.page === "channels") return renderChannelsPage();
    if (state.page === "finance") return renderFinancePage();
    if (state.page === "owners") return renderOwners();
    if (model.MODULES[state.page]) return renderModule(state.page);
    return '<div class="panel"><p class="empty">Раздел не найден.</p></div>';
  }

  function renderActions() {
    var html = '<button type="button" data-action="new-task">' + icon("plus") + " Новая задача</button>";
    if (state.page === "meetings") html += '<button type="button" class="secondary" data-action="new-meeting">+ Планёрка</button>';
    if (state.page === "channels") {
      html = '<button type="button" data-action="new-pub">' + icon("plus") + " Новая публикация</button>" +
        '<button type="button" class="secondary" data-action="new-channel">+ Канал</button>' +
        '<button type="button" class="secondary" data-action="new-task">+ Задача</button>';
    } else if (model.MODULES[state.page]) {
      html += '<button type="button" class="secondary" data-action="new-record">+ Добавить</button>';
    }
    if (state.page === "overview") {
      html += '<button type="button" class="secondary" data-action="import-v3">Импорт V3</button>';
      html += '<button type="button" class="secondary" data-action="restore-demo">Сбросить демо</button>';
    }
    return html;
  }

  function renderNav() {
    var lateCount = data.tasks.filter(function (t) { return model.isOverdue(t, today()); }).length;
    var ownerCount = data.tasks.filter(function (t) { return t.owner && !model.isClosed(t.status); }).length;
    return model.NAV_GROUPS.map(function (grp) {
      var links = model.PAGES.filter(function (p) { return p[2] === grp[0]; }).map(function (p) {
        var cur = p[0] === state.page ? ' aria-current="page"' : "";
        var badge = "";
        if (p[0] === "tasks" && lateCount) badge = '<span class="nav-badge alert" title="Просроченные">' + lateCount + "</span>";
        if (p[0] === "owners" && ownerCount) badge = '<span class="nav-badge">' + ownerCount + "</span>";
        return '<a class="side-link" href="#' + p[0] + '"' + cur + ">" + icon(p[0]) + "<span>" + esc(p[1]) + "</span>" + badge + "</a>";
      }).join("");
      return '<div class="nav-group">' + esc(grp[1]) + "</div>" + links;
    }).join("");
  }

  function render() {
    document.getElementById("nav-links").innerHTML = renderNav();
    document.getElementById("heading").textContent = pageTitle(state.page);
    document.getElementById("crumb").textContent = "Глаголь · рабочее пространство";
    document.getElementById("page-actions").innerHTML = renderActions();
    var backBar = document.getElementById("back-bar");
    if (navStack.length) {
      var prev = navStack[navStack.length - 1];
      backBar.hidden = false;
      backBar.innerHTML = '<button type="button" class="back-btn" data-action="nav-back">' + icon("back") + " Назад: " + esc(prev.label) + "</button>";
    } else {
      backBar.hidden = true;
      backBar.innerHTML = "";
    }
    document.getElementById("view").innerHTML = renderView();
    document.title = pageTitle(state.page) + " — Планёрка";
  }

  function parseHash() {
    var raw = location.hash.replace(/^#/, "");
    var bits = raw.split("?");
    var page = bits[0] || "overview";
    if (!model.PAGES.some(function (p) { return p[0] === page; })) page = "overview";
    var params = new URLSearchParams(bits[1] || "");
    state.page = page;
    state.direction = params.get("direction") || "";
    state.status = params.get("status") || "";
    state.employee = params.get("employee") || "";
    state.priority = params.get("priority") || "";
    state.late = params.get("late") === "1";
    state.openOnly = params.get("open") === "1";
    state.due = params.get("due") || "";
    state.from = params.get("from") || "";
    state.to = params.get("to") || "";
    state.blocker = params.get("blocker") === "1";
    state.ownerOnly = params.get("owner") === "1";
    state.link = params.get("link") || "";
    state.moduleDirection = params.get("md") || "";
    if (page === "tasks") {
      if (params.get("tab") === "history") state.tasksTab = "history";
      else if (bits[1]) state.tasksTab = "list";
      if (params.get("hemp")) state.histEmp = params.get("hemp");
    } else {
      state.query = "";
    }
    if (page === "calendar" && bits[1]) {
      if (params.get("employee")) state.cal.employees = [params.get("employee")];
      if (params.get("direction")) state.cal.directions = [params.get("direction")];
      if (params.get("record")) state.cal.recordId = params.get("record");
      if (params.get("view")) state.cal.view = params.get("view");
      if (params.get("date")) state.cal.cursor = params.get("date");
    }
  }

  function writeTaskHash() {
    var p = new URLSearchParams();
    if (state.direction) p.set("direction", state.direction);
    if (state.status) p.set("status", state.status);
    if (state.employee) p.set("employee", state.employee);
    if (state.priority) p.set("priority", state.priority);
    if (state.late) p.set("late", "1");
    if (state.openOnly) p.set("open", "1");
    if (state.due) p.set("due", state.due);
    if (state.from) p.set("from", state.from);
    if (state.to) p.set("to", state.to);
    if (state.blocker) p.set("blocker", "1");
    if (state.ownerOnly) p.set("owner", "1");
    if (state.link) p.set("link", state.link);
    var next = "tasks" + (p.toString() ? "?" + p.toString() : "");
    if (location.hash.replace(/^#/, "") === next) render();
    else location.hash = next;
  }

  function openByKind(kind, id) {
    if (kind === "task") modals.openTask(id);
    else if (kind === "meeting") modals.openMeeting(id);
    else if (kind === "record") modals.openRecord(id);
    else if (kind === "publication") modals.openPublication(id);
  }

  function readCalendarFilters() {
    var root = document.getElementById("view");
    function checked(name) {
      return Array.prototype.map.call(root.querySelectorAll('input[name="' + name + '"]:checked'), function (i) { return i.value; });
    }
    state.cal.employees = checked("cal-employee");
    state.cal.directions = checked("cal-direction");
    state.cal.functions = checked("cal-fn");
    state.cal.statuses = checked("cal-status");
    state.cal.types = checked("cal-kind");
  }

  async function importV3() {
    var probe = store.readV3();
    if (!probe.ok) {
      toast("В этом браузере нет снимка V3 (glagol-demo-v1 не изменялся).", true);
      return;
    }
    var ok = await modals.askConfirm("Перенести записи из снимка V3 в эту версию? Ключ glagol-demo-v1 не изменится.", "Импортировать");
    if (!ok) return;
    var res = store.importV3(data);
    data = res.data;
    render();
    toast("Импорт V3 завершён: задач " + res.incoming.tasks.length + ", планёрок " + res.incoming.meetings.length + ", записей " + res.incoming.records.length);
  }

  async function restoreDemo() {
    var ok = await modals.askConfirm("Восстановить начальный демонстрационный набор V4? Ключ glagol-demo-v1 не изменится.", "Восстановить");
    if (!ok) return;
    data = store.save(model.createSeed(today()));
    render();
    toast("Демонстрационные данные восстановлены");
  }

  function bind() {
    document.body.addEventListener("click", async function (e) {
      var multiBtn = e.target.closest('[data-action="toggle-multi"]');
      if (multiBtn) {
        var box = multiBtn.closest(".ui-multi");
        var menu = box.querySelector(".ui-multi-menu");
        var opening = menu.hidden;
        modals.closeAllMultis(opening ? box : null);
        menu.hidden = !opening;
        multiBtn.setAttribute("aria-expanded", opening ? "true" : "false");
        return;
      }
      if (!e.target.closest(".ui-multi")) modals.closeAllMultis(null);

      var node = e.target.closest("[data-action]");
      if (!node) {
        var navLink = e.target.closest("#site-nav a");
        if (navLink) {
          navStack = [];
          if (window.matchMedia("(max-width: 768px)").matches) {
            document.getElementById("site-nav").classList.remove("is-open");
            document.getElementById("nav-toggle").setAttribute("aria-expanded", "false");
          }
        }
        return;
      }

      var action = node.getAttribute("data-action");
      var id = node.getAttribute("data-id");

      if (action === "multi-all" || action === "multi-clear") {
        var mbox = node.closest(".ui-multi");
        var val = action === "multi-all";
        Array.prototype.forEach.call(mbox.querySelectorAll('input[type="checkbox"]'), function (cb) { cb.checked = val; });
        modals.refreshMultiLabel(mbox);
        if (mbox.closest("#view") && state.page === "calendar") { readCalendarFilters(); render(); }
        return;
      }
      if (action === "close-modal") { modals.requestClose(false); return; }
      if (action === "nav-back") { goBack(); return; }
      if (action === "go-push") { pushNavAndGo(node.getAttribute("data-href")); return; }
      if (action === "export-json") { store.exportJson(data); toast("Резервная копия JSON выгружена"); return; }

      if (action === "new-task") modals.openTask(null, null);
      else if (action === "new-task-day") modals.openTask(null, { date: node.getAttribute("data-day") });
      else if (action === "new-meeting") modals.openMeeting(null);
      else if (action === "new-record") modals.openRecord(null);
      else if (action === "new-channel") modals.openChannel(null);
      else if (action === "edit-channel") modals.openChannel(id);
      else if (action === "new-pub") modals.openPublication(null, null);
      else if (action === "edit-passport") modals.openPassport(id);
      else if (action === "open-item") openByKind(node.getAttribute("data-kind"), id);

      else if (action === "delete-task") {
        var okDel = await modals.askConfirm("Удалить задачу без возможности восстановления?", "Удалить");
        if (!okDel) return;
        data.tasks = data.tasks.filter(function (t) { return t.id !== id; });
        store.save(data);
        await modals.requestClose(true);
        render();
        toast("Задача удалена");
      } else if (action === "delete-pub") {
        var okPub = await modals.askConfirm("Удалить публикацию?", "Удалить");
        if (!okPub) return;
        data.publications = data.publications.filter(function (p) { return p.id !== id; });
        store.save(data);
        await modals.requestClose(true);
        render();
        toast("Публикация удалена");
      } else if (action === "meeting-task") {
        var mt = data.meetings.find(function (m) { return m.id === id; });
        if (!mt || (mt.task && data.tasks.some(function (t) { return t.id === mt.task; }))) return;
        await modals.requestClose(true);
        modals.openTask(null, {
          title: mt.decision,
          scope: "center",
          directionIds: [],
          who: "Директор",
          ownerId: mt.ownerId || "emp_director",
          date: mt.date,
          status: "Запланирована",
          category: "Операционная работа",
          meetingId: mt.id
        });
      } else if (action === "record-task") {
        var rec = data.records.find(function (r) { return r.id === id; });
        if (!rec) return;
        await modals.requestClose(true);
        modals.openTask(null, {
          title: rec.title,
          scope: rec.scope,
          directionIds: (rec.directionIds || []).slice(),
          who: rec.who,
          ownerId: rec.ownerId,
          functionIds: (rec.functionIds || []).slice(),
          date: rec.date,
          status: "Запланирована",
          category: rec.category,
          link: rec.id
        });
      } else if (action === "new-pub-for-event") {
        var ev = data.records.find(function (r) { return r.id === id; });
        if (!ev) return;
        await modals.requestClose(true);
        modals.openPublication(null, {
          occasion: ev.title,
          title: "Анонс: " + ev.title,
          eventId: ev.id,
          eventDate: ev.date,
          date: model.addDays(ev.date || today(), -2),
          directionIds: (ev.directionIds || []).slice(),
          scope: ev.scope
        });
      } else if (action === "adapt-pub") {
        var base = data.publications.find(function (p) { return p.id === id; });
        if (!base) return;
        var otherCh = data.channels.find(function (c) { return c.id !== base.channelId; });
        await modals.requestClose(true);
        modals.openPublication(null, {
          occasionId: base.occasionId,
          occasion: base.occasion,
          channelId: otherCh ? otherCh.id : base.channelId,
          rubric: base.rubric,
          title: base.title,
          directionIds: (base.directionIds || []).slice(),
          scope: base.scope,
          eventId: base.eventId,
          eventDate: base.eventDate,
          smmRecordId: base.smmRecordId,
          campaignId: base.campaignId,
          date: base.date,
          text: base.text,
          authorId: base.authorId,
          approverId: base.approverId,
          publisherId: base.publisherId,
          status: "Запланирована"
        });
      } else if (action === "pub-task") {
        var pub = data.publications.find(function (p) { return p.id === id; });
        if (!pub) return;
        await modals.requestClose(true);
        modals.openTask(null, {
          title: "Подготовить публикацию: " + pub.title,
          directionIds: (pub.directionIds || []).slice(),
          scope: pub.scope,
          ownerId: pub.authorId || "emp_dev",
          who: "Менеджер проектов",
          date: pub.date || today(),
          category: "Каналы и публикации",
          publicationId: pub.id
        });
      } else if (action === "copy-text") {
        var pItem = data.publications.find(function (p) { return p.id === id; });
        if (!pItem || !pItem.text) { toast("Текст публикации пуст"); return; }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(pItem.text).then(function () { toast("Текст скопирован в буфер"); }).catch(function () { toast("Не удалось скопировать", true); });
        }
      } else if (action === "import-v3") importV3();
      else if (action === "restore-demo") restoreDemo();
      else if (action === "ov-period") { state.overviewPeriod = node.getAttribute("data-val"); render(); }
      else if (action === "tasks-tab") { state.tasksTab = node.getAttribute("data-tab"); render(); }
      else if (action === "ch-tab") { state.channelsTab = node.getAttribute("data-tab"); render(); }
      else if (action === "fin-tab") { state.finTab = node.getAttribute("data-tab"); render(); }
      else if (action === "hist-preset") {
        var dCount = Number(node.getAttribute("data-days"));
        if (!dCount) { state.histFrom = ""; state.histTo = ""; }
        else { state.histFrom = model.addDays(today(), -dCount); state.histTo = today(); }
        render();
      } else if (action === "emp-history") {
        state.tasksTab = "history";
        state.histEmp = node.getAttribute("data-emp");
        pushNavAndGo("#tasks?tab=history&hemp=" + state.histEmp);
      } else if (action === "reset-task-filters") {
        state.query = ""; state.direction = ""; state.status = ""; state.employee = ""; state.priority = "";
        state.late = false; state.openOnly = false; state.due = ""; state.from = ""; state.to = ""; state.blocker = false; state.ownerOnly = false; state.link = "";
        location.hash = "tasks";
      } else if (action === "cal-jump") {
        state.cal.employees = node.getAttribute("data-emp") ? [node.getAttribute("data-emp")] : [];
        state.cal.directions = node.getAttribute("data-dir") ? [node.getAttribute("data-dir")] : [];
        state.cal.recordId = node.getAttribute("data-record") || "";
        state.cal.functions = []; state.cal.statuses = []; state.cal.types = []; state.cal.roleMode = "all";
        pushNavAndGo("#calendar");
      } else if (action === "cal-view") { state.cal.view = node.getAttribute("data-view"); state.cal.openDay = null; render(); }
      else if (action === "cal-prev") { calendar.shift(state.cal, -1); render(); }
      else if (action === "cal-next") { calendar.shift(state.cal, 1); render(); }
      else if (action === "cal-today") { state.cal.cursor = today(); state.cal.openDay = null; render(); }
      else if (action === "cal-clear-record") { state.cal.recordId = ""; render(); }
      else if (action === "reset-filters") {
        state.cal.employees = []; state.cal.directions = []; state.cal.functions = []; state.cal.statuses = []; state.cal.types = []; state.cal.roleMode = "all"; state.cal.recordId = "";
        render();
      } else if (action === "toggle-day") {
        var day = node.getAttribute("data-day");
        state.cal.openDay = state.cal.openDay === day ? null : day;
        render();
      }
    });

    document.body.addEventListener("change", function (e) {
      var t = e.target;
      if (t.id === "filter-direction") { state.direction = t.value; writeTaskHash(); return; }
      if (t.id === "filter-status") { state.status = t.value; writeTaskHash(); return; }
      if (t.id === "filter-employee") { state.employee = t.value; writeTaskHash(); return; }
      if (t.id === "filter-priority") { state.priority = t.value; writeTaskHash(); return; }
      if (t.id === "module-direction") {
        state.moduleDirection = t.value;
        location.hash = state.page + (t.value ? "?md=" + encodeURIComponent(t.value) : "");
        return;
      }
      if (t.id === "ov-from") { state.overviewFrom = t.value; render(); return; }
      if (t.id === "ov-to") { state.overviewTo = t.value; render(); return; }
      if (t.id === "hist-from") { state.histFrom = t.value; render(); return; }
      if (t.id === "hist-to") { state.histTo = t.value; render(); return; }
      if (t.id === "hist-emp") { state.histEmp = t.value; render(); return; }
      if (t.id === "hist-dir") { state.histDir = t.value; render(); return; }
      if (t.id === "pub-filter-channel") { state.pubChannel = t.value; render(); return; }
      if (t.id === "pub-filter-status") { state.pubStatus = t.value; render(); return; }
      if (t.id === "pub-filter-emp") { state.pubEmp = t.value; render(); return; }
      if (t.id === "cursor-date" && t.value) { state.cal.cursor = t.value; state.cal.openDay = null; render(); return; }
      if (t.id === "cal-from" && t.value) { state.cal.rangeFrom = t.value; render(); return; }
      if (t.id === "cal-to" && t.value) { state.cal.rangeTo = t.value; render(); return; }
      if (t.id === "cal-role") { state.cal.roleMode = t.value; render(); return; }
      if (t.closest("#view") && ["cal-employee", "cal-direction", "cal-fn", "cal-status", "cal-kind"].indexOf(t.name) !== -1) {
        var box = t.closest(".ui-multi");
        if (box) modals.refreshMultiLabel(box);
        readCalendarFilters();
        render();
      }
    });

    document.body.addEventListener("input", function (e) {
      if (e.target.id !== "task-search") return;
      state.query = e.target.value;
      var res = document.getElementById("results");
      if (res) res.innerHTML = taskTable(visibleTasks());
    });

    document.getElementById("nav-toggle").addEventListener("click", function () {
      var nav = document.getElementById("site-nav");
      var open = nav.classList.toggle("is-open");
      this.setAttribute("aria-expanded", open ? "true" : "false");
    });

    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      modals.closeAllMultis(null);
      var conf = document.getElementById("confirm");
      if (conf.open) { document.getElementById("confirm-no").click(); return; }
      if (document.getElementById("modal").open) modals.requestClose(false);
    });

    window.addEventListener("hashchange", function () {
      parseHash();
      modals.requestClose(true);
      render();
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    modals.init({
      getData: function () { return data; },
      getPage: function () { return state.page; },
      render: render,
      toast: toast,
      openByKind: openByKind
    });
    document.getElementById("foot").innerHTML =
      "<span>Образовательный центр «Глаголь» · Планёрка V4 (учебный прототип)</span>" +
      "<span>Вымышленные данные · локальное хранение в этом браузере · без сервера и авторизации</span>";
    bind();
    if (!location.hash) location.hash = "overview";
    else {
      parseHash();
      render();
    }
  });
})();
