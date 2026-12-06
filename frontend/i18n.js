'use strict';

const english = {
  "Выберите материал":"Choose a material",
  "Ввести код вручную":"Enter a code manually",
  "Нельзя менять единицу существующего материала при поступлении.": "Receiving stock cannot change an existing material’s unit.",
  "Списать материалы":"Withdraw materials",
  "Удалить заявку":"Delete request",
  "Удалить заявку без возможности возврата?":"Permanently delete this request?",
  "Заявка удалена.":"Request deleted.",
  "Материалы списаны.":"Stock withdrawn.",
  "На выбранном складе недостаточно свободного остатка.":"Insufficient available stock at this warehouse.",
  "Добавьте материалы одной поставки. Прогноз учитывает их вместе и распределяет полные комплекты по очереди.": "Add materials from one delivery. The forecast combines them and allocates full kits in queue order.",
  "В поле units укажите код материала и единицу m или pcs.": "In units, map each material code to m or pcs.",
  "Видов материалов": "Distinct materials",
  "Маршруты по числу заявок, для которых нужно привезти материалы.": "Routes ranked by the number of requests that need a delivery.",
  "Межскладские маршруты": "Warehouse transfer routes",
  "Ожидающих заявок нет.": "No requests are waiting.",
  "Откройте заявку, чтобы проверить состав и доступные действия.": "Open a request to review its materials and actions.",
  "Очередь с дефицитом": "Waiting queue",
  "Обеспеченность": "Coverage",
  "Доля полного резерва рассчитана среди активных заявок каждого приоритета.": "Coverage is the percentage of active requests with a full reservation at each priority.",
  "Обеспеченность по приоритету": "Coverage by priority",
  "Нагрузка складов": "Warehouse workload",
  "Для полного комплекта нужны дополнительные материалы или большее количество.": "A full reservation requires other materials or a larger quantity.",
  "Введите целое положительное количество.": "Enter a positive whole number.",
  "Выберите материал и количество. Расчёт показывает, какие комплекты соберутся с учётом очереди и текущих остатков.": "Choose a material and quantity to see which requests could be fully reserved with current stock and queue order.",
  "Прогноз поступления": "Simulate a receipt",
  "Очередь полностью обеспечена.": "No additional stock is needed for the queue.",
  "Заявок с дефицитом": "Requests short of this item",
  "Пополнить": "To receive",
  "Нужно очереди": "Queue demand",
  "Потребность всех ожидающих заявок минус свободный запас. Каждый остаток учитывается один раз.": "Total demand from waiting requests minus available stock. Each available unit is counted once.",
  "План пополнения": "Replenishment plan",
  "Резервы с перевозкой": "Reservations requiring transfers",
  "Ожидают с приоритетом 1": "Priority 1 requests waiting",
  "Ожидают материалы": "Awaiting materials",
  "Обеспечено активных заявок": "Active requests fully reserved",
  "Отпустите JSON-файл для загрузки смены": "Drop the JSON file to load the shift",
  "или перетащите JSON в окно": "or drop JSON anywhere in the window",
  "У материала нет единицы. В заявке выберите «Без единицы».": "This material has no unit. Select “No unit” for this request.",
  "Единица указана для неизвестного материала.": "A unit refers to an unknown material.",
  "Без единицы": "No unit",
  "Пополнить общий запас": "Receive into shared stock",
  "Общий запас": "Shared stock",
  "Аналитика": "Analytics",
  "Аналитика смены": "Shift analytics",
  "Пока нет заявок для анализа.": "No requests to analyse yet.",
  "Заявки по складу назначения, от большего числа заявок к меньшему.": "Requests by destination warehouse, highest volume first.",
  "Итого": "Total",
  "Общий склад": "Shared stock",
  "Создать заявку": "Create request",
  "Добавить материалы": "Receive materials",
  "Единица": "Unit",
  "шт.": "pcs",
  "м": "m",
  "Удалить позицию": "Remove item",
  "Добавить позицию": "Add item",
  "Закрыть": "Close",
  "Зачислить на склад": "Receive stock",
  "Проверьте код, количество и повторы материалов.": "Check material codes, whole quantities and duplicate items.",
  "Заявка создана.": "Request created.",
  "Материалы зачислены.": "Stock received.",
  "или перетащите JSON сюда": "or drop a JSON file here",
  "Сбросить сортировку": "Reset sorting",
  "Выберите один JSON-файл.": "Choose one JSON file.",
  "Укажите уникальный номер заявки.": "Enter a unique request ID.",
  "Достигнут предел в 500 заявок.": "The limit of 500 requests has been reached.",
  "Материал уже имеет другую единицу измерения.": "This material already uses another unit.",
  "Выберите склад.": "Select a warehouse.",
  "Проверьте единицы измерения.": "Check the units.",

  "Вернуть заявку в работу?": "Reopen this request?",
  "Подтвердить возврат": "Confirm reopening",
  "Заявка получит полный резерв.": "This request will receive a full reservation.",
  "Заявка вернётся в очередь ожидания.": "This request will return to the waiting queue.",
  "Перейдут в ожидание: ": "Requests that will return to the queue: ",
  "Перейдут в ожидание": "Requests returning to the queue",
  "Статусы остальных заявок сохранятся.": "All other requests will keep their status.",
  "Заявки, получающие резерв": "Requests receiving a reservation",
  "Затронутые материалы": "Affected materials",
  "Из резерва": "Released",
  "Свободно до": "Available before",
  "Свободно после": "Available after",
  "Заявка выйдет из очереди. Резервы и остатки сохранятся.": "This request will leave the queue. Reservations and stock levels will stay the same.",
  "Получат полный резерв: ": "Requests that will receive a full reservation: ",
  "Материалы вернутся в свободный остаток. Другие заявки пока не получат полный комплект.": "The materials will become available again. No other request can be fully reserved yet.",
  "Новых полных резервов: ": "New full reservations: ",
  "Склад заявки": "Request warehouse",
  "Например, Центр": "e.g. Центр",
  "Склад или код материала": "Warehouse or material code",
  "В файле не указаны склады.": "This file does not specify any warehouses.",
  "Загрузите файл, чтобы увидеть склады и перемещения.": "Upload a file to see warehouses and transfers.",
  "Позиций": "Line items",
  "Заявки": "Requests",
  "Код материала": "Material code",
  "Например, ONT": "e.g. ONT",
  "Все склады": "All warehouses",
  "Материал или номер заявки": "Material or request ID",
  "Материалы не найдены": "No matching materials",
  "Маршруты не найдены": "No matching routes",

  "Что перевезти до выезда": "Transfers before dispatch",
  "Материалы уже в резерве. На каждом маршруте указано, что забрать и для какой заявки.": "These materials are reserved. Each route lists what to collect and which request it belongs to.",
  "Что осталось на складах": "Stock left at each warehouse",
  "Свободные остатки после всех резервов. Эти материалы доступны для новых заявок.": "These quantities are available for new requests after all reservations.",
  "Забрать со склада": "Collect from",
  "Доставить на склад": "Deliver to",
  "К перевозке": "To transfer",
  "На складе нет материалов": "No materials at this warehouse",
  "Цветовая палитра": "Colour palette",
  "Фиолетовый": "Violet",
  "Океан": "Ocean",
  "Чёрно-оранжевый": "Black and orange",
  "Резерв материалов": "Material reservations",
  "Диспетчер монтажных работ": "Installation dispatch",
  "Светлая тема": "Light theme",
  "Тёмная тема": "Dark theme",
  "Сохранить смену ↓": "Save shift ↓",
  "Скачать отчёт ↓": "Download report ↓",
  "Загрузить данные смены": "Load shift data",
  "Загрузите исходный JSON или сохранённую смену (shift.json). Система распределит материалы по приоритету, начиная с 1. Новый файл заменит текущий набор.": "Upload a source JSON file or a saved shift (shift.json). Requests are processed in priority order, starting with 1. A new file replaces the current dataset.",
  "Выберите JSON-файл": "Choose a JSON file",
  "Выбрать файл": "Choose file",
  "Файл не выбран": "No file selected",
  "Загрузить": "Upload",
  "Быстрый выбор заявок": "Filter requests by status",
  "Всего заявок": "All requests",
  "С резервом": "Reserved",
  "Ждут материалов": "Awaiting materials",
  "Заявка отменена": "Cancelled",
  "Монтажные заявки": "Installation requests",
  "Номер заявки": "Request ID",
  "Например, R102": "e.g. R102",
  "Статус": "Status",
  "Все статусы": "All statuses",
  "Зарезервировано": "Reserved",
  "Ожидает": "Waiting",
  "Материал": "Material",
  "Все материалы": "All materials",
  "Сбросить фильтры": "Clear filters",
  "Заявка": "Request",
  "Приоритет": "Priority",
  "Действие": "Actions",
  "Свободные остатки": "Available stock",
  "Доступно для новых резервов по всем складам.": "Available for new reservations across all warehouses.",
  "Количество": "Quantity",
  "Склады и перемещения": "Warehouses and transfers",
  "Склад": "Warehouse",
  "Свободно": "Available",
  "Получат полный резерв": "Requests that will receive a full reservation",
  "Оставить как есть": "Keep request",
  "Подтвердить отмену": "Confirm cancellation",
  "Текущий файл — ": "Current file — ",
  "Выберите JSON-файл с заявками и остатками.": "Choose a JSON file with requests and opening stock.",
  "Загружаем…": "Uploading…",
  "Здесь появятся заявки из загруженного файла": "Requests from the uploaded file will appear here",
  "Ожидаем данные склада": "Waiting for stock data",
  "По вашим условиям заявок нет": "No requests match these filters",
  "В этом файле нет заявок": "This file contains no requests",
  "Показано ": "Showing ",
  " из ": " of ",
  "Перемещения не требуются": "No transfers required",
  "Вернуть в работу": "Reopen request",
  "Заявка ": "Request ",
  " снова в работе. ": " has been reopened. ",
  "Полный комплект зарезервирован.": "All requested materials are reserved.",
  "Ожидает свободных материалов.": "Waiting for materials to become available.",
  "Скрыть дефицит": "Hide shortage",
  "Показать дефицит": "Show shortage",
  "Скрыть состав": "Hide items",
  "Состав резерва": "Reserved items",
  "Состав заявки": "Requested items",
  "Отменить заявку": "Cancel request",
  "Отменить резерв": "Cancel reservation",
  "Открываем прогноз…": "Loading preview…",
  "Отменить ожидающую заявку ": "Cancel waiting request ",
  "Отменить резерв ": "Cancel reservation for ",
  " отменена.": " was cancelled.",
  "Материалы заявки ": "Materials for request ",
  "Нужно": "Required",
  "Не хватает": "Shortage",
  "В резерве": "Reserved",
  "Нужно по заявке": "Requested quantity",
  "Нет связи с приложением. Проверьте, запущен ли сервер, и обновите страницу.": "Cannot reach the application. Check that the server is running and refresh the page.",
  "Сервер не смог выполнить действие. Обновите страницу, проверьте состояние заявок и попробуйте снова.": "The server could not complete the action. Refresh the page, check the requests and try again.",
  "Не удалось прочитать ответ сервера. Обновите страницу, чтобы получить текущие данные.": "Could not read the server response. Refresh the page to get the current data.",
  "Не удалось завершить действие. Обновите страницу и попробуйте снова.": "Could not complete the action. Refresh the page and try again.",
  "Повторяется номер заявки": "Each request must have a unique ID.",
  "Укажите stock для одного склада или warehouses для нескольких": "Use stock for one warehouse or warehouses for multiple warehouses.",
  "Для назначения склада используйте warehouses": "Use warehouses to assign requests to a warehouse.",
  "В наборе больше 100 материалов": "The dataset contains more than 100 materials.",
  "Заявка уже отменена.": "This request has already been cancelled.",
  "Вернуть в работу можно только отменённую заявку.": "Only a cancelled request can be reopened.",
  "Входной файл": "Input file",
  "Укажите непустой текстовый номер в поле id.": "Enter a nonempty text identifier in the id field.",
  "Укажите приоритет целым числом от 1 до 3 в поле priority.": "Enter an integer from 1 to 3 in the priority field.",
  "Укажите название склада текстом в поле warehouse.": "Enter the warehouse name as text in the warehouse field.",
  "В поле requests нужен список до 500 заявок в квадратных скобках.": "Use a list of up to 500 requests in square brackets in the requests field.",
  "В поле items укажите от 1 до 20 материалов и количество каждого.": "Specify 1 to 20 materials and their quantities in the items field.",
  "В поле stock укажите остатки по кодам материалов (до 100 кодов).": "In stock, specify available quantities by material code (up to 100 codes).",
  "В поле warehouses укажите хотя бы один склад и его остатки.": "In warehouses, specify at least one warehouse and its stock.",
  "Укажите данные в виде JSON-объекта в фигурных скобках.": "Enter a JSON object in curly braces.",
  "Введите непустое название склада или код материала.": "Enter a nonempty warehouse name or material code.",
  "Укажите остатки в виде пар «код материала — количество».": "Specify stock as material codes paired with quantities.",
  "Данные смены изменились. Обновите страницу и повторите действие.": "The shift has changed. Refresh the page and try again.",
  "Сначала выберите JSON-файл с исходными заявками и остатками.": "Choose a JSON file with the requests and opening stock first.",
  "Файл пуст. Выберите файл с заявками и остатками.": "The file is empty. Choose a file containing requests and opening stock.",
  "Неизвестная версия сохранённой смены.": "Unrecognized saved shift version.",
  "Повреждён список отмен.": "The cancellation list is damaged.",
  "Повреждена история действий смены.": "The shift history is damaged.",
  "Вы выбрали отчёт о распределении. Для новой смены загрузите исходный файл с заявками и начальными остатками, например demo.json.": "This is an allocation report. To start a shift, upload the original requests and opening stock, for example demo.json.",
  "Повреждена запись истории смены.": "A shift history entry is damaged.",
  "Неверная последовательность действий в сохранённой смене.": "The saved shift contains an invalid sequence of actions.",
  "Результат в файле расходится с расчётом. Выберите исходную копию сохранённой смены.": "The saved result does not match the allocation. Choose the original saved shift file.",
  "Сохраните исходный JSON-файл в кодировке UTF-8 и загрузите снова.": "Save the source JSON file using UTF-8 encoding and upload it again.",
  "Слишком много вложенных объектов. Проверьте структуру файла по примеру demo.json.": "The file contains too many nested objects. Check its structure against demo.json.",
  "Проверьте длину чисел в файле и загрузите его снова.": "Check the length of the numbers in the file and upload it again.",
  "Заявка не найдена. Обновите страницу.": "Request not found. Refresh the page.",
  "Заявка не найдена": "Request not found",
  "Сначала загрузите набор": "Upload a dataset first."
};
let language = 'ru';
try { if (localStorage.getItem('dispatcher-language') === 'en') language = 'en'; } catch {}
function t(text) {
  return language === 'en' && Object.hasOwn(english, text) ? english[text] : text;
}

