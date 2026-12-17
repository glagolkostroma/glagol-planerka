/* Единая предметная модель V4. Одна сущность — одна запись — один стабильный ID. */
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
  var CLOSED = ["Выполнена", "Отменена", "Опубликована", "Проведена", "Архивный"];

  var PUB_STATUSES = [
    "Идея",
    "Запланирована",
    "В подготовке",
    "На согласовании",
    "Требует доработки",
    "Готова",
    "Опубликована",
    "Отменена"
  ];

  var MEETING_STATUSES = ["Запланирована", "Проведена", "Отменена"];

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

  /* 16 разделов: 15 исходных V3 + «Каналы и публикации» сразу после «SMM и контент». */
  var PAGES = [
    ["overview", "Обзор", "work"],
    ["directions", "Направления", "work"],
    ["tasks", "Задачи", "work"],
    ["calendar", "Календарь", "work"],
    ["meetings", "Планёрки", "work"],
    ["goals", "Цели и развитие", "growth"],
    ["marketing", "Маркетинг и набор", "growth"],
    ["smm", "SMM и контент", "growth"],
    ["channels", "Каналы и публикации", "growth"],
    ["events", "Мероприятия", "growth"],
    ["resources", "Сайт и ресурсы", "growth"],
    ["reviews", "Отзывы", "growth"],
    ["team", "Команда и найм", "org"],
    ["knowledge", "Регламенты и обучение", "org"],
    ["finance", "Финансовый план", "org"],
    ["owners", "Собственники", "org"]
  ];

  var NAV_GROUPS = [
    ["work", "Рабочее пространство"],
    ["growth", "Развитие и коммуникации"],
    ["org", "Организация и финансы"]
  ];

  var MODULES = {
    goals: ["Цели и развитие", "Цель"],
    marketing: ["Маркетинг и набор", "Кампания"],
    smm: ["SMM и контент", "Элемент SMM"],
    events: ["Мероприятия", "Мероприятие"],
    resources: ["Сайт и ресурсы", "Цифровой ресурс"],
    reviews: ["Отзывы", "Работа с отзывами"],
    team: ["Команда и найм", "Кадровый план"],
    knowledge: ["Регламенты и обучение", "Документ / регламент"],
    finance: ["Финансовый план", "Статья плана"]
  };

  var CATEGORIES = ["Операционная работа"].concat(
    Object.keys(MODULES).map(function (key) { return MODULES[key][0]; }),
    ["Каналы и публикации"]
  );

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

  function moscowStamp() {
    var parts = new Intl.DateTimeFormat("ru-RU", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date());
    return parts;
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

  function diffDays(fromIso, toIso) {
    var a = String(fromIso).split("-").map(Number);
    var b = String(toIso).split("-").map(Number);
    var ms = Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2]);
    return Math.round(ms / 86400000);
  }

  function mapStatus(value) {
    if (!value) return "";
    if (STATUSES.indexOf(value) !== -1 || PUB_STATUSES.indexOf(value) !== -1 || MEETING_STATUSES.indexOf(value) !== -1) return value;
    return STATUS_MAP[value] || value;
  }

  function isClosed(status) {
    return CLOSED.indexOf(mapStatus(status)) !== -1;
  }

  function isOverdue(entity, today) {
    if (!entity || entity.kind === "meeting" || entity.kind === "record" || entity.kind === "publication") return false;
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
    if (category === "Маркетинг и набор" || category === "SMM и контент" || category === "Отзывы" || category === "Каналы и публикации") return ["fn_marketing"];
    if (category === "Цели и развитие" || category === "Мероприятия" || category === "Команда и найм") return ["fn_lead"];
    if (raw.who === "Педагог") return ["fn_teach"];
    if (raw.who === "Администратор") return ["fn_shift"];
    if (raw.who === "Менеджер проектов") return ["fn_marketing"];
    return ["fn_ops"];
  }

  function asArray(value, fallback) {
    return Array.isArray(value) ? value.slice() : (fallback ? fallback.slice() : []);
  }

  function syncDir(directionIds, scope, rawDir) {
    if (directionIds.length) return directionName(directionIds[0]);
    if (scope === "center") return "Весь центр";
    return rawDir || "";
  }

  function normalizeTask(raw) {
    var source = raw || {};
    var linked = linkDirection(source.dir);
    var directionIds = Array.isArray(source.directionIds) ? source.directionIds.filter(Boolean) : linked.directionIds;
    var scope = source.scope || (directionIds.length ? "direction" : linked.scope);
    var date = source.date || "";
    return Object.assign({}, source, {
      status: mapStatus(source.status) || "Запланирована",
      legacyStatus: source.legacyStatus || source.status || "",
      directionIds: directionIds,
      scope: scope,
      functionIds: asArray(source.functionIds, defaultFunctions(source)),
      ownerId: source.ownerId !== undefined ? source.ownerId : (ROLE_EMP[source.who] || ""),
      participantIds: asArray(source.participantIds, []),
      date: date,
      originalDate: source.originalDate || date,
      start: source.start || null,
      end: source.end || null,
      blocker: source.blocker || "",
      blocked: Boolean(source.blocked),
      risk: Boolean(source.risk),
      owner: Boolean(source.owner),
      priority: source.priority || "",
      category: source.category || "",
      link: source.link || "",
      meetingId: source.meetingId || "",
      publicationId: source.publicationId || "",
      result: source.result || "",
      acceptance: source.acceptance || "",
      comments: asArray(source.comments, []),
      history: asArray(source.history, []),
      who: source.who || "",
      dir: syncDir(directionIds, scope, source.dir)
    });
  }

  function normalizeMeeting(raw) {
    var source = raw || {};
    var directionIds = Array.isArray(source.directionIds) ? source.directionIds.filter(Boolean) : [];
    var scope = source.scope || (directionIds.length ? "direction" : "center");
    return Object.assign({}, source, {
      task: source.task || "",
      status: source.status || "Запланирована",
      ownerId: source.ownerId !== undefined ? source.ownerId : "",
      participantIds: asArray(source.participantIds, []),
      functionIds: asArray(source.functionIds, ["fn_ops"]),
      directionIds: directionIds,
      scope: scope,
      start: source.start || null,
      end: source.end || null,
      date: source.date || "",
      decision: source.decision || "",
      agenda: source.agenda || "",
      protocol: source.protocol || "",
      questions: source.questions || "",
      results: source.results || "",
      type: source.type || "Общая",
      history: asArray(source.history, []),
      comments: asArray(source.comments, [])
    });
  }

  function normalizeRecord(raw) {
    var source = raw || {};
    var linked = linkDirection(source.dir);
    var directionIds = Array.isArray(source.directionIds) ? source.directionIds.filter(Boolean) : linked.directionIds;
    var scope = source.scope || (directionIds.length ? "direction" : linked.scope);
    return Object.assign({}, source, {
      status: mapStatus(source.status) || "Запланирована",
      legacyStatus: source.legacyStatus || source.status || "",
      directionIds: directionIds,
      scope: scope,
      functionIds: asArray(source.functionIds, defaultFunctions(source)),
      ownerId: source.ownerId !== undefined ? source.ownerId : (ROLE_EMP[source.who] || ""),
      participantIds: asArray(source.participantIds, []),
      date: source.date || "",
      start: source.start || null,
      end: source.end || null,
      plan: source.plan || "",
      fact: source.fact || "",
      source: source.source || "",
      description: source.description || "",
      meta: source.meta && typeof source.meta === "object" ? Object.assign({}, source.meta) : {},
      comments: asArray(source.comments, []),
      history: asArray(source.history, []),
      who: source.who || "",
      dir: syncDir(directionIds, scope, source.dir)
    });
  }

  function normalizeChannel(raw) {
    var source = raw || {};
    return Object.assign({}, source, {
      id: source.id || uid(),
      name: source.name || "",
      platform: source.platform || "Другое",
      ownerId: source.ownerId || "",
      resourceRecordId: source.resourceRecordId || "",
      active: source.active !== false,
      isIndependent: Boolean(source.isIndependent),
      notes: source.notes || ""
    });
  }

  function normalizePublication(raw) {
    var source = raw || {};
    var directionIds = Array.isArray(source.directionIds) ? source.directionIds.filter(Boolean) : [];
    var scope = source.scope || (directionIds.length ? "direction" : "center");
    return Object.assign({}, source, {
      id: source.id || uid(),
      occasionId: source.occasionId || ("occ_" + (source.id || uid())),
      occasion: source.occasion || "",
      channelId: source.channelId || "",
      rubric: source.rubric || "",
      title: source.title || "",
      directionIds: directionIds,
      scope: scope,
      functionIds: asArray(source.functionIds, ["fn_marketing"]),
      eventId: source.eventId || "",
      eventDate: source.eventDate || "",
      smmRecordId: source.smmRecordId || "",
      campaignId: source.campaignId || "",
      date: source.date || "",
      start: source.start || null,
      end: source.end || null,
      text: source.text || "",
      sourceInfo: source.sourceInfo || "",
      authorId: source.authorId || "",
      approverId: source.approverId || "",
      publisherId: source.publisherId || "",
      status: PUB_STATUSES.indexOf(source.status) !== -1 ? source.status : (mapStatus(source.status) || "Запланирована"),
      publishedUrl: source.publishedUrl || "",
      metrics: source.metrics && typeof source.metrics === "object"
        ? Object.assign({ reach: "", engagement: "", leads: "", notes: "" }, source.metrics)
        : { reach: "", engagement: "", leads: "", notes: "" },
      attachments: asArray(source.attachments, []),
      comments: asArray(source.comments, []),
      history: asArray(source.history, [])
    });
  }

  function defaultPassports() {
    return {
      direction_family: {
        leadId: "emp_director",
        products: "Семейные классы (1–4 класс): очный мини-формат, сопровождение аттестации, проектная работа",
        ageFormat: "7–11 лет · очно, малые группы до 10 чел.",
        utp: "Спокойная среда, индивидуальный темп, тесная связь с родителями",
        qualityNote: "Педсоветы раз в месяц, диагностика освоения программы",
        scheduleNote: "Будни 09:00–13:30"
      },
      direction_english: {
        leadId: "emp_teacher",
        products: "Английский язык для школьников и дошкольников, разговорный клуб, подготовка к экзаменам",
        ageFormat: "5–17 лет · очно и гибридно, уровни Starter–B1",
        utp: "Коммуникативная методика, регулярные открытые занятия и диагностика прогресса",
        qualityNote: "Обратная связь родителям по итогам модуля, посещаемость и отработки",
        scheduleNote: "Пн–Сб, утренние и дневные группы"
      },
      direction_chinese: {
        leadId: "emp_teacher",
        products: "Китайский язык для детей и подростков, разговорный клуб, подготовка к YCT/HSK",
        ageFormat: "7–16 лет · мини-группы до 8 чел.",
        utp: "Игровое освоение иероглифики, культурные мини-проекты и разговорная практика",
        qualityNote: "Контроль произношения, промежуточные мини-зачёты",
        scheduleNote: "Вт, Чт, Сб"
      },
      direction_school: {
        leadId: "emp_dev",
        products: "Центр подготовки к школе: чтение, счёт, логика, развитие речи, адаптация к уроку",
        ageFormat: "5–7 лет · группы 1 и 2 года до школы",
        utp: "Мягкая адаптация без стресса, входная и итоговая диагностика готовности",
        qualityNote: "Индивидуальные рекомендации родителям по итогам четверти",
        scheduleNote: "Вечерние группы и группы выходного дня"
      },
      direction_samorodki: {
        leadId: "emp_director",
        products: "«Самородки»: проектная и творческая программа развития способностей",
        ageFormat: "8–15 лет · проектные смены и клубные встречи",
        utp: "Развитие самостоятельности, командных проектов и публичных выступлений",
        qualityNote: "Итоговые защиты проектов с участием родителей",
        scheduleNote: "По расписанию сезонных модулей"
      }
    };
  }

  function defaultChannels() {
    return [
      normalizeChannel({ id: "ch_vk", name: "Глаголь · ВКонтакте", platform: "ВКонтакте", ownerId: "emp_dev", resourceRecordId: "r4", active: true, notes: "Основное сообщество центра для родителей Костромы" }),
      normalizeChannel({ id: "ch_max", name: "Глаголь · MAX", platform: "MAX", ownerId: "emp_admin", resourceRecordId: "r4", active: true, notes: "Оперативные анонсы и напоминания для родителей" }),
      normalizeChannel({ id: "ch_dzen", name: "Глаголь · Дзен", platform: "Дзен", ownerId: "emp_dev", resourceRecordId: "r4", active: true, notes: "Экспертные статьи педагогов и обзоры программ" }),
      normalizeChannel({ id: "ch_site", name: "Сайт центра «Глаголь»", platform: "Сайт", ownerId: "emp_admin", resourceRecordId: "r4", active: true, notes: "Новости, расписание и посадочные страницы направлений" }),
      normalizeChannel({ id: "ch_project", name: "Кострома детям", platform: "Редакционный проект", ownerId: "emp_dev", resourceRecordId: "", active: true, isIndependent: true, notes: "Независимый редакционный канал без обязательной привязки к кампании" })
    ];
  }

  function createSeed(today) {
    function day(offset) { return addDays(today, offset); }
    var taskRows = [
      ["t0", "Подготовить план набора", "Семейные классы", "Директор", 7, "Запланировано", false, "Высокий", "Цели и развитие", "r0"],
      ["t1", "Обновить расписание на сайте", "Английский язык", "Администратор", 2, "В работе", false, "Обычный", "Сайт и ресурсы", "r4"],
      ["t2", "Согласовать разговорный клуб", "Китайский язык", "Педагог", -2, "В работе", false, "Высокий", "Операционная работа", ""],
      ["t3", "Подготовить пробное занятие", "Центр подготовки к школе", "Педагог", 4, "На проверке", false, "Обычный", "Маркетинг и набор", "r1"],
      ["t4", "Утвердить концепцию запуска", "Самородки", "Собственник", 3, "Запланировано", true, "Критический", "Цели и развитие", ""],
      ["t5", "Собрать обратную связь родителей", "Английский язык", "Администратор", -1, "Выполнено", false, "Обычный", "Отзывы", "r5"],
      ["t6", "Согласовать календарь мероприятий", "Семейные классы", "Менеджер проектов", 5, "В работе", false, "Обычный", "Мероприятия", "r3"]
    ];
    var tasks = taskRows.map(function (row) {
      return normalizeTask({
        id: row[0],
        title: row[1],
        dir: row[2],
        who: row[3],
        date: day(row[4]),
        status: row[5],
        owner: row[6],
        priority: row[7],
        category: row[8],
        link: row[9]
      });
    });

    var meetings = [normalizeMeeting({
      id: "m1",
      title: "Общая планёрка",
      type: "Общая",
      date: day(1),
      start: day(1) + "T10:00:00+03:00",
      end: day(1) + "T11:00:00+03:00",
      decision: "Согласовать план набора на следующий месяц",
      agenda: "1. Статус открытых задач по направлениям.\n2. Подготовка ко Дню открытых дверей.\n3. Контроль просрочек и препятствий.",
      protocol: "",
      questions: "Нужно подтвердить лимит бюджета на набор «Самородков».",
      status: "Запланирована",
      task: "",
      ownerId: "emp_director",
      participantIds: ["emp_admin", "emp_teacher", "emp_dev"]
    })];

    var recordRows = [
      ["r0", "Цели и развитие", "План набора на новый сезон", "Семейные классы", "Утвердить план развития и показатели", "Менеджер проектов", { horizon: "Сезон", kpi: "Заполненность групп" }],
      ["r1", "Маркетинг и набор", "Набор на подготовку к школе", "Центр подготовки к школе", "Сайт, ВК, чат-боты, нейропродавцы, рекомендации; план и факт набора", "Менеджер проектов", { audience: "Родители детей 5–6 лет", product: "Центр подготовки к школе", channels: "Сайт, ВК, рекомендации", funnelStage: "Лиды → Пробные → Договор", budgetPlanned: "25000", budgetApproved: "20000" }],
      ["r2", "SMM и контент", "Анонс пробного занятия", "Английский язык", "ВК: подготовить текст, визуал и согласовать публикацию", "Менеджер проектов", { strategyType: "Контент-план", platforms: "ВКонтакте, MAX", rubric: "Открытые уроки", funnelStage: "Прогрев и запись", budgetPlanned: "12000" }],
      ["r3", "Мероприятия", "День открытых дверей", "Весь центр", "Программа, команда, приглашения, итоги", "Менеджер проектов", { eventType: "Маркетинговое", stage: "Подготовка", location: "Главный корпус, Кострома", capacity: "40 семей", campaignId: "r1", budgetPlanned: "18000", budgetApproved: "18000" }],
      ["r4", "Сайт и ресурсы", "Актуальность расписания и цен", "Весь центр", "Сайт, посадочные страницы, боты и социальные сети", "Менеджер проектов", { resourceType: "Сайт и соцсети", checkCadence: "Еженедельно", actualStatus: "Требует проверки" }],
      ["r5", "Отзывы", "Приглашение родителей оставить отзыв", "Весь центр", "Яндекс Карты, 2ГИС и другие площадки; только подлинные отзывы", "Менеджер проектов", { platform: "Яндекс Карты, 2ГИС", sentiment: "Профилактика и сбор", replyStatus: "В работе" }],
      ["r6", "Команда и найм", "Поиск преподавателя", "Китайский язык", "Вакансия, отбор, собеседование, адаптация", "Директор", { hrType: "Вакансия", shiftInfo: "Частичная занятость Вт/Чт/Сб" }],
      ["r7", "Регламенты и обучение", "Вводное обучение администратора", "Весь центр", "Регламент смены, стандарты общения, проверка знаний", "Менеджер проектов", { docType: "Регламент", docStatus: "Утверждён", version: "1.0" }],
      ["r8", "Финансовый план", "Бюджет кампании набора", "Самородки", "Согласовать лимит и фиксировать фактические расходы", "Менеджер проектов", { finType: "Переменный расход", periodType: "Сезон", requested: "30000", approved: "", commitment: "", expense: "", payment: "", paymentDate: day(10), ownerApproval: true }]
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
        source: "",
        meta: row[6] || {}
      });
    });

    var channels = defaultChannels();
    var openDayDate = day(5);
    var publications = [
      normalizePublication({
        id: "pub1",
        occasionId: "occ_open_day",
        occasion: "Приглашение на День открытых дверей центра «Глаголь»",
        channelId: "ch_vk",
        rubric: "Мероприятия и анонсы",
        title: "День открытых дверей: знакомство с педагогами и пробные уроки",
        directionIds: [],
        scope: "center",
        eventId: "r3",
        eventDate: openDayDate,
        smmRecordId: "r2",
        campaignId: "r1",
        date: day(3),
        start: day(3) + "T12:00:00+03:00",
        end: day(3) + "T12:30:00+03:00",
        text: "Приглашаем родителей и детей на День открытых дверей в «Глаголе»! Познакомитесь с педагогами, посмотрите классы и запишетесь на пробное занятие.",
        sourceInfo: "Программа мероприятия r3",
        authorId: "emp_dev",
        approverId: "emp_director",
        publisherId: "emp_admin",
        status: "На согласовании"
      }),
      normalizePublication({
        id: "pub2",
        occasionId: "occ_open_day",
        occasion: "Приглашение на День открытых дверей центра «Глаголь»",
        channelId: "ch_max",
        rubric: "Короткий анонс",
        title: "Напоминание: День открытых дверей в «Глаголе»",
        directionIds: [],
        scope: "center",
        eventId: "r3",
        eventDate: openDayDate,
        smmRecordId: "r2",
        campaignId: "r1",
        date: day(4),
        text: "Ждём вас на Дне открытых дверей «Глаголя». Подробности и запись у администратора.",
        sourceInfo: "Адаптация повода occ_open_day для MAX",
        authorId: "emp_dev",
        approverId: "emp_director",
        publisherId: "emp_admin",
        status: "Запланирована"
      }),
      normalizePublication({
        id: "pub3",
        occasionId: "occ_kostroma_kids",
        occasion: "Подборка бесплатных семейных событий Костромы на выходные",
        channelId: "ch_project",
        rubric: "Афиша города",
        title: "Куда сходить с ребёнком в Костроме в эти выходные",
        directionIds: [],
        scope: "center",
        date: day(2),
        text: "Редакционная подборка городских событий для семей Костромы (вымышленный демонстрационный черновик).",
        sourceInfo: "Редакционный план «Кострома детям»",
        authorId: "emp_dev",
        approverId: "emp_director",
        publisherId: "emp_dev",
        status: "В подготовке"
      })
    ];

    return {
      schemaVersion: 5,
      tasks: tasks,
      meetings: meetings,
      records: records,
      channels: channels,
      publications: publications,
      directionPassports: defaultPassports()
    };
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

  function channelById(data, id) {
    return (data.channels || []).find(function (ch) { return ch.id === id; }) || null;
  }

  function directionLabels(entity) {
    var ids = entity.directionIds || [];
    if (!ids.length) return [entity.scope === "custom" && entity.dir ? entity.dir : "Весь центр"];
    var names = ids.map(directionName);
    if (entity.scope === "center") names.push("Весь центр");
    return names;
  }

  function personKeys(entity, kind) {
    if (kind === "publication") {
      return [entity.authorId, entity.approverId, entity.publisherId].filter(Boolean);
    }
    return [entity.ownerId].concat(entity.participantIds || []).filter(Boolean);
  }

  function personKeysByRole(entity, kind, roleMode) {
    if (!roleMode || roleMode === "all") return personKeys(entity, kind);
    if (kind === "publication") {
      if (roleMode === "owner" || roleMode === "author") return [entity.authorId].filter(Boolean);
      if (roleMode === "approver") return [entity.approverId].filter(Boolean);
      if (roleMode === "publisher") return [entity.publisherId].filter(Boolean);
      if (roleMode === "participant") return [entity.approverId, entity.publisherId].filter(Boolean);
      return personKeys(entity, kind);
    }
    if (roleMode === "owner") return [entity.ownerId].filter(Boolean);
    if (roleMode === "participant") return (entity.participantIds || []).filter(Boolean);
    return personKeys(entity, kind);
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
    if (query) {
      var hay = [task.title, task.category, task.blocker, task.result].join(" ").toLowerCase();
      if (hay.indexOf(query) === -1) return false;
    }
    if (filters.direction === "center" && directionKeys(task).indexOf("center") === -1) return false;
    if (filters.direction && filters.direction !== "center" && (task.directionIds || []).indexOf(filters.direction) === -1) return false;
    if (filters.status && mapStatus(task.status) !== filters.status && task.status !== filters.status) return false;
    if (filters.employee && personKeys(task, "task").indexOf(filters.employee) === -1) return false;
    if (filters.priority === "high" && ["Высокий", "Критический"].indexOf(task.priority) === -1) return false;
    if (filters.priority && filters.priority !== "high" && task.priority !== filters.priority) return false;
    if (filters.late && !isOverdue(task, today)) return false;
    if (filters.open && isClosed(task.status)) return false;
    if (filters.due && task.date !== filters.due) return false;
    if (filters.from && task.date && task.date < filters.from) return false;
    if (filters.to && task.date && task.date > filters.to) return false;
    if (filters.blocker && !(task.blocker || task.blocked || task.risk)) return false;
    if (filters.owner && !(task.owner && !isClosed(task.status))) return false;
    if (filters.link && task.link !== filters.link && task.meetingId !== filters.link && task.publicationId !== filters.link) return false;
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

  function recordChanges(prev, patch, trackedFields) {
    var list = asArray(prev.history, []);
    var at = moscowStamp();
    trackedFields.forEach(function (entry) {
      var key = entry[0];
      var label = entry[1];
      var format = entry[2];
      var before = format ? format(prev[key]) : String(prev[key] || "");
      var after = format ? format(patch[key]) : String(patch[key] || "");
      if (before !== after) {
        list.unshift({ at: at, field: key, label: label, from: before || "—", to: after || "—" });
      }
    });
    return list;
  }

  function inPeriod(date, from, to) {
    if (!from && !to) return true;
    if (!date) return false;
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  }

  function computeHistory(data, from, to, empId, dirId) {
    var today = moscowToday();
    function matchEmp(entity, kind) {
      if (!empId) return true;
      return personKeys(entity, kind).indexOf(empId) !== -1;
    }
    function matchDir(entity) {
      if (!dirId) return true;
      if (dirId === "center") return directionKeys(entity).indexOf("center") !== -1;
      return (entity.directionIds || []).indexOf(dirId) !== -1;
    }
    var tasks = data.tasks.filter(function (task) {
      return inPeriod(task.date, from, to) && matchEmp(task, "task") && matchDir(task);
    });
    var done = tasks.filter(function (t) { return mapStatus(t.status) === "Выполнена"; });
    var overdue = tasks.filter(function (t) { return isOverdue(t, today); });
    var rescheduled = tasks.filter(function (t) {
      return (t.originalDate && t.date && t.originalDate !== t.date) ||
        (t.history || []).some(function (h) { return h.field === "date"; });
    });
    var rework = tasks.filter(function (t) {
      return mapStatus(t.status) === "Требует доработки" ||
        (t.history || []).some(function (h) { return h.field === "status" && h.to === "Требует доработки"; });
    });
    var blockers = tasks.filter(function (t) { return t.blocker || t.blocked || t.risk; });
    var results = tasks.filter(function (t) { return Boolean(t.result); });
    var meetings = data.meetings.filter(function (m) {
      return inPeriod(m.date, from, to) && matchEmp(m, "meeting") && matchDir(m);
    });
    var events = data.records.filter(function (r) {
      return r.category === "Мероприятия" && inPeriod(r.date, from, to) && matchEmp(r, "record") && matchDir(r);
    });
    return {
      tasks: tasks,
      done: done,
      overdue: overdue,
      rescheduled: rescheduled,
      rework: rework,
      blockers: blockers,
      results: results,
      meetings: meetings,
      events: events
    };
  }

  function parseMoney(value) {
    if (value == null || value === "") return null;
    var cleaned = String(value).replace(/\s+/g, "").replace(",", ".");
    var num = Number(cleaned);
    return isNaN(num) ? null : num;
  }

  /* Консолидация бюджетов всех разделов по ссылкам — без двойного учёта. */
  function consolidatedFinance(data) {
    var rows = [];
    var referencedIds = {};
    (data.records || []).forEach(function (rec) {
      if (rec.category === "Финансовый план") {
        var m = rec.meta || {};
        if (m.sourceRecordId) referencedIds[m.sourceRecordId] = true;
        rows.push({
          id: rec.id,
          sourceKind: "record",
          sourceId: rec.id,
          section: "Финансовый план",
          title: rec.title,
          directions: directionLabels(rec),
          date: m.paymentDate || rec.date,
          finType: m.finType || "Статья плана",
          periodType: m.periodType || "—",
          requested: parseMoney(m.requested),
          approved: parseMoney(m.approved),
          commitment: parseMoney(m.commitment),
          expense: parseMoney(m.expense),
          payment: parseMoney(m.payment),
          ownerApproval: Boolean(m.ownerApproval),
          status: rec.status,
          origin: "own"
        });
      }
    });
    (data.records || []).forEach(function (rec) {
      if (rec.category === "Финансовый план" || referencedIds[rec.id]) return;
      var m = rec.meta || {};
      var req = parseMoney(m.budgetPlanned);
      var app = parseMoney(m.budgetApproved);
      var fact = parseMoney(m.budgetFact);
      if (req !== null || app !== null || fact !== null) {
        rows.push({
          id: "ref_" + rec.id,
          sourceKind: "record",
          sourceId: rec.id,
          section: rec.category,
          title: rec.title,
          directions: directionLabels(rec),
          date: rec.date,
          finType: "Бюджет раздела (ссылка)",
          periodType: m.horizon || "—",
          requested: req,
          approved: app,
          commitment: null,
          expense: fact,
          payment: null,
          ownerApproval: false,
          status: rec.status,
          origin: "linked"
        });
      }
    });
    return rows;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  window.Planerka = window.Planerka || {};
  window.Planerka.model = {
    TZ: TZ,
    STATUSES: STATUSES,
    PUB_STATUSES: PUB_STATUSES,
    MEETING_STATUSES: MEETING_STATUSES,
    DIRECTIONS: DIRECTIONS,
    ROLES: ROLES,
    ROLE_EMP: ROLE_EMP,
    EMPLOYEES: EMPLOYEES,
    FUNCTIONS: FUNCTIONS,
    PAGES: PAGES,
    NAV_GROUPS: NAV_GROUPS,
    MODULES: MODULES,
    CATEGORIES: CATEGORIES,
    MEETING_TYPES: MEETING_TYPES,
    PRIORITIES: PRIORITIES,
    moscowToday: moscowToday,
    moscowStamp: moscowStamp,
    addDays: addDays,
    addMonths: addMonths,
    startOfWeek: startOfWeek,
    diffDays: diffDays,
    mapStatus: mapStatus,
    isClosed: isClosed,
    isOverdue: isOverdue,
    normalizeTask: normalizeTask,
    normalizeMeeting: normalizeMeeting,
    normalizeRecord: normalizeRecord,
    normalizeChannel: normalizeChannel,
    normalizePublication: normalizePublication,
    defaultPassports: defaultPassports,
    defaultChannels: defaultChannels,
    createSeed: createSeed,
    directionName: directionName,
    employeeName: employeeName,
    functionName: functionName,
    channelById: channelById,
    directionLabels: directionLabels,
    personKeys: personKeys,
    personKeysByRole: personKeysByRole,
    directionKeys: directionKeys,
    overlaps: overlaps,
    matchesTaskFilters: matchesTaskFilters,
    intervalOn: intervalOn,
    buckets: buckets,
    recordChanges: recordChanges,
    inPeriod: inPeriod,
    computeHistory: computeHistory,
    consolidatedFinance: consolidatedFinance,
    parseMoney: parseMoney,
    uid: uid
  };
})();
