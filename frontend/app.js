'use strict';
const byId = id => document.getElementById(id);
const labels = {reserved:'Зарезервировано', waiting:'Ожидает', cancelled:'Заявка отменена'};

const themeToggle = document.getElementById('theme-toggle');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.textContent = dark ? '☀️' : '🌙';
  themeToggle.title = dark ? t('Светлая тема') : t('Тёмная тема');
  themeToggle.setAttribute('aria-label', themeToggle.title);
}
let darkTheme = false;
try { darkTheme = localStorage.getItem('dispatcher-theme') === 'dark'; } catch {}
setTheme(darkTheme);
themeToggle.onclick = () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  setTheme(dark);
  try { localStorage.setItem('dispatcher-theme', dark ? 'dark' : 'light'); } catch {}
};

const palette = byId('palette');
try {
  const saved = localStorage.getItem('dispatcher-palette');
  if (Array.from(palette.options).some(option => option.value === saved)) palette.value = saved;
} catch {}
document.documentElement.dataset.palette = palette.value;
palette.onchange = () => {
  document.documentElement.dataset.palette = palette.value;
  try { localStorage.setItem('dispatcher-palette', palette.value); } catch {}
};

let lastRenderedState = null;
let state = null;
let revision = null;
let busy = false;
let pendingAction = '';
function progressButton(button, pending, normal, progress) {
  button.textContent = pending ? progress : normal;
  button.classList.toggle('pending', pending);
}
const expanded = new Set();

function cell(row, value) {
  const td = row.insertCell();
  td.textContent = value;
  return td;
}
function actionUrl(action, id, version = revision) {
  const params = new URLSearchParams({key: id, revision: version});
  return '/api/' + action + '?' + params;
}

function resetFilters() {
  for (const id of ['statusFilter', 'materialFilter', 'requestSearch', 'requestWarehouse']) byId(id).value = '';
}

let notice = () => '';
let activeError = null;
function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function stockTable(headers, rows) {
  const table = element('table');
  const head = table.createTHead().insertRow();
  for (const label of headers) {
    const th = element('th', t(label));
    th.scope = 'col';
    head.append(th);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) cell(row, value);
  }
  return table;
}

function showChangePreview(request, forecast, action) {
  const reopening = action === 'reopen';
  const waiting = request.status === 'waiting';
  const dialog = byId('preview');
  const confirm = byId('confirmCancel');
  const details = byId('previewDetails');
  details.replaceChildren();
  function addTable(label, headers, rows) {
    if (!rows.length) return;
    const group = element('details');
    group.open = rows.length <= 5;
    group.append(element('summary', t(label) + ' · ' + rows.length), stockTable(headers, rows));
    details.append(group);
  }
  function addRequests(label, ids) {
    const affected = new Set(ids);
    const headers = ['Заявка', 'Приоритет'];
    if (state.warehouses) headers.push('Склад заявки');
    addTable(label, headers, state.requests
      .filter(row => affected.has(row.id)).map(row => state.warehouses ? [row.id, row.priority, row.warehouse] : [row.id, row.priority]));
  }
  const count = forecast.allocated.length;
  const before = state.free_stock;
  const stockRows = Object.entries(forecast.free_stock);
  const title = byId('previewTitle');
  const summary = byId('previewSummary');
  if (reopening) {
    title.textContent = t('Вернуть заявку в работу?') + ' ' + request.id;
    summary.textContent = (forecast.status === 'reserved' ? t('Заявка получит полный резерв.') : t('Заявка вернётся в очередь ожидания.')) +
      (forecast.displaced.length ? ' ' + t('Перейдут в ожидание: ') + forecast.displaced.length + '.' : '') +
      (count ? ' ' + t('Получат полный резерв: ') + count + '.' : '') +
      (!count && !forecast.displaced.length ? ' ' + t('Статусы остальных заявок сохранятся.') : '');
    addRequests('Перейдут в ожидание', forecast.displaced);
  } else {
    title.textContent = (waiting ? t('Отменить ожидающую заявку ') : t('Отменить резерв ')) + request.id + '?';
    summary.textContent = waiting ? t('Заявка выйдет из очереди. Резервы и остатки сохранятся.')
      : count ? t('Получат полный резерв: ') + count + '.' : t('Материалы вернутся в свободный остаток. Другие заявки пока не получат полный комплект.');
  }
  addRequests('Заявки, получающие резерв', forecast.allocated);
  if (reopening) {
    addTable('Затронутые материалы', ['Материал', 'Свободно до', 'Свободно после'],
      stockRows.filter(([code, after]) => before[code] !== after).map(([code, after]) => [code, before[code] ?? 0, after]));
  } else {
    addTable('Затронутые материалы', ['Материал', 'Из резерва', 'Свободно до', 'Свободно после'],
      stockRows.filter(([code, after]) => before[code] !== after || Object.hasOwn(forecast.released, code))
        .map(([code, after]) => [code, Object.hasOwn(forecast.released,code) ? forecast.released[code] : 0, before[code] ?? 0, after]));
  }
  byId('dismissPreview').textContent = t('Оставить как есть');
  confirm.textContent = t(reopening ? 'Подтвердить возврат' : 'Подтвердить отмену');
  dialog.onclose = () => {
    const trigger = byId('action-' + request.id);
    (trigger && !trigger.disabled ? trigger : byId('requestsTitle')).focus({preventScroll:true});
  };
  dialog.showModal();
  dialog.querySelector('.preview-body').scrollTop = 0;
  confirm.onclick = () => {
    dialog.close();
    run('cancelError', async () => {
      state = await json(actionUrl(action, request.id, forecast.revision), {method:'POST'});
      notice = reopening
        ? () => t('Заявка ') + request.id + t(' снова в работе. ') +
          t(forecast.status === 'reserved' ? 'Полный комплект зарезервирован.' : 'Ожидает свободных материалов.')
        : () => t('Заявка ') + request.id + t(' отменена.') +
          (count ? ' ' + t('Новых полных резервов: ') + count + '.' : '');
    });
  };
}