// Bind only the original interface copy. Uploaded identifiers and filenames are user data.
const localizedNodes = [];
const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
while (walker.nextNode()) {
  const node = walker.currentNode;
  const source = node.textContent.trim();
  if (Object.hasOwn(english, source)) {
    const original = node.textContent;
    localizedNodes.push(() => { node.textContent = original.replace(source, t(source)); });
  }
}
for (const node of document.querySelectorAll('[aria-label], [placeholder]')) {
  for (const attr of ['aria-label', 'placeholder']) {
    const source = node.getAttribute(attr);
    if (Object.hasOwn(english, source)) localizedNodes.push(() => node.setAttribute(attr, t(source)));
  }
}

function applyLanguage() {
  document.documentElement.lang = language;
  for (const update of localizedNodes) update();
  const button = document.getElementById('language-toggle');
  document.getElementById('language-flag').src = language === 'ru' ? './flag-ru.svg' : './flag-us.svg';
  document.getElementById('palette').title = t('Цветовая палитра');
  button.title = language === 'ru' ? 'Переключить на английский' : 'Switch to Russian';
  button.setAttribute('aria-label', button.title);
  button.lang = language;
}

function errorText(message) {
  if (language === 'ru' || Object.hasOwn(english, message)) return t(message);
  const rules = [
    [/^Недостаточно материала «(.*)»: доступно (\d+), указано (\d+)\.$/su, 'Insufficient stock of “$1”: $2 available, $3 requested.'],
    [/^Материала «(.*)» на выбранном складе нет\.$/su, 'Material “$1” is not in this warehouse.'],
    [/^Материала «(.*)» в общем запасе нет\.$/su, 'Material “$1” is not in shared stock.'],
    [/^Поле «(.*)» указано дважды\. Оставьте одно значение\.$/su, 'Field “$1” appears twice. Keep one value.'],
    [/^Недопустимое значение (.*)$/su, 'Invalid value: $1'],
    [/^(.*): укажите существующий склад назначения$/su, '$1: choose an existing destination warehouse.'],
    [/^Ошибка в записи JSON \(строка (\d+), столбец (\d+)\).*$/u, 'Invalid JSON at line $1, column $2. Check the quotes, commas and brackets there.'],
  ];
  for (const [pattern, replacement] of rules) if (pattern.test(message)) return message.replace(pattern, replacement);
  const issue = /^(Входной файл|Заявка №(\d+) в списке(?: \(«(.*)»\))?|Склад «(.*)»)\. (.*)$/su.exec(message);
  if (issue) {
    const [, location, index, id, warehouse, hint] = issue;
    const where = index ? 'Request #' + index + (id ? ' (“' + id + '”)' : '')
      : warehouse !== undefined ? 'Warehouse “' + warehouse + '”' : t(location);
    const quantity = /^Для материала «(.*)» укажите целое число от (\d+) без кавычек\.$/su.exec(hint);
    return where + '. ' + (quantity ? 'For material “' + quantity[1] + '”, enter an integer of at least ' + quantity[2] + ' without quotes.' : t(hint));
  }
  return 'Could not complete the action. Check the data and try again.';
}
