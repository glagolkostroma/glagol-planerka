/* Контурные значки одного набора. Внешняя библиотека не подключается. */
(function () {
  var PATHS = {
    overview: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z",
    directions: "M4 7h7v5H4zM13 7h7v5h-7zM4 14h7v5H4zM13 14h7v5h-7z",
    tasks: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
    calendar: "M7 3v3M17 3v3M4 8h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
    meetings: "M7 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 19c.4-2.4 2.2-4 4.5-4s4.1 1.6 4.5 4M13 15.2c1.2-.4 2.5-.2 3.5.8 1 .9 1.6 2.1 1.8 3",
    goals: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
    marketing: "M4 10v4l9 4V6zM13 8.5c1.5.8 2.5 2 2.5 3.5S14.5 15 13 15.5M16.5 6.5a7 7 0 0 1 0 11",
    smm: "M5 6h14v10H8l-3 3z",
    events: "M12 3l2.2 4.6L19 8.2l-3.5 3.4.8 4.9L12 14.8 7.7 16.5l.8-4.9L5 8.2l4.8-.6z",
    resources: "M4 6h16v12H4zM4 10h16M8 6v12",
    reviews: "M7 8h10M7 12h7M6 4h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-3 3v-3H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
    team: "M8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3.5 19c.5-2.5 2.4-4 4.5-4s4 1.5 4.5 4M14 15c1.4 0 2.8.7 3.5 2.2",
    knowledge: "M6 4h9a3 3 0 0 1 3 3v13H8a2 2 0 0 0-2 2V4zM6 18h12",
    finance: "M5 19V5M5 19h14M8 15l3-3 2 2 4-5",
    owners: "M12 3l7 3v6c0 4.2-2.8 7.2-7 9-4.2-1.8-7-4.8-7-9V6z",
    plus: "M12 5v14M5 12h14",
    alert: "M12 9v4M12 17h.01M10.3 4.8 2.8 18a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.8a2 2 0 0 0-3.4 0z"
  };

  function icon(name) {
    var path = PATHS[name] || PATHS.tasks;
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + path + '"></path></svg>';
  }

  window.Planerka.icons = { icon: icon };
})();