function renderLogistics() {
  byId('logistics').hidden = !state?.warehouses;
  const message = byId('warehouseMessage');
  message.hidden = Boolean(state?.warehouses);
  message.textContent = state?.warehouses ? '' : t(state ? 'В файле не указаны склады.' : 'Загрузите файл, чтобы увидеть склады и перемещения.');
  const shared = byId('sharedInventory');
  shared.hidden = !state || Boolean(state.warehouses);
  byId('receiveStock').textContent = t(state?.warehouses ? 'Добавить материалы' : 'Пополнить общий запас');
  if (!shared.hidden) {
    shared.append(byId('stockPanel'));
    renderStock();
  }
  if (!state?.warehouses) return;
  const transfers = byId('transfers');
  transfers.replaceChildren();

  const names = Object.keys(state.warehouses);
  for (const id of ['sourceFilter', 'destinationFilter']) {
    const picker = byId(id);
    const previous = picker.value;
    picker.replaceChildren(new Option(t('Все склады'), ''), ...names.map(name => new Option(name, name)));
    picker.value = names.includes(previous) ? previous : '';
  }
  const source = byId('sourceFilter').value;
  const destination = byId('destinationFilter').value;
  const query = byId('routeSearch').value.trim().toLowerCase();
  const routes = new Map();
  for (const transfer of state.transfers) {
    if (source && transfer.source !== source) continue;
    if (destination && transfer.destination !== destination) continue;
    if (![transfer.request, transfer.material].some(value => value.toLowerCase().includes(query))) continue;
    const key = JSON.stringify([transfer.source, transfer.destination]);
    if (!routes.has(key)) routes.set(key, []);
    routes.get(key).push(transfer);
  }
  for (const lines of routes.values()) {
    const {source, destination} = lines[0];
    const card = element('article');
    const heading = element('h4');
    heading.className = 'dispatch-route';
    for (const [label, name] of [['Забрать со склада', source], ['Доставить на склад', destination]]) {
      const stop = element('span');
      stop.append(element('small', t(label)), element('strong', name));
      heading.append(stop);
    }
    const arrow = element('span', '→');
    arrow.setAttribute('aria-hidden', 'true');
    heading.firstChild.after(arrow);
    const details = element('details');
    const summary = element('summary');
    summary.append(heading, element('small', t('Позиций') + ': ' + lines.length));
    details.append(summary);
    details.open = routes.size === 1;
    const populate = () => {
      if (details.open && !details.querySelector('table')) details.append(stockTable(
        ['Заявка', 'Материал', 'К перевозке'], lines.map(line => [line.request, materialName(line.material), line.quantity])));
    };
    details.ontoggle = populate;
    populate();
    card.append(details);
    transfers.append(card);
  }
  if (!routes.size) transfers.append(element('p', t(state.transfers.length ? 'Маршруты не найдены' : 'Перемещения не требуются')));
  renderInventory();
}

