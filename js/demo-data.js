/* Изолированный демо-набор М3 У2.
   Не схема JSON этапа B и не рабочий контур центра.
   Идентификаторы стабильные. Даты считаются от сегодняшнего дня в Europe/Moscow. */
(function () {
  var TZ = "Europe/Moscow";

  function moscowToday() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  }

  function addDays(iso, days) {
    var parts = iso.split("-").map(Number);
    var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    date.setUTCDate(date.getUTCDate() + days);
    var month = String(date.getUTCMonth() + 1).padStart(2, "0");
    var day = String(date.getUTCDate()).padStart(2, "0");
    return date.getUTCFullYear() + "-" + month + "-" + day;
  }

  function at(iso, time) {
    return iso + "T" + time + ":00+03:00";
  }

  var today = moscowToday();

  window.GLAGOL_DEMO = {
    label: "Демонстрационные данные. Это не рабочий контур: один браузер, вымышленные сотрудники, без синхронизации и без реальных персональных сведений.",
    fontNote: "Целевой шрифт — Manrope. Локального файла в проекте нет, поэтому интерфейс использует системный резервный шрифт.",
    directions: [
      { id: "direction_family", name: "Семейные классы" },
      { id: "direction_english", name: "Английский язык" },
      { id: "direction_chinese", name: "Китайский язык" },
      { id: "direction_school", name: "Подготовка к школе" },
      { id: "direction_samorodki", name: "Самородки" }
    ],
    functions: [
      { id: "fn_ops", name: "Операционное управление" },
      { id: "fn_shift", name: "Смена администратора" },
      { id: "fn_teach", name: "Педагогический процесс" },
      { id: "fn_marketing", name: "Маркетинг и набор" },
      { id: "fn_lead", name: "Ведение направления" }
    ],
    employees: [
      { id: "emp_director", name: "Марина Соколова", position: "Директор" },
      { id: "emp_admin", name: "Олег Никитин", position: "Администратор" },
      { id: "emp_teacher", name: "Елена Круглова", position: "Педагог" },
      { id: "emp_dev", name: "Павел Орлов", position: "Менеджер по проектам и развитию" }
    ],
    records: [
      {
        id: "task_shared",
        kind: "task",
        title: "Согласовать расписание пробных",
        ownerId: "emp_admin",
        participantIds: ["emp_teacher"],
        directionIds: ["direction_english", "direction_school"],
        functionIds: ["fn_shift"],
        status: "запланирована",
        dueDate: addDays(today, 2),
        start: null,
        end: null,
        blocker: "",
        nextAction: "Сверить кабинеты с педагогом"
      },
      {
        id: "task_admin_zh",
        kind: "task",
        title: "Подготовить списки группы",
        ownerId: "emp_admin",
        participantIds: ["emp_teacher"],
        directionIds: ["direction_chinese"],
        functionIds: ["fn_shift"],
        status: "в работе",
        dueDate: today,
        start: null,
        end: null,
        blocker: "",
        nextAction: "Передать список педагогу"
      },
      {
        id: "task_overdue",
        kind: "task",
        title: "Разобрать зависшие заявки направления",
        ownerId: "emp_dev",
        participantIds: [],
        directionIds: ["direction_samorodki"],
        functionIds: ["fn_marketing", "fn_lead"],
        status: "в работе",
        dueDate: addDays(today, -1),
        start: null,
        end: null,
        blocker: "Площадка не подтвердила места",
        nextAction: "Повторить запрос площадке"
      },
      {
        id: "task_approval",
        kind: "task",
        title: "Утвердить тему семейной встречи",
        ownerId: "emp_director",
        participantIds: ["emp_dev"],
        directionIds: ["direction_family"],
        functionIds: ["fn_ops"],
        status: "на согласовании",
        dueDate: addDays(today, 1),
        start: null,
        end: null,
        blocker: "",
        nextAction: "Решение руководителя"
      },
      {
        id: "task_interval",
        kind: "task",
        title: "Занятие: вводная группа",
        ownerId: "emp_teacher",
        participantIds: ["emp_admin"],
        directionIds: ["direction_chinese"],
        functionIds: ["fn_teach"],
        status: "в работе",
        dueDate: addDays(today, 4),
        start: at(today, "14:00"),
        end: at(today, "15:30"),
        blocker: "",
        nextAction: "Отметить явку после занятия"
      },
      {
        id: "task_due_split",
        kind: "task",
        title: "Сдать черновик объявления",
        ownerId: "emp_dev",
        participantIds: ["emp_admin"],
        directionIds: ["direction_english"],
        functionIds: ["fn_marketing"],
        status: "ожидает информации",
        dueDate: today,
        start: at(addDays(today, 1), "11:00"),
        end: at(addDays(today, 1), "12:00"),
        blocker: "",
        nextAction: "Дождаться факта от администратора"
      },
      {
        id: "task_questions",
        kind: "task",
        title: "Собрать вопросы к планёрке",
        ownerId: "emp_director",
        participantIds: ["emp_admin"],
        directionIds: [],
        functionIds: ["fn_ops"],
        status: "новая",
        dueDate: today,
        start: null,
        end: null,
        blocker: "",
        nextAction: "Внести вопросы в повестку"
      },
      {
        id: "meet_weekly",
        kind: "meeting",
        title: "Общая планёрка",
        meetingType: "общая планёрка",
        ownerId: "emp_director",
        participantIds: ["emp_admin", "emp_teacher", "emp_dev"],
        directionIds: [],
        functionIds: ["fn_ops"],
        status: "запланирована",
        dueDate: null,
        start: at(today, "10:00"),
        end: at(today, "11:00"),
        blocker: "",
        nextAction: "Провести планёрку по повестке"
      },
      {
        id: "meet_direction",
        kind: "meeting",
        title: "Встреча по направлению «Самородки»",
        meetingType: "встреча по направлению",
        ownerId: "emp_dev",
        participantIds: ["emp_director"],
        directionIds: ["direction_samorodki"],
        functionIds: ["fn_lead"],
        status: "запланирована",
        dueDate: null,
        start: at(addDays(today, 3), "16:00"),
        end: at(addDays(today, 3), "16:45"),
        blocker: "",
        nextAction: "Подготовить короткий статус направления"
      }
    ]
  };
})();
