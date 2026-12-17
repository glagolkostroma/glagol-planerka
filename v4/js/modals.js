/* Централизованные модальные окна, компактные мультиселекты, формы, вложения и история. */
(function () {
  var model = window.Planerka.model;
  var store = window.Planerka.store;
  var files = window.Planerka.files;
  var calendar = window.Planerka.calendar;
  var icon = window.Planerka.icons.icon;

  var ctx = null;
  var dirty = false;
  var activeTab = "main";
  var pendingAttachments = [];
  var objectUrls = [];

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function releaseObjectUrls() {
    objectUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    objectUrls = [];
  }

  function multiSelect(opts) {
    var name = opts.name;
    var label = opts.label;
    var items = opts.items || [];
    var selected = opts.selected || [];
    var placeholder = opts.placeholder || "Не выбрано";
    var cls = opts.full ? "ui-multi full" : "ui-multi";
    var names = items.filter(function (it) { return selected.indexOf(it.id) !== -1; }).map(function (it) { return it.name; });
    var summary = !names.length
      ? placeholder
      : (names.length <= 2 ? names.join(", ") : names[0] + " +" + (names.length - 1));
    var has = names.length ? " has-value" : "";
    var optionsHtml = items.map(function (it) {
      var checked = selected.indexOf(it.id) !== -1 ? " checked" : "";
      return '<label class="ui-multi-opt"><input type="checkbox" name="' + esc(name) + '" value="' + esc(it.id) + '"' + checked + "><span>" + esc(it.name) + "</span></label>";
    }).join("");
    return (
      '<div class="' + cls + has + '" data-multi="' + esc(name) + '" data-placeholder="' + esc(placeholder) + '" data-prefix="' + esc(opts.prefix || "") + '">' +
        '<button type="button" class="ui-multi-btn" data-action="toggle-multi" aria-expanded="false">' +
          '<span class="ui-multi-label">' + esc((opts.prefix ? opts.prefix + ": " : "") + summary) + "</span>" +
          icon("chevron") +
        "</button>" +
        '<div class="ui-multi-menu" hidden>' +
          '<div class="ui-multi-actions">' +
            '<button type="button" data-action="multi-all">Выбрать все</button>' +
            '<button type="button" data-action="multi-clear">Сбросить</button>' +
          "</div>" +
          optionsHtml +
        "</div>" +
      "</div>"
    );
  }

  function refreshMultiLabel(box) {
    var placeholder = box.getAttribute("data-placeholder") || "Не выбрано";
    var prefix = box.getAttribute("data-prefix") || "";
    var checked = Array.prototype.slice.call(box.querySelectorAll('input[type="checkbox"]:checked'));
    var names = checked.map(function (inp) { return inp.nextElementSibling ? inp.nextElementSibling.textContent : inp.value; });
    var summary = !names.length ? placeholder : (names.length <= 2 ? names.join(", ") : names[0] + " +" + (names.length - 1));
    var labelNode = box.querySelector(".ui-multi-label");
    if (labelNode) labelNode.textContent = (prefix ? prefix + ": " : "") + summary;
    box.classList.toggle("has-value", names.length > 0);
  }

  function closeAllMultis(except) {
    Array.prototype.forEach.call(document.querySelectorAll(".ui-multi"), function (box) {
      if (box === except) return;
      var menu = box.querySelector(".ui-multi-menu");
      var btn = box.querySelector(".ui-multi-btn");
      if (menu) menu.hidden = true;
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  }

  function checkedIn(root, name) {
    return Array.prototype.map.call(root.querySelectorAll('input[name="' + name + '"]:checked'), function (inp) {
      return inp.value;
    });
  }

  function optionList(values, current) {
    var list = values.slice();
    if (current && list.indexOf(current) === -1) list.push(current);
    return list.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? " selected" : "") + ">" + esc(v) + "</option>";
    }).join("");
  }

  function employeeOptions(current, emptyLabel) {
    return '<option value="">' + esc(emptyLabel || "Не назначен") + "</option>" +
      model.EMPLOYEES.map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (current === p.id ? " selected" : "") + ">" + esc(p.name + " · " + p.role) + "</option>";
      }).join("");
  }

  function timeValue(iso, date) {
    if (!iso) return "";
    if (date && String(iso).slice(0, 10) !== date) return "";
    var match = String(iso).match(/T(\d{2}:\d{2})/);
    return match ? match[1] : "";
  }

  function field(label, control, span2) {
    return '<label class="field' + (span2 ? " span-2" : "") + '"><span>' + esc(label) + "</span>" + control + "</label>";
  }

  function directionItems() {
    return [{ id: "center", name: "Весь центр" }].concat(model.DIRECTIONS);
  }

  function selectedDirectionKeys(entity) {
    var keys = (entity.directionIds || []).slice();
    if (entity.scope === "center" || (!keys.length && entity.dir === "Весь центр")) {
      if (keys.indexOf("center") === -1) keys.push("center");
    }
    return keys;
  }

  function collectRelations(form) {
    var rawDirs = checkedIn(form, "direction");
    var center = rawDirs.indexOf("center") !== -1;
    var directionIds = rawDirs.filter(function (id) { return id !== "center"; });
    var ownerId = form.ownerId ? form.ownerId.value : "";
    var participantIds = checkedIn(form, "participant").filter(function (id) { return id !== ownerId; });
    var functionIds = checkedIn(form, "functionId");
    var scope = center ? "center" : "direction";
    var dir = directionIds.length ? model.directionName(directionIds[0]) : (center ? "Весь центр" : "");
    return { directionIds: directionIds, scope: scope, participantIds: participantIds, functionIds: functionIds, dir: dir, center: center };
  }

  function applyInterval(entity, form, patch) {
    var s = form.startTime ? form.startTime.value : "";
    var e = form.endTime ? form.endTime.value : "";
    if (s || e) {
      if (!s || !e || e <= s) return "Укажите время начала и более позднее окончание в тот же день.";
      if (!patch.date) return "Для временного интервала нужна дата.";
      patch.start = patch.date + "T" + s + ":00+03:00";
      patch.end = patch.date + "T" + e + ":00+03:00";
      return "";
    }
    if (form.preserveInterval && form.preserveInterval.checked) return "";
    patch.start = null;
    patch.end = null;
    return "";
  }

  function askConfirm(text, yesLabel) {
    var dialog = document.getElementById("confirm");
    document.getElementById("confirm-text").textContent = text;
    var yes = document.getElementById("confirm-yes");
    var no = document.getElementById("confirm-no");
    var closeBtn = document.getElementById("confirm-close");
    yes.textContent = yesLabel || "Подтвердить";
    dialog.showModal();
    return new Promise(function (resolve) {
      function finish(result) {
        yes.removeEventListener("click", onYes);
        no.removeEventListener("click", onNo);
        closeBtn.removeEventListener("click", onNo);
        dialog.removeEventListener("cancel", onCancel);
        if (dialog.open) dialog.close();
        resolve(result);
      }
      function onYes() { finish(true); }
      function onNo() { finish(false); }
      function onCancel(e) { e.preventDefault(); finish(false); }
      yes.addEventListener("click", onYes);
      no.addEventListener("click", onNo);
      closeBtn.addEventListener("click", onNo);
      dialog.addEventListener("cancel", onCancel);
    });
  }

  function showError(msg) {
    var node = document.getElementById("form-error");
    if (node) {
      node.textContent = msg;
      node.scrollIntoView({ block: "nearest" });
    }
  }

  function renderHistoryPane(entity, kind) {
    var history = entity.history || [];
    var comments = entity.comments || [];
    var orig = entity.originalDate && entity.date && entity.originalDate !== entity.date
      ? '<p class="entry-meta"><strong>Первоначальный срок:</strong> ' + esc(calendar.formatDay(entity.originalDate)) + " → <strong>текущий:</strong> " + esc(calendar.formatDay(entity.date)) + "</p>"
      : "";
    var histHtml = history.length
      ? '<div class="hist-list">' + history.map(function (h) {
        return '<div class="hist-item"><small>' + esc(h.at) + "</small><b>" + esc(h.label || h.field) + ":</b> " + esc(h.from) + " → " + esc(h.to) + "</div>";
      }).join("") + "</div>"
      : '<p class="empty">Зафиксированных изменений пока нет. История записывается при правке карточки.</p>';
    var commHtml = comments.length
      ? '<div class="hist-list">' + comments.map(function (c) {
        var author = model.employeeName(c.authorId) || "Сотрудник";
        return '<div class="hist-item"><small>' + esc(c.at + " · " + author) + "</small>" + esc(c.text) + "</div>";
      }).join("") + "</div>"
      : '<p class="empty">Комментариев пока нет.</p>';
    return (
      '<div data-pane="history"' + (activeTab === "history" ? "" : " hidden") + ">" +
        orig +
        '<h3>Комментарии</h3>' +
        '<div class="toolbar" style="margin:8px 0 12px;">' +
          '<select id="comment-author" style="width:auto;min-width:170px;">' + employeeOptions(entity.ownerId || "emp_director", "Автор комментария") + "</select>" +
          '<input id="comment-text" placeholder="Добавить комментарий или зафиксировать результат..." style="flex:1 1 220px;">' +
          '<button type="button" class="secondary" data-action="add-comment" data-kind="' + esc(kind) + '" data-id="' + esc(entity.id) + '">Добавить</button>' +
        "</div>" +
        commHtml +
        '<h3 style="margin-top:16px;">История изменений</h3>' +
        histHtml +
      "</div>"
    );
  }

  function openDialog(html) {
    releaseObjectUrls();
    dirty = false;
    activeTab = "main";
    var dialog = document.getElementById("modal");
    dialog.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    var first = dialog.querySelector("input:not([type=hidden]), select, textarea");
    if (first) first.focus();
  }

  async function requestClose(force) {
    var dialog = document.getElementById("modal");
    if (!dialog.open) return true;
    if (!force && dirty) {
      var agreed = await askConfirm("Есть несохранённые изменения. Закрыть без сохранения?", "Закрыть без сохранения");
      if (!agreed) return false;
    }
    dirty = false;
    releaseObjectUrls();
    dialog.close();
    return true;
  }

  /* ---------- ЗАДАЧА ---------- */
  function openTask(id, preset) {
    var data = ctx.getData();
    var existing = id ? data.tasks.find(function (t) { return t.id === id; }) : null;
    var task = existing || Object.assign({
      title: "",
      who: model.ROLES[0],
      date: model.moscowToday(),
      originalDate: model.moscowToday(),
      status: "Запланирована",
      owner: false,
      category: "Операционная работа",
      directionIds: [],
      scope: "direction",
      functionIds: [],
      ownerId: "",
      participantIds: [],
      priority: "",
      blocker: "",
      blocked: false,
      risk: false,
      result: "",
      acceptance: "",
      start: null,
      end: null,
      link: "",
      meetingId: "",
      publicationId: "",
      dir: "",
      comments: [],
      history: []
    }, preset || {});
    if (!existing && task.who && !task.ownerId) {
      task.ownerId = model.ROLE_EMP[task.who] || "";
    }

    var relatedBtns = [];
    if (task.link) {
      var rec = data.records.find(function (r) { return r.id === task.link; });
      if (rec) relatedBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="record" data-id="' + esc(rec.id) + '">' + icon("link") + " " + esc(rec.category + ": " + rec.title) + "</button>");
    }
    if (task.meetingId) {
      var mt = data.meetings.find(function (m) { return m.id === task.meetingId; });
      if (mt) relatedBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="meeting" data-id="' + esc(mt.id) + '">' + icon("link") + " Планёрка: " + esc(mt.title) + "</button>");
    }
    if (task.publicationId) {
      var pb = data.publications.find(function (p) { return p.id === task.publicationId; });
      if (pb) relatedBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="publication" data-id="' + esc(pb.id) + '">' + icon("link") + " Публикация: " + esc(pb.title) + "</button>");
    }
    var relStrip = relatedBtns.length ? '<div class="related-strip">' + relatedBtns.join("") + "</div>" : "";

    var split = task.start && task.date && String(task.start).slice(0, 10) !== task.date;
    var preserveHtml = split
      ? '<label class="check-inline span-2"><input type="checkbox" name="preserveInterval" checked><span>Сохранить интервал ' + esc(calendar.clock(task.start) + "–" + calendar.clock(task.end)) + "</span></label>"
      : "";
    var histCount = (task.history || []).length + (task.comments || []).length;
    var tabsHtml = existing
      ? '<div class="modal-tabs" role="tablist">' +
          '<button type="button" class="modal-tab is-active" data-action="modal-tab" data-tab="main">Карточка</button>' +
          '<button type="button" class="modal-tab" data-action="modal-tab" data-tab="history">История и комментарии (' + histCount + ")</button>" +
        "</div>"
      : "";

    var recOptions = '<option value="">Без привязки к записи раздела</option>' +
      data.records.map(function (r) {
        return '<option value="' + esc(r.id) + '"' + (task.link === r.id ? " selected" : "") + ">" + esc(r.category + " — " + r.title) + "</option>";
      }).join("");

    var html =
      '<form id="taskForm" class="modal-form" novalidate>' +
        '<div class="modal-head">' +
          '<div class="modal-head-info">' +
            '<h2 id="modal-title">' + (existing ? "Карточка задачи" : "Новая задача") + "</h2>" +
            (existing && task.originalDate && task.originalDate !== task.date ? '<p class="modal-sub">Первоначальный срок: ' + esc(task.originalDate) + "</p>" : "") +
          "</div>" +
          '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button>' +
        "</div>" +
        tabsHtml +
        '<div class="modal-body">' +
          '<p id="form-error" class="form-error" role="alert"></p>' +
          relStrip +
          '<div data-pane="main" class="form-grid">' +
            field("Название *", '<input name="title" required value="' + esc(task.title) + '" placeholder="Сформулируйте ожидаемый результат">', true) +
            field("Направления *", multiSelect({ name: "direction", items: directionItems(), selected: selectedDirectionKeys(task), placeholder: "Выберите направления", full: true }), false) +
            field("Категория / процесс", '<select name="category">' + optionList(model.CATEGORIES, task.category || "Операционная работа") + "</select>", false) +
            field("Основной ответственный", '<select name="ownerId">' + employeeOptions(task.ownerId) + "</select>", false) +
            field("Роль (V3)", '<select name="who">' + optionList(model.ROLES, task.who || model.ROLES[0]) + "</select>", false) +
            field("Соисполнители и участники", multiSelect({ name: "participant", items: model.EMPLOYEES, selected: task.participantIds || [], placeholder: "Нет соисполнителей", full: true }), false) +
            field("Функции", multiSelect({ name: "functionId", items: model.FUNCTIONS, selected: task.functionIds || [], placeholder: "Выберите функции", full: true }), false) +
            '<div class="form-section-title">Сроки, статус и приоритет</div>' +
            field("Срок *", '<input name="date" type="date" required value="' + esc(task.date) + '">', false) +
            field("Статус", '<select name="status">' + optionList(model.STATUSES, model.mapStatus(task.status) || "Запланирована") + "</select>", false) +
            field("Начало (необязательно)", '<input name="startTime" type="time" value="' + esc(timeValue(task.start, task.date)) + '">', false) +
            field("Окончание (необязательно)", '<input name="endTime" type="time" value="' + esc(timeValue(task.end, task.date)) + '">', false) +
            preserveHtml +
            field("Приоритет", '<select name="priority"><option value="">Не задан</option>' + optionList(model.PRIORITIES, task.priority || "") + "</select>", false) +
            field("Связанная запись раздела", '<select name="link">' + recOptions + "</select>", false) +
            '<div class="span-2 check-row">' +
              '<label class="check-inline"><input type="checkbox" name="owner"' + (task.owner ? " checked" : "") + "><span>Решение собственника</span></label>" +
              '<label class="check-inline"><input type="checkbox" name="blocked"' + (task.blocked ? " checked" : "") + "><span>Блокировка</span></label>" +
              '<label class="check-inline"><input type="checkbox" name="risk"' + (task.risk ? " checked" : "") + "><span>Риск</span></label>" +
            "</div>" +
            '<div class="form-section-title">Результат и препятствия</div>' +
            field("Препятствие", '<textarea name="blocker" placeholder="Что мешает выполнить задачу?">' + esc(task.blocker || "") + "</textarea>", false) +
            field("Результат / итог выполнения", '<textarea name="result" placeholder="Фактический результат или ссылка на итог">' + esc(task.result || "") + "</textarea>", false) +
          "</div>" +
          (existing ? renderHistoryPane(task, "task") : "") +
        "</div>" +
        '<div class="modal-foot">' +
          '<div>' +
            (existing ? '<button type="button" class="danger-soft" data-action="delete-task" data-id="' + esc(existing.id) + '">Удалить</button>' : "") +
          "</div>" +
          '<div class="modal-foot-right">' +
            '<button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
            '<button type="submit">Сохранить</button>' +
          "</div>" +
        "</div>" +
      "</form>";

    openDialog(html);
    var form = document.getElementById("taskForm");
    form.dataset.id = existing ? existing.id : "";
    form.dataset.meetingId = (!existing && preset && preset.meetingId) ? preset.meetingId : (task.meetingId || "");
    form.dataset.publicationId = (!existing && preset && preset.publicationId) ? preset.publicationId : (task.publicationId || "");
  }

  function saveTaskForm(form) {
    var data = ctx.getData();
    var rel = collectRelations(form);
    var title = form.title.value.trim();
    if (!title) { showError("Заполните название задачи."); return; }
    if (!form.date.value) { showError("Укажите срок задачи."); return; }
    if (!rel.directionIds.length && !rel.center) { showError("Выберите хотя бы одно направление или «Весь центр»."); return; }

    var existingId = form.dataset.id;
    var existing = existingId ? data.tasks.find(function (t) { return t.id === existingId; }) : null;
    var patch = {
      title: title,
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
      result: form.result.value.trim(),
      link: form.link.value,
      directionIds: rel.directionIds,
      scope: rel.scope,
      participantIds: rel.participantIds,
      functionIds: rel.functionIds,
      dir: rel.dir
    };
    var intervalErr = applyInterval(existing || {}, form, patch);
    if (intervalErr) { showError(intervalErr); return; }

    if (existing) {
      patch.originalDate = existing.originalDate || existing.date || patch.date;
      patch.history = model.recordChanges(existing, patch, [
        ["status", "Статус"],
        ["date", "Срок"],
        ["ownerId", "Ответственный", function (id) { return model.employeeName(id) || "не назначен"; }],
        ["priority", "Приоритет"],
        ["result", "Результат"],
        ["blocker", "Препятствие"]
      ]);
      data.tasks = data.tasks.map(function (t) {
        return t.id === existing.id ? Object.assign({}, t, patch) : t;
      });
    } else {
      var created = model.normalizeTask(Object.assign({
        id: model.uid(),
        originalDate: patch.date,
        meetingId: form.dataset.meetingId || "",
        publicationId: form.dataset.publicationId || "",
        legacyStatus: "",
        comments: [],
        history: [{ at: model.moscowStamp(), field: "create", label: "Создание", from: "—", to: patch.status }]
      }, patch));
      data.tasks.push(created);
      if (created.meetingId) {
        var mt = data.meetings.find(function (m) { return m.id === created.meetingId; });
        if (mt && !data.tasks.some(function (t) { return t.id === mt.task && t.id !== created.id; })) {
          mt.task = created.id;
        }
      }
    }
    store.save(data);
    dirty = false;
    document.getElementById("modal").close();
    ctx.render();
    ctx.toast(existing ? "Задача обновлена" : "Задача создана");
  }

  /* ---------- ПЛАНЁРКА ---------- */
  function openMeeting(id) {
    var data = ctx.getData();
    var existing = id ? data.meetings.find(function (m) { return m.id === id; }) : null;
    var mt = existing || {
      title: "",
      type: "Общая",
      status: "Запланирована",
      date: model.moscowToday(),
      decision: "",
      agenda: "",
      protocol: "",
      questions: "",
      results: "",
      task: "",
      ownerId: "emp_director",
      participantIds: [],
      functionIds: ["fn_ops"],
      directionIds: [],
      scope: "center",
      start: null,
      end: null,
      history: [],
      comments: []
    };
    var linkedTask = mt.task ? data.tasks.find(function (t) { return t.id === mt.task; }) : null;
    var relStrip = linkedTask
      ? '<div class="related-strip"><button type="button" class="secondary sm" data-action="jump-entity" data-kind="task" data-id="' + esc(linkedTask.id) + '">' + icon("link") + " Задача из решения: " + esc(linkedTask.title) + "</button></div>"
      : "";
    var histCount = (mt.history || []).length + (mt.comments || []).length;
    var tabsHtml = existing
      ? '<div class="modal-tabs"><button type="button" class="modal-tab is-active" data-action="modal-tab" data-tab="main">Карточка</button><button type="button" class="modal-tab" data-action="modal-tab" data-tab="history">История и комментарии (' + histCount + ")</button></div>"
      : "";

    var html =
      '<form id="meetingForm" class="modal-form" novalidate>' +
        '<div class="modal-head">' +
          '<div class="modal-head-info"><h2 id="modal-title">' + (existing ? "Планёрка" : "Новая планёрка") + "</h2></div>" +
          '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button>' +
        "</div>" +
        tabsHtml +
        '<div class="modal-body">' +
          '<p id="form-error" class="form-error" role="alert"></p>' +
          relStrip +
          '<div data-pane="main" class="form-grid">' +
            field("Название *", '<input name="title" required value="' + esc(mt.title) + '">', true) +
            field("Тип планёрки", '<select name="type">' + optionList(model.MEETING_TYPES, mt.type) + "</select>", false) +
            field("Статус", '<select name="status">' + optionList(model.MEETING_STATUSES, mt.status || "Запланирована") + "</select>", false) +
            field("Дата *", '<input name="date" type="date" required value="' + esc(mt.date) + '">', false) +
            field("Направления", multiSelect({ name: "direction", items: directionItems(), selected: selectedDirectionKeys(mt), placeholder: "Весь центр", full: true }), false) +
            field("Начало (необязательно)", '<input name="startTime" type="time" value="' + esc(timeValue(mt.start, mt.date)) + '">', false) +
            field("Окончание (необязательно)", '<input name="endTime" type="time" value="' + esc(timeValue(mt.end, mt.date)) + '">', false) +
            field("Ведущий / ответственный", '<select name="ownerId">' + employeeOptions(mt.ownerId) + "</select>", false) +
            field("Участники", multiSelect({ name: "participant", items: model.EMPLOYEES, selected: mt.participantIds || [], placeholder: "Выберите участников", full: true }), false) +
            '<div class="form-section-title">Повестка, протокол и решение</div>' +
            field("Повестка", '<textarea name="agenda" placeholder="Вопросы к обсуждению">' + esc(mt.agenda || "") + "</textarea>", false) +
            field("Вопросы руководителю и препятствия", '<textarea name="questions" placeholder="Что требует решения">' + esc(mt.questions || "") + "</textarea>", false) +
            field("Решение *", '<textarea name="decision" required placeholder="Главное решение планёрки">' + esc(mt.decision || "") + "</textarea>", true) +
            field("Протокол / итоги исполнения", '<textarea name="protocol" placeholder="Ключевые договорённости и результаты">' + esc(mt.protocol || mt.results || "") + "</textarea>", true) +
          "</div>" +
          (existing ? renderHistoryPane(mt, "meeting") : "") +
        "</div>" +
        '<div class="modal-foot">' +
          '<div>' +
            (existing && !linkedTask ? '<button type="button" class="secondary" data-action="meeting-task" data-id="' + esc(existing.id) + '">Создать задачу из решения</button>' : "") +
          "</div>" +
          '<div class="modal-foot-right">' +
            '<button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
            '<button type="submit">Сохранить</button>' +
          "</div>" +
        "</div>" +
      "</form>";

    openDialog(html);
    document.getElementById("meetingForm").dataset.id = existing ? existing.id : "";
  }

  function saveMeetingForm(form) {
    var data = ctx.getData();
    var rel = collectRelations(form);
    var title = form.title.value.trim();
    var decision = form.decision.value.trim();
    if (!title || !decision) { showError("Заполните название и решение планёрки."); return; }
    if (!form.date.value) { showError("Укажите дату планёрки."); return; }
    var existing = form.dataset.id ? data.meetings.find(function (m) { return m.id === form.dataset.id; }) : null;
    var patch = {
      title: title,
      type: form.type.value,
      status: form.status.value,
      date: form.date.value,
      decision: decision,
      agenda: form.agenda.value.trim(),
      questions: form.questions.value.trim(),
      protocol: form.protocol.value.trim(),
      ownerId: form.ownerId.value,
      participantIds: rel.participantIds,
      directionIds: rel.directionIds,
      scope: rel.directionIds.length ? rel.scope : "center"
    };
    var intervalErr = applyInterval(existing || {}, form, patch);
    if (intervalErr) { showError(intervalErr); return; }
    if (existing) {
      patch.history = model.recordChanges(existing, patch, [
        ["status", "Статус"],
        ["date", "Дата"],
        ["decision", "Решение"]
      ]);
      data.meetings = data.meetings.map(function (m) { return m.id === existing.id ? Object.assign({}, m, patch) : m; });
    } else {
      data.meetings.push(model.normalizeMeeting(Object.assign({ id: model.uid(), task: "" }, patch)));
    }
    store.save(data);
    dirty = false;
    document.getElementById("modal").close();
    ctx.render();
    ctx.toast(existing ? "Планёрка обновлена" : "Планёрка создана");
  }

  /* ---------- ЗАПИСЬ ТЕМАТИЧЕСКОГО РАЗДЕЛА ---------- */
  function categoryMetaFields(category, meta, data) {
    var m = meta || {};
    if (category === "Цели и развитие") {
      return '<div class="form-section-title">Параметры цели</div>' +
        field("Горизонт", '<select name="m_horizon">' + optionList(["Сезон", "Учебный год", "Квартал", "Месяц", "4 недели"], m.horizon || "Сезон") + "</select>", false) +
        field("Ключевой показатель (KPI)", '<input name="m_kpi" value="' + esc(m.kpi || "") + '">', false);
    }
    if (category === "Маркетинг и набор") {
      return '<div class="form-section-title">Воронка, каналы и бюджет кампании</div>' +
        field("Целевая аудитория", '<input name="m_audience" value="' + esc(m.audience || "") + '">', false) +
        field("Продукт и УТП", '<input name="m_product" value="' + esc(m.product || "") + '">', false) +
        field("Источники заявок / каналы", '<input name="m_channels" value="' + esc(m.channels || "") + '">', false) +
        field("Этапы воронки / удержание", '<input name="m_funnelStage" value="' + esc(m.funnelStage || "") + '">', false) +
        field("Бюджет план (₽)", '<input name="m_budgetPlanned" type="number" min="0" step="100" value="' + esc(m.budgetPlanned || "") + '">', false) +
        field("Бюджет утверждён (₽)", '<input name="m_budgetApproved" type="number" min="0" step="100" value="' + esc(m.budgetApproved || "") + '">', false) +
        field("Бюджет факт (₽)", '<input name="m_budgetFact" type="number" min="0" step="100" value="' + esc(m.budgetFact || "") + '">', false) +
        field("Удержание и повторные продажи", '<input name="m_retentionNote" value="' + esc(m.retentionNote || "") + '">', false);
    }
    if (category === "SMM и контент") {
      return '<div class="form-section-title">Контент-стратегия и продвижение</div>' +
        field("Тип активности", '<select name="m_strategyType">' + optionList(["Контент-план", "Органика", "Таргетированная реклама", "Креативы и гипотезы", "Стратегия"], m.strategyType || "Контент-план") + "</select>", false) +
        field("Площадки", '<input name="m_platforms" value="' + esc(m.platforms || "") + '" placeholder="ВКонтакте, MAX, Дзен">', false) +
        field("Рубрика / аудитория", '<input name="m_rubric" value="' + esc(m.rubric || "") + '">', false) +
        field("Этап воронки", '<input name="m_funnelStage" value="' + esc(m.funnelStage || "") + '">', false) +
        field("Бюджет план (₽)", '<input name="m_budgetPlanned" type="number" min="0" step="100" value="' + esc(m.budgetPlanned || "") + '">', false) +
        field("Бюджет факт (₽)", '<input name="m_budgetFact" type="number" min="0" step="100" value="' + esc(m.budgetFact || "") + '">', false);
    }
    if (category === "Мероприятия") {
      var camps = data.records.filter(function (r) { return r.category === "Маркетинг и набор"; });
      var campOpts = '<option value="">Не привязано</option>' + camps.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (m.campaignId === c.id ? " selected" : "") + ">" + esc(c.title) + "</option>";
      }).join("");
      return '<div class="form-section-title">Параметры мероприятия</div>' +
        field("Тип мероприятия", '<select name="m_eventType">' + optionList(["Маркетинговое", "Образовательное", "Клиентское", "Партнёрское", "Внутреннее", "Праздничное"], m.eventType || "Маркетинговое") + "</select>", false) +
        field("Этап", '<select name="m_stage">' + optionList(["Подготовка", "Проведение", "Анализ"], m.stage || "Подготовка") + "</select>", false) +
        field("Площадка / помещение", '<input name="m_location" value="' + esc(m.location || "") + '">', false) +
        field("Вместимость", '<input name="m_capacity" value="' + esc(m.capacity || "") + '">', false) +
        field("Связанная кампания", '<select name="m_campaignId">' + campOpts + "</select>", false) +
        field("Бюджет план (₽)", '<input name="m_budgetPlanned" type="number" min="0" step="100" value="' + esc(m.budgetPlanned || "") + '">', false) +
        field("Бюджет утверждён (₽)", '<input name="m_budgetApproved" type="number" min="0" step="100" value="' + esc(m.budgetApproved || "") + '">', false) +
        field("Бюджет факт (₽)", '<input name="m_budgetFact" type="number" min="0" step="100" value="' + esc(m.budgetFact || "") + '">', false);
    }
    if (category === "Сайт и ресурсы") {
      return '<div class="form-section-title">Цифровой ресурс</div>' +
        field("Тип ресурса", '<input name="m_resourceType" value="' + esc(m.resourceType || "") + '" placeholder="Сайт, бот, соцсеть, подписка">', false) +
        field("Ссылка / адрес", '<input name="m_url" value="' + esc(m.url || "") + '">', false) +
        field("Периодичность проверки", '<input name="m_checkCadence" value="' + esc(m.checkCadence || "") + '">', false) +
        field("Бюджет / подписка (₽)", '<input name="m_budgetPlanned" type="number" min="0" step="100" value="' + esc(m.budgetPlanned || "") + '">', false);
    }
    if (category === "Отзывы") {
      return '<div class="form-section-title">Репутация и обратная связь</div>' +
        field("Площадка", '<input name="m_platform" value="' + esc(m.platform || "") + '" placeholder="Яндекс Карты, 2ГИС, ВК">', false) +
        field("Причина / тональность", '<input name="m_sentiment" value="' + esc(m.sentiment || "") + '">', false);
    }
    if (category === "Команда и найм") {
      return '<div class="form-section-title">Кадры, смены и замещения</div>' +
        field("Тип записи", '<select name="m_hrType">' + optionList(["Вакансия", "Адаптация", "Смена 2/2", "Замещение", "Обучение", "Нагрузка"], m.hrType || "Вакансия") + "</select>", false) +
        field("График / смена / замещающий", '<input name="m_shiftInfo" value="' + esc(m.shiftInfo || "") + '">', false);
    }
    if (category === "Регламенты и обучение") {
      return '<div class="form-section-title">База знаний, документы и безопасность</div>' +
        field("Тип материала", '<select name="m_docType">' + optionList(["Регламент", "Чек-лист", "База знаний", "Обучение", "Безопасность и договоры", "Помещения и закупки"], m.docType || "Регламент") + "</select>", false) +
        field("Статус документа", '<select name="m_docStatus">' + optionList(["Черновик", "На согласовании", "Утверждён", "Требует обновления", "Архивный"], m.docStatus || "Черновик") + "</select>", false) +
        field("Версия", '<input name="m_version" value="' + esc(m.version || "") + '" placeholder="1.0">', false);
    }
    if (category === "Финансовый план") {
      return '<div class="form-section-title">Состояния бюджета и период</div>' +
        field("Вид статьи", '<select name="m_finType">' + optionList(["Доход", "Постоянный расход", "Переменный расход", "Общий расход"], m.finType || "Переменный расход") + "</select>", false) +
        field("Расчётный период", '<select name="m_periodType">' + optionList(["Месяц", "4 недели", "Сезон", "Квартал"], m.periodType || "Месяц") + "</select>", false) +
        field("Запрошено (₽)", '<input name="m_requested" type="number" min="0" step="100" value="' + esc(m.requested || "") + '">', false) +
        field("Утверждено (₽)", '<input name="m_approved" type="number" min="0" step="100" value="' + esc(m.approved || "") + '">', false) +
        field("Обязательство (₽)", '<input name="m_commitment" type="number" min="0" step="100" value="' + esc(m.commitment || "") + '">', false) +
        field("Расход факт (₽)", '<input name="m_expense" type="number" min="0" step="100" value="' + esc(m.expense || "") + '">', false) +
        field("Платёж факт (₽)", '<input name="m_payment" type="number" min="0" step="100" value="' + esc(m.payment || "") + '">', false) +
        field("Дата платежа", '<input name="m_paymentDate" type="date" value="' + esc(m.paymentDate || "") + '">', false) +
        field("Правило распределения / сезонность", '<input name="m_allocationRule" value="' + esc(m.allocationRule || "") + '" placeholder="Напр.: по доле групп или не распределён">', true) +
        '<div class="span-2"><label class="check-inline"><input type="checkbox" name="m_ownerApproval"' + (m.ownerApproval ? " checked" : "") + "><span>Требует согласования собственников</span></label></div>";
    }
    return "";
  }

  function openRecord(id, forcedCategory) {
    var data = ctx.getData();
    var existing = id ? data.records.find(function (r) { return r.id === id; }) : null;
    var pageMeta = model.MODULES[ctx.getPage()];
    var category = existing ? existing.category : (forcedCategory || (pageMeta ? pageMeta[0] : "Цели и развитие"));
    var label = Object.keys(model.MODULES).map(function (k) { return model.MODULES[k]; }).find(function (m) { return m[0] === category; });
    var rec = existing || {
      category: category,
      title: "",
      description: "",
      who: model.ROLES[0],
      date: model.moscowToday(),
      status: "Запланирована",
      plan: "",
      fact: "",
      source: "",
      directionIds: [],
      scope: "direction",
      functionIds: [],
      ownerId: "",
      participantIds: [],
      dir: "",
      meta: {},
      comments: [],
      history: []
    };

    var relBtns = [];
    if (existing) {
      var linkedTasks = data.tasks.filter(function (t) { return t.link === existing.id; });
      linkedTasks.slice(0, 4).forEach(function (t) {
        relBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="task" data-id="' + esc(t.id) + '">' + icon("link") + " Задача: " + esc(t.title) + "</button>");
      });
      if (category === "Мероприятия") {
        var pubs = data.publications.filter(function (p) { return p.eventId === existing.id; });
        pubs.forEach(function (p) {
          relBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="publication" data-id="' + esc(p.id) + '">' + icon("channels") + " Публикация: " + esc(p.title) + "</button>");
        });
      }
    }
    var relStrip = relBtns.length ? '<div class="related-strip">' + relBtns.join("") + "</div>" : "";
    var histCount = (rec.history || []).length + (rec.comments || []).length;
    var tabsHtml = existing
      ? '<div class="modal-tabs"><button type="button" class="modal-tab is-active" data-action="modal-tab" data-tab="main">Карточка</button><button type="button" class="modal-tab" data-action="modal-tab" data-tab="history">История и комментарии (' + histCount + ")</button></div>"
      : "";

    var html =
      '<form id="recordForm" class="modal-form" novalidate>' +
        '<div class="modal-head">' +
          '<div class="modal-head-info"><h2 id="modal-title">' + esc((label ? label[1] : "Запись") + " · " + category) + "</h2></div>" +
          '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button>' +
        "</div>" +
        tabsHtml +
        '<div class="modal-body">' +
          '<p id="form-error" class="form-error" role="alert"></p>' +
          relStrip +
          '<div data-pane="main" class="form-grid">' +
            field("Название *", '<input name="title" required value="' + esc(rec.title) + '">', true) +
            field("Направления *", multiSelect({ name: "direction", items: directionItems(), selected: selectedDirectionKeys(rec), placeholder: "Выберите направления", full: true }), false) +
            field("Статус", '<select name="status">' + optionList(model.STATUSES, model.mapStatus(rec.status) || "Запланирована") + "</select>", false) +
            field("Основной ответственный", '<select name="ownerId">' + employeeOptions(rec.ownerId) + "</select>", false) +
            field("Роль (V3)", '<select name="who">' + optionList(model.ROLES, rec.who || model.ROLES[0]) + "</select>", false) +
            field("Соисполнители", multiSelect({ name: "participant", items: model.EMPLOYEES, selected: rec.participantIds || [], placeholder: "Нет соисполнителей", full: true }), false) +
            field("Функции", multiSelect({ name: "functionId", items: model.FUNCTIONS, selected: rec.functionIds || [], placeholder: "Выберите функции", full: true }), false) +
            field("Срок / дата *", '<input name="date" type="date" required value="' + esc(rec.date) + '">', false) +
            field("Источник факта", '<input name="source" value="' + esc(rec.source || "") + '" placeholder="Напр.: отчёт администратора, CRM">', false) +
            field("План (показатель и единица)", '<input name="plan" value="' + esc(rec.plan || "") + '">', false) +
            field("Факт", '<input name="fact" value="' + esc(rec.fact || "") + '">', false) +
            field("Описание / каналы / результат", '<textarea name="description">' + esc(rec.description || "") + "</textarea>", true) +
            categoryMetaFields(category, rec.meta, data) +
          "</div>" +
          (existing ? renderHistoryPane(rec, "record") : "") +
        "</div>" +
        '<div class="modal-foot">' +
          '<div class="toolbar">' +
            (existing ? '<button type="button" class="secondary sm" data-action="record-task" data-id="' + esc(existing.id) + '">+ Связанная задача</button>' : "") +
            (existing && category === "Мероприятия" ? '<button type="button" class="secondary sm" data-action="new-pub-for-event" data-id="' + esc(existing.id) + '">+ Публикация</button>' : "") +
          "</div>" +
          '<div class="modal-foot-right">' +
            '<button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
            '<button type="submit">Сохранить</button>' +
          "</div>" +
        "</div>" +
      "</form>";

    openDialog(html);
    var form = document.getElementById("recordForm");
    form.dataset.id = existing ? existing.id : "";
    form.dataset.category = category;
  }

  function saveRecordForm(form) {
    var data = ctx.getData();
    var rel = collectRelations(form);
    var title = form.title.value.trim();
    if (!title) { showError("Заполните название записи."); return; }
    if (!form.date.value) { showError("Укажите дату или срок."); return; }
    if (!rel.directionIds.length && !rel.center) { showError("Выберите направление или «Весь центр»."); return; }

    var existing = form.dataset.id ? data.records.find(function (r) { return r.id === form.dataset.id; }) : null;
    var meta = Object.assign({}, existing && existing.meta ? existing.meta : {});
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.name.indexOf("m_") !== 0) return;
      var key = el.name.slice(2);
      meta[key] = el.type === "checkbox" ? el.checked : el.value.trim();
    });

    var patch = {
      title: title,
      description: form.description.value.trim(),
      who: form.who.value,
      ownerId: form.ownerId.value,
      date: form.date.value,
      status: form.status.value,
      plan: form.plan.value.trim(),
      fact: form.fact.value.trim(),
      source: form.source.value.trim(),
      directionIds: rel.directionIds,
      scope: rel.scope,
      participantIds: rel.participantIds,
      functionIds: rel.functionIds,
      dir: rel.dir,
      category: form.dataset.category,
      meta: meta
    };
    if (existing) {
      patch.history = model.recordChanges(existing, patch, [
        ["status", "Статус"],
        ["date", "Срок"],
        ["plan", "План"],
        ["fact", "Факт"]
      ]);
      data.records = data.records.map(function (r) { return r.id === existing.id ? Object.assign({}, r, patch) : r; });
    } else {
      data.records.push(model.normalizeRecord(Object.assign({ id: model.uid(), legacyStatus: "" }, patch)));
    }
    store.save(data);
    dirty = false;
    document.getElementById("modal").close();
    ctx.render();
    ctx.toast(existing ? "Запись обновлена" : "Запись добавлена");
  }

  /* ---------- КАНАЛ ПУБЛИКАЦИЙ ---------- */
  function openChannel(id) {
    var data = ctx.getData();
    var existing = id ? data.channels.find(function (c) { return c.id === id; }) : null;
    var ch = existing || { name: "", platform: "ВКонтакте", ownerId: "emp_dev", resourceRecordId: "", active: true, isIndependent: false, notes: "" };
    var html =
      '<form id="channelForm" class="modal-form" novalidate>' +
        '<div class="modal-head">' +
          '<div class="modal-head-info"><h2 id="modal-title">' + (existing ? "Редактировать канал" : "Новый канал / площадка") + "</h2></div>" +
          '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button>' +
        "</div>" +
        '<div class="modal-body">' +
          '<p id="form-error" class="form-error" role="alert"></p>' +
          '<div class="form-grid">' +
            field("Название канала *", '<input name="name" required value="' + esc(ch.name) + '" placeholder="Напр.: Глаголь · MAX или Кострома детям">', true) +
            field("Площадка", '<select name="platform">' + optionList(["ВКонтакте", "MAX", "Дзен", "Сайт", "Telegram", "Редакционный проект", "Другое"], ch.platform) + "</select>", false) +
            field("Ответственный за площадку", '<select name="ownerId">' + employeeOptions(ch.ownerId) + "</select>", false) +
            '<div class="span-2 check-row">' +
              '<label class="check-inline"><input type="checkbox" name="active"' + (ch.active !== false ? " checked" : "") + "><span>Активный канал</span></label>" +
              '<label class="check-inline"><input type="checkbox" name="isIndependent"' + (ch.isIndependent ? " checked" : "") + "><span>Независимый редакционный проект (без кампании)</span></label>" +
            "</div>" +
            field("Описание и формат", '<textarea name="notes">' + esc(ch.notes || "") + "</textarea>", true) +
          "</div>" +
        "</div>" +
        '<div class="modal-foot">' +
          "<div></div>" +
          '<div class="modal-foot-right">' +
            '<button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
            '<button type="submit">Сохранить</button>' +
          "</div>" +
        "</div>" +
      "</form>";
    openDialog(html);
    document.getElementById("channelForm").dataset.id = existing ? existing.id : "";
  }

  function saveChannelForm(form) {
    var data = ctx.getData();
    var name = form.name.value.trim();
    if (!name) { showError("Укажите название канала."); return; }
    var existing = form.dataset.id ? data.channels.find(function (c) { return c.id === form.dataset.id; }) : null;
    var patch = {
      name: name,
      platform: form.platform.value,
      ownerId: form.ownerId.value,
      active: form.active.checked,
      isIndependent: form.isIndependent.checked,
      notes: form.notes.value.trim()
    };
    if (existing) {
      data.channels = data.channels.map(function (c) { return c.id === existing.id ? Object.assign({}, c, patch) : c; });
    } else {
      data.channels.push(model.normalizeChannel(Object.assign({ id: "ch_" + model.uid() }, patch)));
    }
    store.save(data);
    dirty = false;
    document.getElementById("modal").close();
    ctx.render();
    ctx.toast("Справочник каналов обновлён");
  }

  /* ---------- ПУБЛИКАЦИЯ (КАНАЛЫ И ПУБЛИКАЦИИ) ---------- */
  function renderAttachmentRows() {
    var wrap = document.getElementById("pub-attachments");
    if (!wrap) return;
    if (!pendingAttachments.length) {
      wrap.innerHTML = '<p class="hint">Вложений пока нет. Изображения, афиши, видео и документы (до 5 МБ) сохраняются локально в IndexedDB этого браузера.</p>';
      return;
    }
    wrap.innerHTML = pendingAttachments.map(function (att, idx) {
      var kb = att.size ? Math.max(1, Math.round(att.size / 1024)) + " КБ" : "";
      return (
        '<div class="attach-item" data-att-id="' + esc(att.id) + '">' +
          '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
            '<span class="attach-preview-slot" data-slot="' + esc(att.id) + '"></span>' +
            '<div style="min-width:0;"><b>' + esc(att.name) + '</b><span class="row-sub">' + esc((att.type || "файл") + (kb ? " · " + kb : "")) + "</span></div>" +
          "</div>" +
          '<div class="toolbar">' +
            '<button type="button" class="secondary sm" data-action="download-att" data-att-id="' + esc(att.id) + '">Скачать / открыть</button>' +
            '<button type="button" class="danger-soft sm" data-action="remove-att" data-idx="' + idx + '">Убрать</button>' +
          "</div>" +
        "</div>"
      );
    }).join("");
    pendingAttachments.forEach(function (att) {
      if (!att.storedInIdb || !/^image\//.test(att.type || "")) return;
      files.get(att.id).then(function (rec) {
        if (!rec || !rec.blob) return;
        var slot = document.querySelector('[data-slot="' + att.id + '"]');
        if (!slot) return;
        var url = URL.createObjectURL(rec.blob);
        objectUrls.push(url);
        slot.innerHTML = '<img class="attach-thumb" src="' + url + '" alt="">';
      }).catch(function () {});
    });
  }

  function openPublication(id, preset) {
    var data = ctx.getData();
    var existing = id ? data.publications.find(function (p) { return p.id === id; }) : null;
    var pub = existing || model.normalizePublication(Object.assign({
      id: "",
      occasionId: "occ_" + model.uid(),
      occasion: "",
      channelId: (data.channels[0] && data.channels[0].id) || "",
      rubric: "",
      title: "",
      directionIds: [],
      scope: "center",
      eventId: "",
      eventDate: "",
      smmRecordId: "",
      campaignId: "",
      date: model.moscowToday(),
      start: null,
      end: null,
      text: "",
      sourceInfo: "",
      authorId: "emp_dev",
      approverId: "emp_director",
      publisherId: "emp_admin",
      status: "Запланирована",
      publishedUrl: "",
      metrics: { reach: "", engagement: "", leads: "", notes: "" },
      attachments: [],
      comments: [],
      history: []
    }, preset || {}));
    pendingAttachments = (pub.attachments || []).slice();

    var chOpts = data.channels.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (pub.channelId === c.id ? " selected" : "") + ">" + esc(c.name + " (" + c.platform + ")") + "</option>";
    }).join("");
    var events = data.records.filter(function (r) { return r.category === "Мероприятия"; });
    var eventOpts = '<option value="">Не привязано</option>' + events.map(function (e) {
      return '<option value="' + esc(e.id) + '"' + (pub.eventId === e.id ? " selected" : "") + ">" + esc(e.title + " · " + e.date) + "</option>";
    }).join("");
    var smmOpts = '<option value="">Не привязано</option>' + data.records.filter(function (r) { return r.category === "SMM и контент"; }).map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (pub.smmRecordId === r.id ? " selected" : "") + ">" + esc(r.title) + "</option>";
    }).join("");
    var campOpts = '<option value="">Без кампании</option>' + data.records.filter(function (r) { return r.category === "Маркетинг и набор"; }).map(function (r) {
      return '<option value="' + esc(r.id) + '"' + (pub.campaignId === r.id ? " selected" : "") + ">" + esc(r.title) + "</option>";
    }).join("");

    var relBtns = [];
    if (pub.eventId) {
      var ev = events.find(function (e) { return e.id === pub.eventId; });
      if (ev) relBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="record" data-id="' + esc(ev.id) + '">' + icon("link") + " Мероприятие: " + esc(ev.title) + "</button>");
    }
    if (existing) {
      var siblings = data.publications.filter(function (p) { return p.occasionId === existing.occasionId && p.id !== existing.id; });
      siblings.forEach(function (s) {
        var sch = model.channelById(data, s.channelId);
        relBtns.push('<button type="button" class="secondary sm" data-action="jump-entity" data-kind="publication" data-id="' + esc(s.id) + '">' + icon("channels") + " Адаптация: " + esc(sch ? sch.name : s.title) + "</button>");
      });
    }
    var relStrip = relBtns.length ? '<div class="related-strip">' + relBtns.join("") + "</div>" : "";
    var histCount = (pub.history || []).length + (pub.comments || []).length;
    var tabsHtml = existing
      ? '<div class="modal-tabs"><button type="button" class="modal-tab is-active" data-action="modal-tab" data-tab="main">Карточка публикации</button><button type="button" class="modal-tab" data-action="modal-tab" data-tab="history">История и комментарии (' + histCount + ")</button></div>"
      : "";

    var html =
      '<form id="pubForm" class="modal-form" novalidate>' +
        '<div class="modal-head">' +
          '<div class="modal-head-info"><h2 id="modal-title">' + (existing ? "Карточка публикации" : "Новая публикация") + "</h2></div>" +
          '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button>' +
        "</div>" +
        tabsHtml +
        '<div class="modal-body">' +
          '<p id="form-error" class="form-error" role="alert"></p>' +
          relStrip +
          '<div data-pane="main" class="form-grid">' +
            field("Заголовок публикации *", '<input name="title" required value="' + esc(pub.title) + '">', true) +
            field("Площадка и канал *", '<select name="channelId">' + chOpts + "</select>", false) +
            field("Статус готовности", '<select name="status">' + optionList(model.PUB_STATUSES, pub.status) + "</select>", false) +
            field("Информационный повод *", '<input name="occasion" required value="' + esc(pub.occasion) + '" placeholder="Общее событие или тема для адаптаций">', true) +
            field("Рубрика", '<input name="rubric" value="' + esc(pub.rubric) + '">', false) +
            field("Направления", multiSelect({ name: "direction", items: directionItems(), selected: selectedDirectionKeys(pub), placeholder: "Весь центр", full: true }), false) +
            '<div class="form-section-title">Даты публикации и мероприятия (раздельно)</div>' +
            field("Дата публикации *", '<input name="date" type="date" required value="' + esc(pub.date) + '">', false) +
            field("Дата мероприятия (отдельно)", '<input name="eventDate" type="date" value="' + esc(pub.eventDate || "") + '">', false) +
            field("Время публикации: начало", '<input name="startTime" type="time" value="' + esc(timeValue(pub.start, pub.date)) + '">', false) +
            field("Время публикации: конец", '<input name="endTime" type="time" value="' + esc(timeValue(pub.end, pub.date)) + '">', false) +
            field("Связанное мероприятие", '<select name="eventId">' + eventOpts + "</select>", false) +
            field("Связь с контент-планом SMM", '<select name="smmRecordId">' + smmOpts + "</select>", false) +
            field("Связанная кампания маркетинга", '<select name="campaignId">' + campOpts + "</select>", false) +
            field("Источник информации", '<input name="sourceInfo" value="' + esc(pub.sourceInfo || "") + '">', false) +
            '<div class="form-section-title">Роли подготовки и согласования</div>' +
            field("Автор материала", '<select name="authorId">' + employeeOptions(pub.authorId) + "</select>", false) +
            field("Согласующий", '<select name="approverId">' + employeeOptions(pub.approverId) + "</select>", false) +
            field("Ответственный за публикацию", '<select name="publisherId">' + employeeOptions(pub.publisherId) + "</select>", false) +
            field("Ссылка на опубликованный материал", '<input name="publishedUrl" type="url" value="' + esc(pub.publishedUrl || "") + '" placeholder="https://...">', false) +
            '<div class="form-section-title">Текст и вложения</div>' +
            '<div class="span-2">' +
              '<div class="toolbar between" style="margin-bottom:4px;"><span style="font-size:12px;font-weight:600;color:var(--text-muted);">Текст публикации</span><button type="button" class="secondary sm" data-action="copy-pub-text">' + icon("copy") + " Копировать текст</button></div>" +
              '<textarea name="text" rows="4" placeholder="Текст материала для выбранной площадки">' + esc(pub.text || "") + "</textarea>" +
            "</div>" +
            '<div class="span-2">' +
              '<div class="toolbar between" style="margin-bottom:6px;"><span style="font-size:12px;font-weight:600;color:var(--text-muted);">Изображения, афиши, видео и документы (локально)</span><label class="linkish secondary sm" style="cursor:pointer;">' + icon("clip") + ' Прикрепить файл<input type="file" id="pub-file-input" hidden multiple accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"></label></div>' +
              '<div id="pub-attachments" class="attach-list"></div>' +
            "</div>" +
            '<div class="form-section-title">Результаты и показатели</div>' +
            field("Охват", '<input name="m_reach" value="' + esc((pub.metrics && pub.metrics.reach) || "") + '">', false) +
            field("Вовлечённость / реакции", '<input name="m_engagement" value="' + esc((pub.metrics && pub.metrics.engagement) || "") + '">', false) +
            field("Заявки / переходы", '<input name="m_leads" value="' + esc((pub.metrics && pub.metrics.leads) || "") + '">', false) +
            field("Разбор результата", '<input name="m_notes" value="' + esc((pub.metrics && pub.metrics.notes) || "") + '">', false) +
          "</div>" +
          (existing ? renderHistoryPane(pub, "publication") : "") +
        "</div>" +
        '<div class="modal-foot">' +
          '<div class="toolbar">' +
            (existing ? '<button type="button" class="danger-soft sm" data-action="delete-pub" data-id="' + esc(existing.id) + '">Удалить</button>' : "") +
            (existing ? '<button type="button" class="secondary sm" data-action="adapt-pub" data-id="' + esc(existing.id) + '">+ Адаптация</button>' : "") +
            (existing ? '<button type="button" class="secondary sm" data-action="pub-task" data-id="' + esc(existing.id) + '">+ Задача</button>' : "") +
          "</div>" +
          '<div class="modal-foot-right">' +
            '<button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
            '<button type="submit">Сохранить</button>' +
          "</div>" +
        "</div>" +
      "</form>";

    openDialog(html);
    var form = document.getElementById("pubForm");
    form.dataset.id = existing ? existing.id : "";
    form.dataset.occasionId = pub.occasionId;
    renderAttachmentRows();
  }

  function savePubForm(form) {
    var data = ctx.getData();
    var rel = collectRelations(form);
    var title = form.title.value.trim();
    var occasion = form.occasion.value.trim();
    if (!title) { showError("Укажите заголовок публикации."); return; }
    if (!occasion) { showError("Укажите информационный повод."); return; }
    if (!form.date.value) { showError("Укажите дату публикации."); return; }

    var existing = form.dataset.id ? data.publications.find(function (p) { return p.id === form.dataset.id; }) : null;
    var patch = {
      title: title,
      occasionId: form.dataset.occasionId || ("occ_" + model.uid()),
      occasion: occasion,
      channelId: form.channelId.value,
      rubric: form.rubric.value.trim(),
      directionIds: rel.directionIds,
      scope: rel.directionIds.length ? rel.scope : "center",
      eventId: form.eventId.value,
      eventDate: form.eventDate.value,
      smmRecordId: form.smmRecordId.value,
      campaignId: form.campaignId.value,
      date: form.date.value,
      text: form.text.value,
      sourceInfo: form.sourceInfo.value.trim(),
      authorId: form.authorId.value,
      approverId: form.approverId.value,
      publisherId: form.publisherId.value,
      status: form.status.value,
      publishedUrl: form.publishedUrl.value.trim(),
      metrics: {
        reach: form.m_reach.value.trim(),
        engagement: form.m_engagement.value.trim(),
        leads: form.m_leads.value.trim(),
        notes: form.m_notes.value.trim()
      },
      attachments: pendingAttachments.slice()
    };
    var intervalErr = applyInterval(existing || {}, form, patch);
    if (intervalErr) { showError(intervalErr); return; }

    if (existing) {
      patch.history = model.recordChanges(existing, patch, [
        ["status", "Статус"],
        ["date", "Дата публикации"],
        ["authorId", "Автор", function (id) { return model.employeeName(id) || "—"; }],
        ["approverId", "Согласующий", function (id) { return model.employeeName(id) || "—"; }],
        ["publisherId", "Публикующий", function (id) { return model.employeeName(id) || "—"; }]
      ]);
      data.publications = data.publications.map(function (p) { return p.id === existing.id ? Object.assign({}, p, patch) : p; });
    } else {
      data.publications.push(model.normalizePublication(Object.assign({ id: "pub_" + model.uid() }, patch)));
    }
    store.save(data);
    dirty = false;
    document.getElementById("modal").close();
    ctx.render();
    ctx.toast(existing ? "Публикация обновлена" : "Публикация создана");
  }

  /* ---------- ПАСПОРТ НАПРАВЛЕНИЯ ---------- */
  function openPassport(directionId) {
    var data = ctx.getData();
    var dir = model.DIRECTIONS.find(function (d) { return d.id === directionId; });
    if (!dir) return;
    var p = (data.directionPassports && data.directionPassports[directionId]) || {};
    var html =
      '<form id="passportForm" class="modal-form" novalidate>' +
        '<div class="modal-head">' +
          '<div class="modal-head-info"><h2 id="modal-title">Паспорт направления: ' + esc(dir.name) + "</h2></div>" +
          '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">×</button>' +
        "</div>" +
        '<div class="modal-body">' +
          '<p id="form-error" class="form-error" role="alert"></p>' +
          '<div class="form-grid">' +
            field("Руководитель / ведущий направления", '<select name="leadId">' + employeeOptions(p.leadId) + "</select>", false) +
            field("Возраст, формат, вместимость", '<input name="ageFormat" value="' + esc(p.ageFormat || "") + '">', false) +
            field("Образовательные продукты и программы", '<textarea name="products">' + esc(p.products || "") + "</textarea>", true) +
            field("УТП и позиционирование", '<textarea name="utp">' + esc(p.utp || "") + "</textarea>", true) +
            field("Качество образования, диагностика, педсоветы", '<textarea name="qualityNote">' + esc(p.qualityNote || "") + "</textarea>", false) +
            field("Расписание и загрузка групп", '<textarea name="scheduleNote">' + esc(p.scheduleNote || "") + "</textarea>", false) +
          "</div>" +
        "</div>" +
        '<div class="modal-foot">' +
          "<div></div>" +
          '<div class="modal-foot-right">' +
            '<button type="button" class="secondary" data-action="close-modal">Отмена</button>' +
            '<button type="submit">Сохранить паспорт</button>' +
          "</div>" +
        "</div>" +
      "</form>";
    openDialog(html);
    document.getElementById("passportForm").dataset.id = directionId;
  }

  function savePassportForm(form) {
    var data = ctx.getData();
    var id = form.dataset.id;
    data.directionPassports = data.directionPassports || {};
    data.directionPassports[id] = {
      leadId: form.leadId.value,
      ageFormat: form.ageFormat.value.trim(),
      products: form.products.value.trim(),
      utp: form.utp.value.trim(),
      qualityNote: form.qualityNote.value.trim(),
      scheduleNote: form.scheduleNote.value.trim()
    };
    store.save(data);
    dirty = false;
    document.getElementById("modal").close();
    ctx.render();
    ctx.toast("Паспорт направления сохранён");
  }

  function bindModalEvents() {
    var modal = document.getElementById("modal");

    modal.addEventListener("input", function (e) {
      if (e.target.id === "comment-text" || e.target.id === "comment-author") return;
      dirty = true;
    });
    modal.addEventListener("change", function (e) {
      if (e.target.id === "comment-text" || e.target.id === "comment-author") return;
      if (e.target.id === "pub-file-input") {
        var list = Array.prototype.slice.call(e.target.files || []);
        e.target.value = "";
        Promise.all(list.map(function (file) {
          return files.put(file).then(function (meta) {
            pendingAttachments.push(meta);
            dirty = true;
          }).catch(function (err) {
            ctx.toast(err.message || "Не удалось прикрепить файл", true);
          });
        })).then(renderAttachmentRows);
        return;
      }
      dirty = true;
      var box = e.target.closest(".ui-multi");
      if (box) refreshMultiLabel(box);
    });

    modal.addEventListener("cancel", function (e) {
      e.preventDefault();
      requestClose(false);
    });

    modal.addEventListener("submit", function (e) {
      e.preventDefault();
      var form = e.target;
      if (form.id === "taskForm") saveTaskForm(form);
      else if (form.id === "meetingForm") saveMeetingForm(form);
      else if (form.id === "recordForm") saveRecordForm(form);
      else if (form.id === "channelForm") saveChannelForm(form);
      else if (form.id === "pubForm") savePubForm(form);
      else if (form.id === "passportForm") savePassportForm(form);
    });

    modal.addEventListener("click", async function (e) {
      var btn = e.target.closest("[data-action]");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      var id = btn.getAttribute("data-id");

      if (action === "modal-tab") {
        activeTab = btn.getAttribute("data-tab");
        Array.prototype.forEach.call(modal.querySelectorAll(".modal-tab"), function (t) {
          t.classList.toggle("is-active", t === btn);
        });
        Array.prototype.forEach.call(modal.querySelectorAll("[data-pane]"), function (p) {
          p.hidden = p.getAttribute("data-pane") !== activeTab;
        });
        return;
      }
      if (action === "jump-entity") {
        var ok = await requestClose(false);
        if (!ok) return;
        ctx.openByKind(btn.getAttribute("data-kind"), id);
        return;
      }
      if (action === "copy-pub-text") {
        var ta = modal.querySelector('textarea[name="text"]');
        var text = ta ? ta.value : "";
        if (!text) { ctx.toast("Текст публикации пуст"); return; }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { ctx.toast("Текст скопирован"); }).catch(function () { ctx.toast("Не удалось скопировать", true); });
        } else {
          ta.select();
          document.execCommand("copy");
          ctx.toast("Текст скопирован");
        }
        return;
      }
      if (action === "download-att") {
        var attId = btn.getAttribute("data-att-id");
        files.get(attId).then(function (rec) {
          if (!rec || !rec.blob) { ctx.toast("Файл не найден в локальном хранилище этого браузера", true); return; }
          var url = URL.createObjectURL(rec.blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = rec.name || "file";
          a.target = "_blank";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        });
        return;
      }
      if (action === "remove-att") {
        var idx = Number(btn.getAttribute("data-idx"));
        var removed = pendingAttachments.splice(idx, 1)[0];
        if (removed && removed.storedInIdb) files.remove(removed.id);
        dirty = true;
        renderAttachmentRows();
        return;
      }
      if (action === "add-comment") {
        var textEl = document.getElementById("comment-text");
        var authorEl = document.getElementById("comment-author");
        var body = textEl ? textEl.value.trim() : "";
        if (!body) return;
        var kind = btn.getAttribute("data-kind");
        var data = ctx.getData();
        var list = kind === "task" ? data.tasks : (kind === "meeting" ? data.meetings : (kind === "publication" ? data.publications : data.records));
        var target = list.find(function (x) { return x.id === id; });
        if (!target) return;
        target.comments = target.comments || [];
        target.comments.unshift({ id: model.uid(), at: model.moscowStamp(), authorId: authorEl ? authorEl.value : "", text: body });
        store.save(data);
        var keepTab = "history";
        dirty = false;
        ctx.openByKind(kind, id);
        var tabBtn = modal.querySelector('[data-action="modal-tab"][data-tab="' + keepTab + '"]');
        if (tabBtn) tabBtn.click();
        ctx.toast("Комментарий добавлен");
      }
    });
  }

  window.Planerka.modals = {
    init: function (context) {
      ctx = context;
      bindModalEvents();
    },
    multiSelect: multiSelect,
    refreshMultiLabel: refreshMultiLabel,
    closeAllMultis: closeAllMultis,
    askConfirm: askConfirm,
    requestClose: requestClose,
    openTask: openTask,
    openMeeting: openMeeting,
    openRecord: openRecord,
    openChannel: openChannel,
    openPublication: openPublication,
    openPassport: openPassport,
    isDirty: function () { return dirty; }
  };
})();
