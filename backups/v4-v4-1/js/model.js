/* Правила предметной области V4-1. Экраны берут просрочку, статусы и связи отсюда. */
(function () {
  var TZ = "Europe/Moscow";
  var STATUSES = [
    "Новая",
    "Запланирована",
    "В работе",
    "Ожидает информации",
    "На согласовании",
    "На проверке",
    "Требует доработки",
    "Приостановлена",
    "Выполнена",
    "Отменена"
  ];
  var CLOSED = ["Выполнена", "Отменена"];
  var STATUS_MAP = {
    "Запланировано": "Запланирована",
    "Выполнено": "Выполнена",
    "новая": "Новая",
    "запланирована": "Запланирована",
    "в работе": "В работе",
    "ожидает информации": "Ожидает информации",
    "на согласовании": "На согласовании",
    "на проверке": "На проверке",
    "требует доработки": "Требует доработки",
    "приостановлена": "Приостановлена",
    "выполнена": "Выполнена",
    "отменена": "Отменена"
  };
  var DIRECTIONS = [
    { id: "direction_family", name: "Семейные классы", order: 1 },
    { id: "direction_english", name: "Английский язык", order: 2 },
    { id: "direction_chinese", name: "Китайский язык", order: 3 },
    { id: "direction_school", name: "Центр подготовки к школе", order: 4 },
    { id: "direction_samorodki", name: "Самородки", order: 5 }
  ];
  var DIR_BY_NAME = {
    "Семейные классы": "direction_family",
    "Английский язык": "direction_english",
    "Китайский язык": "direction_chinese",
    "Центр подготовки к школе": "direction_school",
    "Подготовка к школе": "direction_school",
    "Самородки": "direction_samorodki"
  };
  var ROLES = ["Директор", "Администратор", "Менеджер проектов", "Педагог", "Собственник"];
  var ROLE_EMP = {
    "Директор": "emp_director",
    "Администратор": "emp_admin",
    "Педагог": "emp_teacher",
    "Менеджер проектов": "emp_dev"
  };
  var EMPLOYEES = [
    { id: "emp_director", name: "Марина Соколова", role: "Директор" },
    { id: "emp_admin", name: "Олег Никитин", role: "Администратор" },
    { id: "emp_teacher", name: "Елена Круглова", role: "Педагог" },
    { id: "emp_dev", name: "Павел Орлов", role: "Менеджер проектов" }
  ];
  var FUNCTIONS = [
    { id: "fn_ops", name: "Операционное управление" },
    { id: "fn_shift", name: "Смена администратора" },
    { id: "fn_teach", name: "Педагогический процесс" },
    { id: "fn_marketing", name: "Маркетинг и набор" },
    { id: "fn_lead", name: "Ведение направления" }
  ];
  var PAGES = [
    ["overview", "Обзор"],
    ["directions", "Направления"],
    ["tasks", "Задачи"],
    ["calendar", "Календарь"],
    ["meetings", "Планёрки"],
    ["goals", "Цели и развитие"],
    ["marketing", "Маркетинг и набор"],
    ["smm", "SMM и контент"],
    ["events", "Мероприятия"],
    ["resources", "Сайт и ресурсы"],
    ["reviews", "Отзывы"],
    ["team", "Команда и найм"],
    ["knowledge", "Регламенты и обучение"],
    ["finance", "Финансовый план"],
    ["owners", "Собственники"]
  ];
  var MODULES = {
    goals: ["Цели и развитие", "Цель"],
    marketing: ["Маркетинг и набор", "Кампания"],
    smm: ["SMM и контент", "Публикация"],
    events: ["Мероприятия", "Мероприятие"],
    resources: ["Сайт и ресурсы", "Проверка ресурса"],
    reviews: ["Отзывы", "Работа с отзывами"],
    team: ["Команда и найм", "Кадровый план"],
    knowledge: ["Регламенты и обучение", "Материал"],
    finance: ["Финансовый план", "Статья плана"]
  };
  var CATEGORIES = ["Операционная работа"].concat(PAGES.filter(function (page) {
    return MODULES[page[0]];
  }).map(function (page) { return MODULES[page[0]][0]; }));
  var MEETING_TYPES = ["Общая", "Педагогическая", "Стратегическая", "По направлению", "Проектная"];
  var PRIORITIES = ["Низкий", "Обычный", "Высокий", "Критический"];

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function moscowToday(now) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(now || new Date());
  }

  function addDays(iso, days) {
    var parts = String(iso).split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    date.setUTCDate(date.getUTCDate() + days);
    return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(date.getUTCDate());
  }

  function addMonths(iso, count) {
    var parts = String(iso).split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1 + count, 1));
    var last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    var day = Math.min(parts[2], last);
    return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(day);
  }

  function startOfWeek(iso) {
    var parts = String(iso).split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    var weekday = date.getUTCDay();
    var shift = weekday === 0 ? -6 : 1 - weekday;
    return addDays(iso, shift);
  }

  function mapStatus(value) {
    if (!value) return "";
    if (STATUSES.indexOf(value) !== -1) return value;
    return STATUS_MAP[value] || value;
  }

  function isClosed(status) {
    return CLOSED.indexOf(mapStatus(status)) !== -1;
  }

  function isOverdue(entity, today) {
    if (!entity || entity.kind === "meeting" || entity.kind === "record") return false;
    var date = entity.date || entity.dueDate || "";
    return !isClosed(entity.status) && Boolean(date) && date < today;
  }

  function linkDirection(dir) {
    if (!dir || dir === "Весь центр") return { directionIds: [], scope: "center" };
    var id = DIR_BY_NAME[dir];
    if (!id) return { directionIds: [], scope: "custom" };
    return { directionIds: [id], scope: "direction" };
  }

  function defaultFunctions(raw) {
    var category = raw.category || "";
    if (category === "Маркетинг и набор" || category === "SMM и контент" || category === "Отзывы") return ["fn_marketing"];
    if (category === "Цели и развитие" || category === "Мероприятия" || category === "Команда и найм") return ["fn_lead"];
    if (raw.who === "Педагог") return ["fn_teach"];
    if (raw.who === "Администратор") return ["fn_shift"];
    if (raw.who === "Менеджер проектов") return ["fn_marketing"];
    return ["fn_ops"];
  }

  function asArray(value, fallback) {
    return Array.isArray(value) ? value.slice() : fallback.slice();
  }

  function normalizeTask(raw) {
    var source = raw || {};
    var linked = linkDirection(source.dir);
    var directionIds = Array.isArray(source.directionIds) ? source.directionIds.slice() : linked.directionIds;
    var scope = source.scope || (directionIds.length ? "direction" : linked.scope);
    return Object.assign({}, source, {
      status: mapStatus(source.status) || "Запланирована",
      legacyStatus: source.legacyStatus || source.status || "",
      directionIds: directionIds,
      scope: scope,
      functionIds: asArray(source.functionIds, defaultFunctions(source)),
      ownerId: source.ownerId || ROLE_EMP[source.who] || "",
      participantIds: asArray(source.participantIds, []),
      date: source.date || "",
      start: source.start || null,
      end: source.end || null,
      blocker: source.blocker || "",
      blocked: Boolean(source.blocked),
      risk: Boolean(source.risk),
      owner: Boolean(source.owner),
      priority: source.priority || "",
      category: source.category || "",
      link: source.link || "",
      who: source.who || "",
      dir: source.dir || (scope === "center" ? "Весь центр" : "")
    });
  }

  function normalizeMeeting(raw) {
    var source = raw || {};
    return Object.assign({}, source, {
      task: source.task || "",
      ownerId: source.ownerId || "",
      participantIds: asArray(source.participantIds, []),
      functionIds: asArray(source.functionIds, ["fn_ops"]),
      directionIds: asArray(source.directionIds, []),
      scope: source.scope || "center",
      start: source.start || null,
      end: source.end || null,
      date: source.date || "",
      decision: source.decision || "",
      type: source.type || "Общая"
    });
  }

  function normalizeRecord(raw) {
    var source = raw || {};
    var linked = linkDirection(source.dir);
    var directionIds = Array.isArray(source.directionIds) ? source.directionIds.slice() : linked.directionIds;
    return Object.assign({}, source, {
      status: mapStatus(source.status) || "Запланирована",
      legacyStatus: source.legacyStatus || source.status || "",
      directionIds: directionIds,
      scope: source.scope || (directionIds.length ? "direction" : linked.scope),
      functionIds: asArray(source.functionIds, defaultFunctions(source)),
      ownerId: source.ownerId || ROLE_EMP[source.who] || "",
      participantIds: asArray(source.participantIds, []),
      date: source.date || "",
      start: source.start || null,
      end: source.end || null,
      plan: source.plan || "",
      fact: source.fact || "",
      source: source.source || "",
      description: source.description || "",
      who: source.who || "",
      dir: source.dir || ""
    });
  }

  function createSeed(today) {
    function day(offset) { return addDays(today, offset); }
    var taskRows = [
      ["t0", "Подготовить план набора", "Семейные классы", "Директор", 7, "Запланировано", false],
      ["t1", "Обновить расписание на сайте", "Английский язык", "Администратор", 2, "В работе", false],
      ["t2", "Согласовать разговорный клуб", "Китайский язык", "Педагог", -2, "В работе", false],
      ["t3", "Подготовить пробное занятие", "Центр подготовки к школе", "Педагог", 4, "На проверке", false],
      ["t4", "Утвердить концепцию запуска", "Самородки", "Собственник", 3, "Запланировано", true],
      ["t5", "Собрать обратную связь родителей", "Английский язык", "Администратор", -1, "Выполнено", false],
      ["t6", "Согласовать календарь мероприятий", "Семейные классы", "Менеджер проектов", 5, "В работе", false]
    ];
    var tasks = taskRows.map(function (row) {
      return normalizeTask({
        id: row[0],
        title: row[1],
        dir: row[2],
        who: row[3],
        date: day(row[4]),
        status: row[5],
        owner: row[6]
      });
    });
    var meetings = [normalizeMeeting({
      id: "m1",
      title: "Общая планёрка",
      type: "Общая",
      date: day(1),
      decision: "Согласовать план набора на следующий месяц",
      task: "",
      ownerId: "emp_director"
    })];
    var recordRows = [
      ["r0", "Цели и развитие", "План набора на новый сезон", "Семейные классы", "Утвердить план развития и показатели", "Менеджер проектов"],
      ["r1", "Маркетинг и набор", "Набор на подготовку к школе", "Центр подготовки к школе", "Сайт, ВК, чат-боты, нейропродавцы, рекомендации; план и факт набора", "Менеджер проектов"],
      ["r2", "SMM и контент", "Анонс пробного занятия", "Английский язык", "ВК: подготовить текст, визуал и согласовать публикацию", "Менеджер проектов"],
      ["r3", "Мероприятия", "День открытых дверей", "Весь центр", "Программа, команда, приглашения, итоги", "Менеджер проектов"],
      ["r4", "Сайт и ресурсы", "Актуальность расписания и цен", "Весь центр", "Сайт, посадочные страницы, боты и социальные сети", "Менеджер проектов"],
      ["r5", "Отзывы", "Приглашение родителей оставить отзыв", "Весь центр", "Яндекс Карты, 2ГИС и другие площадки; только подлинные отзывы", "Менеджер проектов"],
      ["r6", "Команда и найм", "Поиск преподавателя", "Китайский язык", "Вакансия, отбор, собеседование, адаптация", "Директор"],
      ["r7", "Регламенты и обучение", "Вводное обучение администратора", "Весь центр", "Регламент смены, стандарты общения, проверка знаний", "Менеджер проектов"],
      ["r8", "Финансовый план", "Бюджет кампании набора", "Самородки", "Согласовать лимит и фиксировать фактические расходы", "Менеджер проектов"]
    ];
    var records = recordRows.map(function (row, index) {
      return normalizeRecord({
        id: row[0],
        category: row[1],
        title: row[2],
        dir: row[3],
        description: row[4],
        who: row[5],
        date: day(index + 2),
        status: "Запланировано",
        plan: "",
        fact: "",
        source: ""
      });
    });
    return { schemaVersion: 4, tasks: tasks, meetings: meetings, records: records };
  }

  function directionName(id) {
    var found = DIRECTIONS.find(function (item) { return item.id === id; });
    return found ? found.name : id;
  }

  function employeeName(id) {
    var found = EMPLOYEES.find(function (item) { return item.id === id; });
    return found ? found.name : "";
  }

  function functionName(id) {
    var found = FUNCTIONS.find(function (item) { return item.id === id; });
    return found ? found.name : id;
  }

  function directionLabels(entity) {
    var ids = entity.directionIds || [];
    if (!ids.length || entity.scope === "center" && !ids.length) return ["Весь центр"];
    var names = ids.map(directionName);
    if (entity.scope === "center") names.push("Весь центр");
    return names;
  }

  function personKeys(entity) {
    return [entity.ownerId].concat(entity.participantIds || []).filter(Boolean);
  }

  function directionKeys(entity) {
    var ids = (entity.directionIds || []).slice();
    if (entity.scope === "center" || entity.dir === "Весь центр") {
      if (ids.indexOf("center") === -1) ids.push("center");
    }
    if (!ids.length) ids.push(entity.scope === "custom" ? "custom" : "center");
    return ids;
  }

  function overlaps(selected, values) {
    if (!selected || !selected.length) return true;
    return values.some(function (value) { return selected.indexOf(value) !== -1; });
  }

  function matchesTaskFilters(task, filters, today) {
    var query = (filters.query || "").trim().toLowerCase();
    if (query && String(task.title || "").toLowerCase().indexOf(query) === -1) return false;
    if (filters.direction === "center" && directionKeys(task).indexOf("center") === -1) return false;
    if (filters.direction && filters.direction !== "center" && (task.directionIds || []).indexOf(filters.direction) === -1) return false;
    if (filters.status && mapStatus(task.status) !== filters.status && task.status !== filters.status) return false;
    if (filters.late && !isOverdue(task, today)) return false;
    if (filters.open && isClosed(task.status)) return false;
    if (filters.due && task.date !== filters.due) return false;
    if (filters.blocker && !(task.blocker || task.blocked)) return false;
    if (filters.owner && !(task.owner && !isClosed(task.status))) return false;
    return true;
  }

  function dayStart(iso) {
    return new Date(iso + "T00:00:00+03:00").getTime();
  }

  function intervalOn(entity, iso) {
    if (!entity.start || !entity.end) return false;
    var start = new Date(entity.start).getTime();
    var end = new Date(entity.end).getTime();
    if (isNaN(start) || isNaN(end)) return false;
    return start < dayStart(addDays(iso, 1)) && end > dayStart(iso);
  }

  function buckets(entity, iso, kind) {
    var result = [];
    if (intervalOn(entity, iso)) result.push("interval");
    var date = entity.date || "";
    if (!entity.start && date === iso) result.push("untimed");
    if (kind === "task" && date === iso && entity.start && !intervalOn(entity, iso)) result.push("deadline");
    return result;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  window.Planerka = window.Planerka || {};
  window.Planerka.model = {
    TZ: TZ,
    STATUSES: STATUSES,
    DIRECTIONS: DIRECTIONS,
    ROLES: ROLES,
    EMPLOYEES: EMPLOYEES,
    FUNCTIONS: FUNCTIONS,
    PAGES: PAGES,
    MODULES: MODULES,
    CATEGORIES: CATEGORIES,
    MEETING_TYPES: MEETING_TYPES,
    PRIORITIES: PRIORITIES,
    moscowToday: moscowToday,
    addDays: addDays,
    addMonths: addMonths,
    startOfWeek: startOfWeek,
    mapStatus: mapStatus,
    isClosed: isClosed,
    isOverdue: isOverdue,
    normalizeTask: normalizeTask,
    normalizeMeeting: normalizeMeeting,
    normalizeRecord: normalizeRecord,
    createSeed: createSeed,
    directionName: directionName,
    employeeName: employeeName,
    functionName: functionName,
    directionLabels: directionLabels,
    personKeys: personKeys,
    directionKeys: directionKeys,
    overlaps: overlaps,
    matchesTaskFilters: matchesTaskFilters,
    intervalOn: intervalOn,
    buckets: buckets,
    uid: uid
  };
})();