function renderInventory() {
  const stock = byId('localStock');
  stock.replaceChildren();
  const search = byId('inventorySearch').value.trim().toLowerCase();
  for (const [name, inventory] of Object.entries(state.warehouses)) {
    const card = element('article');
    const nameMatches = name.toLowerCase().includes(search);
    const rows = Object.entries(inventory).filter(([code]) => nameMatches || code.toLowerCase().includes(search));
    if (!nameMatches && !rows.length) continue;
    card.append(element('h4', name), rows.length
      ? stockTable(['Материал', 'Свободно'], rows.map(([code, qty]) => [materialName(code), qty]))
      : element('p', t('На складе нет материалов')));
    stock.append(card);
  }
  if (!stock.childElementCount) stock.append(element('p', t('Материалы не найдены')));
}

function renderStock(previousStock = null) {
  const stock = byId('stock');
  stock.replaceChildren();
  const query = byId('stockSearch').value.trim().toLowerCase();
  for (const [code, count] of Object.entries(state?.free_stock ?? {})) {
    if (!code.toLowerCase().includes(query)) continue;
    const row = stock.insertRow();
    cell(row, materialName(code));
    const quantity = cell(row, count);
    if (count === 0) {
      const zero = document.createElement('span');
      zero.className = 'zero-stock';
      zero.textContent = '0';
      quantity.replaceChildren(zero);
    }
    if (previousStock && previousStock[code] !== count) quantity.classList.add('updated');
  }
  if (!stock.rows.length) cell(stock.insertRow(), t(state ? 'Материалы не найдены' : 'Ожидаем данные склада')).colSpan = 2;
}

function render() {
  const message = notice();
  const banner = byId('notice');
  if (banner.textContent !== message) {
    banner.textContent = message;
    for (const animation of banner.getAnimations()) animation.currentTime = 0;
  }
  if (activeError) byId(activeError.id).textContent = activeError.prefix + errorText(activeError.message);
  byId('current').textContent = state ? t('Текущий файл — ') + state.filename : t('Выберите JSON-файл с заявками и остатками.');
  const counts = {reserved:0, waiting:0, cancelled:0};
  for (const request of state?.requests ?? []) counts[request.status]++;
  byId('totalCount').textContent = state?.requests.length ?? '—';
  for (const [status, count] of Object.entries(counts)) byId(status + 'Count').textContent = state ? count : '—';
  byId('summary').textContent = '';
  byId('file').disabled = busy;
  byId('download').disabled = byId('saveShift').disabled = busy || !state;
  const requests = byId('requests');
  const changed = lastRenderedState && state !== lastRenderedState && state?.filename === lastRenderedState.filename;
  const previousStatuses = changed ? new Map(lastRenderedState.requests.map(r => [r.id, r.status])) : null;
  const previousStock = changed ? lastRenderedState.free_stock : null;
  lastRenderedState = state;
  requests.replaceChildren();
  const warehouses = location.hash === '#/warehouses';
  byId('warehousePage').hidden = !warehouses;
  const analytics = location.hash === '#/analytics';
  byId('analyticsPage').hidden = !analytics;
  byId('requestsPage').hidden = warehouses || analytics;
  byId('withdrawStock').hidden = !state;
  byId('withdrawStock').disabled = busy;
  byId('createRequest').disabled = byId('receiveStock').disabled = busy;
  for (const link of [byId('requestsLink'), byId('warehouseLink'), byId('analyticsLink')]) {
    link.setAttribute('aria-current', link.hash === (analytics ? '#/analytics' : warehouses ? '#/warehouses' : '#/requests') ? 'page' : 'false');
  }
  if (analytics) { renderAnalytics(); return; }
  if (warehouses) { renderLogistics(); return; }
  byId('stockHome').append(byId('stockPanel'));
  renderStock(previousStock);
  byId('requestWarehouseLabel').hidden = !state?.warehouses;
  if (!state) {
    cell(requests.insertRow(), t('Здесь появятся заявки из загруженного файла')).colSpan = 4;

  }
  const material = byId('materialFilter');
  const selected = material.value;
  const codes = new Set((state?.requests ?? []).flatMap(r => Object.keys(r.items)));
  material.replaceChildren(new Option(t('Все материалы'), ''), ...[...codes].sort().map(code => new Option(code, code)));
  material.value = codes.has(selected) ? selected : '';
  const visible = (state?.requests ?? []).filter(r =>
    (r.warehouse ?? '').toLowerCase().includes(byId('requestWarehouse').value.trim().toLowerCase()) &&
    r.id.toLowerCase().includes(byId('requestSearch').value.trim().toLowerCase()) &&
    (!byId('statusFilter').value || r.status === byId('statusFilter').value) &&
    (!material.value || Object.hasOwn(r.items, material.value)));
  sortVisible(visible);
  const filtered = Boolean(byId('statusFilter').value || material.value || byId('requestSearch').value.trim() || byId('requestWarehouse').value.trim());
  byId('resetFilters').hidden = !filtered;
  if (state && !visible.length) cell(requests.insertRow(), filtered ? t('По вашим условиям заявок нет') : t('В этом файле нет заявок')).colSpan = 4;
  if (state) byId('summary').textContent = t('Показано ') + visible.length + t(' из ') + state.requests.length;
  for (const button of document.querySelectorAll('.metrics button')) {
    button.disabled = busy || !state;
    button.setAttribute('aria-pressed', String(byId('statusFilter').value === button.dataset.status));
  }
  for (const request of visible) {
    const row = requests.insertRow();
    cell(row, request.warehouse ? request.id + ' · ' + request.warehouse : request.id);
    cell(row, request.priority);
    const badge = document.createElement('span');
    badge.className = 'badge ' + request.status;
    if (previousStatuses?.has(request.id) && previousStatuses.get(request.id) !== request.status) badge.classList.add('updated');
    badge.textContent = t(labels[request.status]);
    cell(row, '').append(badge);
    const action = cell(row, '');
    const reserved = request.status === 'reserved';
    const waiting = request.status === 'waiting';
    const open = expanded.has(request.id);
    const toggle = document.createElement('button');
    toggle.disabled = busy;
    toggle.textContent = waiting
      ? (open ? t('Скрыть дефицит') : t('Показать дефицит'))
      : (open ? t('Скрыть состав') : reserved ? t('Состав резерва') : t('Состав заявки'));
    toggle.setAttribute('aria-expanded', String(open));
    action.append(toggle);
    row.className = 'toggle';
    row.onclick = () => {
      if (busy) return;
      if (open) expanded.delete(request.id);
      else expanded.add(request.id);
      render();
      document.getElementById('materials-' + request.id)?.focus();
    };
    toggle.id = 'materials-' + request.id;
    if (!reserved && !waiting) {
      const reopen = document.createElement('button');
      reopen.textContent = t('Вернуть в работу');
      reopen.disabled = busy;
      reopen.addEventListener('click', event => event.stopPropagation());
      reopen.id = 'action-' + request.id;
      reopen.onclick = () => run('cancelError', async () => {
        const forecast = await json(actionUrl('reopen-preview', request.id));
        showChangePreview(request, forecast, 'reopen');
      });
      action.append(' ', reopen);
    }
    if (reserved || waiting) {
      const cancel = document.createElement('button');
      cancel.id = 'action-' + request.id;
      cancel.disabled = busy;
      progressButton(cancel, pendingAction === 'cancel-' + request.id, waiting ? t('Отменить заявку') : t('Отменить резерв'), t('Открываем прогноз…'));
      action.append(' ', cancel);
      cancel.onclick = event => {
        event.stopPropagation();
        run('cancelError', async () => {
          const forecast = await json(actionUrl('cancel-preview', request.id));
          showChangePreview(request, forecast, 'cancel');
        }, request.id + ' — ', 'cancel-' + request.id);
      };
    }
    const remove = element('button', t('Удалить заявку'));
    remove.disabled = busy;
    remove.onclick = event => {
      event.stopPropagation();
      if (!window.confirm(t('Удалить заявку без возможности возврата?') + ' ' + request.id)) return;
      run('cancelError', async () => {
        state = await json(actionUrl('delete',request.id),{method:'POST'});
        expanded.delete(request.id);
        notice = () => t('Заявка удалена.') + ' ' + request.id;
      });
    };
    action.append(' ',remove);
    if (open) {
      const detail = cell(requests.insertRow(), '');
      const table = document.createElement('table');
      table.className = 'materials-table';
      table.createCaption().textContent = t('Материалы заявки ') + request.id;
      const headers = waiting ? [t('Материал'), t('Нужно'), t('Свободно'), t('Не хватает')]
        : [t('Материал'), reserved ? t('В резерве') : t('Нужно по заявке')];
      const head = table.createTHead().insertRow();
      for (const label of headers) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = label;
        head.append(th);
      }
      const body = table.createTBody();
      for (const [code, needed] of Object.entries(request.items)) {
        const line = body.insertRow();
        cell(line, materialName(code));
        cell(line, needed);
        if (waiting) {
          cell(line, Object.hasOwn(state.free_stock, code) ? state.free_stock[code] : 0);
          const missing = Object.hasOwn(request.deficit, code) ? request.deficit[code] : 0;
          cell(line, missing).className = missing ? 'shortage' : '';
        }
      }
      detail.append(table);
      detail.colSpan = 4;
      detail.className = reserved ? 'reserve-detail' : 'detail';
    }
  }

}
async function response(url, options) {
  let result;
  try { result = await fetch(url, {cache:'no-store', ...options}); }
  catch { throw new Error('Нет связи с приложением. Проверьте, запущен ли сервер, и обновите страницу.'); }
  if (!result.ok) {
    const error = await result.json().catch(() => ({}));
    const detail = typeof error.detail === 'string' && /[А-Яа-яЁё]/.test(error.detail) ? error.detail : '';
    throw new Error(detail || 'Сервер не смог выполнить действие. Обновите страницу, проверьте состояние заявок и попробуйте снова.');
  }
  return result;
}
async function json(url, options) {
  const result = await response(url, options);
  try {
    const data = await result.json();
    const tag = result.headers.get('etag');
    if (tag) revision = JSON.parse(tag);
    return data;
  }
  catch { throw new Error('Не удалось прочитать ответ сервера. Обновите страницу, чтобы получить текущие данные.'); }
}
async function run(errorId, operation, prefix = '', action = '') {
  if (busy) return;
  busy = true;
  pendingAction = action;
  if (action) notice = () => '';
  activeError = null;
  document.querySelectorAll('[role=alert]').forEach(el => el.textContent = '');
  render();
  try { await operation(); }
  catch (error) { activeError = {id: errorId, prefix, message: error instanceof TypeError ? 'Не удалось завершить действие. Обновите страницу и попробуйте снова.' : error.message}; }
  finally {
    pendingAction = ''; busy = false; render();
    if (['cancelError','uploadError'].includes(activeError?.id)) byId(activeError.id).scrollIntoView({block:'center'});
  }
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
byId('stockSearch').oninput = () => renderStock();
byId('routeSearch').oninput = renderLogistics;
byId('sourceFilter').onchange = renderLogistics;
byId('destinationFilter').onchange = renderLogistics;
byId('inventorySearch').oninput = renderInventory;
byId('requestWarehouse').oninput = render;
byId('statusFilter').onchange = render;
byId('requestSearch').oninput = render;
byId('resetFilters').onclick = () => { resetFilters(); render(); byId('requestSearch').focus(); };
for (const button of document.querySelectorAll('.metrics button')) {
  button.onclick = () => {
    resetFilters();
    byId('statusFilter').value = button.dataset.status;
    render();
    byId('requestsTitle').focus();
  };
}
byId('materialFilter').onchange = render;
byId('upload').onsubmit = event => event.preventDefault();
byId('file').onchange = event => {
  importShift(event.target.files[0]);
  event.target.value = '';
};
const dropHint = byId('dropHint');
window.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dropHint.hidden = false;
  event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
});
window.addEventListener('dragleave', event => { if (!event.relatedTarget) dropHint.hidden = true; });
window.addEventListener('dragend', () => { dropHint.hidden = true; });
window.addEventListener('drop', event => {
  dropHint.hidden = true;
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  if (busy) return;
  if (event.dataTransfer.files.length === 1) importShift(event.dataTransfer.files[0]);
  else run('uploadError', async () => { throw new Error('Выберите один JSON-файл.'); });
});
function importShift(file) {
  if (!file) return;
  run('uploadError', async () => {
    const body = new FormData();
    body.append('file', file);
    state = await json('/api/import?' + new URLSearchParams({revision}), {method:'POST', body});
    resetFilters();
    for (const id of ['stockSearch', 'routeSearch', 'sourceFilter', 'destinationFilter', 'inventorySearch']) byId(id).value = '';
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    sortKey = null;
    expanded.clear();
  }, '', 'import');
};
byId('download').onclick = () => download(false);
byId('saveShift').onclick = () => download(true);
const download = resumable => run('exportError', async () => {
  const params = new URLSearchParams({resumable, revision});
  const result = await response('/api/export?' + params);
  const url = URL.createObjectURL(await result.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = resumable ? 'shift.json' : 'result.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
});
function refreshLanguage() {
  applyLanguage();
  setTheme(document.documentElement.dataset.theme === 'dark');
  render();
}
byId('language-toggle').onclick = () => {
  language = language === 'ru' ? 'en' : 'ru';
  try { localStorage.setItem('dispatcher-language', language); } catch {}
  refreshLanguage();
};
refreshLanguage();
run('uploadError', async () => { state = await json('/api/state'); });
