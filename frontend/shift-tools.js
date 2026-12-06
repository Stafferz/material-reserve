'use strict';
let sortKey = null;
let sortDirection = 1;
const sortButtons = document.querySelectorAll('[data-sort]');
for (const button of sortButtons) button.onclick = () => {
  sortDirection = sortKey === button.dataset.sort ? -sortDirection : 1;
  sortKey = button.dataset.sort;
  render();
};
document.getElementById('resetSort').onclick = () => { sortKey = null; render(); };
function sortVisible(rows) {
  byId('resetSort').hidden = !sortKey;
  for (const button of sortButtons) {
    const active = button.dataset.sort === sortKey;
    button.parentElement.setAttribute('aria-sort', active ? (sortDirection > 0 ? 'ascending' : 'descending') : 'none');
  }
  if (!sortKey) return;
  const collator = new Intl.Collator(language, {numeric:true});
  const value = row => sortKey === 'status' ? t(labels[row.status]) : String(row[sortKey]);
  rows.sort((a,b) => sortDirection * collator.compare(value(a),value(b)));
}

function materialName(code) {
  const unit = state?.units?.[code];
  return unit === 'm' || unit === 'pcs' ? code + ' · ' + t(unit === 'm' ? 'м' : 'шт.') : code;
}

let analyticsState;
let analyticsLanguage;
function renderAnalytics() {
  if (analyticsState === state && analyticsLanguage === language) return;
  analyticsState = state;
  analyticsLanguage = language;
  const panel = byId('analyticsPage');
  panel.replaceChildren(element('h2', t('Аналитика смены')));
  if (!state) { panel.append(element('p',t('Пока нет заявок для анализа.'))); return; }
  const rows = state.requests;
  const waiting = rows.filter(r => r.status === 'waiting');
  const reserved = rows.filter(r => r.status === 'reserved');
  const active = reserved.length + waiting.length;
  const transfers = state.transfers ?? [];
  const transferIds = new Set(transfers.map(r => r.request));
  const stats = element('div'); stats.className = 'insight-stats';
  for (const [label,value] of [
    ['Обеспечено активных заявок',active ? Math.round(100*reserved.length/active)+'%' : '—'],
    ['Ожидают материалы',waiting.length],['Ожидают с приоритетом 1',waiting.filter(r=>r.priority===1).length],
    ['Резервы с перевозкой',transferIds.size]]) {
    const tile = element('div'); tile.append(element('span',t(label)),element('strong',value)); stats.append(tile);
  }
  panel.append(stats);
  function block(title,hint) {
    const card = element('section'); card.className='insight-card';
    card.append(element('h3',t(title)),element('p',t(hint))); panel.append(card); return card;
  }
  function table(card,headers,values,empty) {
    if (!values.length) { card.append(element('p',t(empty))); return; }
    const wrap=element('div'); wrap.className='scroll insight-scroll';
    wrap.append(stockTable(headers,values)); card.append(wrap);
  }
  const demands = new Map(), blocked = new Map();
  for (const request of waiting) {
    for (const [code,qty] of Object.entries(request.items)) demands.set(code,(demands.get(code) ?? 0)+qty);
    for (const code of Object.keys(request.deficit)) blocked.set(code,(blocked.get(code) ?? 0)+1);
  }
  const purchase = Array.from(demands, ([code,qty]) => {
    const free = Object.hasOwn(state.free_stock,code) ? state.free_stock[code] : 0;
    return {code,qty,free,gap:Math.max(0,qty-free),blocked:blocked.get(code) ?? 0};
  }).filter(r=>r.gap).sort((a,b)=>b.blocked-a.blocked || a.code.localeCompare(b.code,language));
  const supply = block('План пополнения','Потребность всех ожидающих заявок минус свободный запас. Каждый остаток учитывается один раз.');
  table(supply,['Материал','Нужно очереди','Свободно','Пополнить','Заявок с дефицитом'],
    purchase.map(r=>[materialName(r.code),r.qty,r.free,r.gap,r.blocked]),'Очередь полностью обеспечена.');
  if (purchase.length) {
    const sim=block('Прогноз поступления','Добавьте материалы одной поставки. Прогноз учитывает их вместе и распределяет полные комплекты по очереди.');
    const lines = element('div'), output = element('div');
    const add = element('button',t('Добавить позицию'));
    const entries = new Set();
    function refresh() {
      const selected = new Set([...entries].map(entry => entry.picker.value));
      add.disabled = selected.size >= purchase.length;
      for (const {picker,remove} of entries) {
        remove.disabled = entries.size === 1;
        for (const option of picker.options) option.disabled = option.value !== picker.value && selected.has(option.value);
      }
      simulate();
    }
    function addLine() {
      const selected = new Set([...entries].map(entry => entry.picker.value));
      const next = purchase.find(item => !selected.has(item.code));
      if (!next) return;
      const row = element('div'); row.className = 'filters';
      const picker = element('select'), amount = element('input');
      for (const item of purchase) picker.add(new Option(materialName(item.code),item.code));
      picker.value = next.code;
      amount.type = 'number'; amount.min = '1'; amount.step = '1'; amount.value = next.gap;
      for (const [name,input] of [['Материал',picker],['Количество',amount]]) {
        const label = element('label',t(name)); label.append(input); row.append(label);
      }
      const remove = element('button',t('Удалить позицию'));
      const entry = {picker,amount,remove}; entries.add(entry);
      remove.onclick = () => { entries.delete(entry); row.remove(); refresh(); };
      picker.onchange = () => { amount.value = purchase[picker.selectedIndex].gap; refresh(); };
      amount.oninput = simulate;
      row.append(remove); lines.append(row); refresh();
    }
    function simulate() {
      output.replaceChildren();
      const free = new Map(Object.entries(state.free_stock));
      for (const {picker,amount} of entries) {
        if (!Number.isSafeInteger(amount.valueAsNumber) || amount.valueAsNumber < 1) {
          output.append(element('p',t('Введите целое положительное количество.'))); return;
        }
        free.set(picker.value,(free.get(picker.value) ?? 0)+amount.valueAsNumber);
      }
      const ready=[];
      for (const r of waiting) {
        const items=Object.entries(r.items);
        if (items.every(([code,q])=>(free.get(code) ?? 0)>=q)) {
          for (const [code,q] of items) free.set(code,free.get(code)-q);
          ready.push([r.id,r.priority,r.warehouse ?? t('Общий запас')]);
        }
      }
      output.append(element('strong',t('Новых полных резервов: ')+ready.length));
      if (ready.length) table(output,['Заявка','Приоритет','Склад заявки'],ready);
      else output.append(element('p',t('Для полного комплекта нужны дополнительные материалы или большее количество.')));
    }
    add.onclick = addLine;
    output.style.marginBlockStart = '8px';
    sim.append(lines,add,output); addLine();
  }
  const distribution = block('Нагрузка складов','Заявки по складу назначения, от большего числа заявок к меньшему.');
  const groups = new Map(Object.keys(state.warehouses ?? {}).map(name=>[name,[]]));
  for (const r of rows) {
    const name=r.warehouse ?? t('Общий запас');
    if (!groups.has(name)) groups.set(name,[]);
    groups.get(name).push(r);
  }
  function counts(list) {return [list.length,...['reserved','waiting','cancelled'].map(k=>list.filter(r=>r.status===k).length)];}
  const ranked=[...groups].sort((a,b)=>b[1].length-a[1].length || a[0].localeCompare(b[0],language));
  table(distribution,['Склад заявки','Всего заявок','С резервом','Ждут материалов','Заявка отменена'],
    [[t('Итого'),...counts(rows)],...ranked.map(([name,list])=>[name,...counts(list)])]);
  const priorities=block('Обеспеченность по приоритету','Доля полного резерва рассчитана среди активных заявок каждого приоритета.');
  table(priorities,['Приоритет','С резервом','Ждут материалов','Обеспеченность'],[1,2,3].map(p=>{
    const yes=reserved.filter(r=>r.priority===p).length,no=waiting.filter(r=>r.priority===p).length;
    return [p,yes,no,yes+no?Math.round(100*yes/(yes+no))+'%':'—'];
  }));
  const risk=block('Очередь с дефицитом','Откройте заявку, чтобы проверить состав и доступные действия.');
  table(risk,['Заявка','Приоритет','Склад заявки','Не хватает'],waiting.map(r=>[r.id,r.priority,r.warehouse ?? t('Общий запас'),
    Object.entries(r.deficit).map(([code,n])=>materialName(code)+' × '+n).join(', ')]),'Ожидающих заявок нет.');
  risk.querySelectorAll('tbody tr').forEach((row,i)=>{
    const link=element('a',waiting[i].id);link.href='#/requests';
    link.onclick=()=>{resetFilters();byId('requestSearch').value=waiting[i].id;expanded.add(waiting[i].id);};
    row.cells[0].replaceChildren(link);
  });
  const network=block('Межскладские маршруты','Маршруты по числу заявок, для которых нужно привезти материалы.');
  const routes=new Map();
  for (const tr of transfers) {
    const key=JSON.stringify([tr.source,tr.destination]);
    if (!routes.has(key)) routes.set(key,{from:tr.source,to:tr.destination,ids:new Set(),codes:new Set()});
    const route=routes.get(key);route.ids.add(tr.request);route.codes.add(tr.material);
  }
  table(network,['Забрать со склада','Доставить на склад','Всего заявок','Видов материалов'],
    [...routes.values()].sort((a,b)=>b.ids.size-a.ids.size).map(r=>[r.from,r.to,r.ids.size,r.codes.size]),'Перемещения не требуются');
}

document.getElementById('createRequest').onclick = () => openEditor('create');
document.getElementById('receiveStock').onclick = () => openEditor('receive');
document.getElementById('withdrawStock').onclick = () => openEditor('withdraw');
function openEditor(operation) {
  const withdrawing = operation === 'withdraw';
  const creating = operation === 'create';
  const dialog = byId('editDialog'), form = byId('editForm');
  const title = element('h2',t(creating ? 'Создать заявку' : withdrawing ? 'Списать материалы' : 'Добавить материалы'));
  title.id = 'editTitle';
  form.replaceChildren(title);
  function field(parent, label, input) {
    const wrapper = element('label',t(label));
    wrapper.append(input);
    parent.append(wrapper);
    return input;
  }
  const id = element('input'), priority = element('input'), warehouse = element('select');
  if (creating) {
    field(form,'Номер заявки',id).required = true;
    priority.type = 'number';
    priority.min = '1';
    priority.max = '3';
    priority.step = '1';
    priority.required = true;
    priority.value = '2';
    field(form,'Приоритет',priority);
  }
  for (const name of Object.keys(state?.warehouses ?? {})) warehouse.add(new Option(name,name));
  if (warehouse.length) field(form,creating ? 'Склад заявки' : withdrawing ? 'Забрать со склада' : 'Доставить на склад',warehouse);
  else form.append(element('p',t('Общий запас')));
  const list = element('div'), codes = element('datalist');
  codes.id = 'editorCodes';
  const known = new Set([...Object.keys(state?.units ?? {}),...Object.keys(state?.free_stock ?? {}),...(state?.requests ?? []).flatMap(r=>Object.keys(r.items))]);
  function materialCode(value) {
    return known.has(value) ? value : value.trim();
  }
  function updateSuggestions() {
    const inventory = state?.warehouses?.[warehouse.value] ?? state?.free_stock ?? {};
    const choices = withdrawing ? Object.keys(inventory).filter(code => inventory[code] > 0) : known;
    codes.replaceChildren(...Array.from(choices, code => new Option(code)));
  }
  function fillStockPicker(picker) {
    const inventory = state?.warehouses?.[warehouse.value] ?? state?.free_stock ?? {};
    const entries = Object.entries(inventory).filter(([,qty]) => qty > 0)
      .sort(([a],[b]) => a.localeCompare(b,language,{numeric:true}));
    picker.replaceChildren(new Option(t('Выберите материал'),''), ...entries.map(([code,qty]) =>
      new Option(materialName(code) + ' · ' + t('Свободно') + ': ' + qty,code)));
    picker.options[0].disabled = true;
    picker.add(new Option(t('Ввести код вручную'),''));
    picker.selectedIndex = entries.length ? 0 : picker.options.length-1;
    picker.onchange();
  }
  warehouse.onchange = () => {
    updateSuggestions();
    list.querySelectorAll('.stock-picker').forEach(fillStockPicker);
  };
  updateSuggestions();
  form.append(list,codes);
  const add = element('button',t('Добавить позицию')); add.type = 'button';
  function addLine() {
    const line = element('div'); line.className = 'editor-line';
    const code = field(line,'Материал',element('input'));
    code.required = true; code.setAttribute('list',codes.id);
    if (withdrawing) {
      const picker = field(line,'Материал',element('select'));
      picker.className = 'stock-picker';
      line.prepend(picker.parentElement);
      code.parentElement.firstChild.textContent = t('Код материала');
      picker.onchange = () => {
        const manual = picker.selectedIndex === picker.options.length-1;
        code.parentElement.hidden = !manual;
        code.required = manual;
        picker.required = !manual;
        code.value = picker.value;
      };
      fillStockPicker(picker);
    }
    const qty = field(line,'Количество',element('input'));
    qty.type = 'number'; qty.min = '1'; qty.step = '1'; qty.required = true; qty.value = '1';
    if (!withdrawing) {
      const unit = field(line,'Единица',element('select'));
      unit.add(new Option(t('Без единицы'),''));
      unit.add(new Option(t('шт.'),'pcs'));
      unit.add(new Option(t('м'),'m'));
      unit.value = 'pcs';
      code.oninput = () => {
        const name = materialCode(code.value);
        const knownUnit = Object.hasOwn(state?.units ?? {},name) ? state.units[name] : '';
        unit.disabled = Boolean(knownUnit) || (!creating && known.has(name));
        unit.value = known.has(name) || knownUnit ? knownUnit : 'pcs';
      };
    }
    const remove = element('button','×'); remove.type = 'button'; remove.setAttribute('aria-label',t('Удалить позицию'));
    remove.onclick = () => { line.remove(); add.disabled = false; if (!list.children.length) addLine(); };
    line.append(remove); list.append(line); add.disabled = list.children.length >= 20;
  }
  addLine();
  add.onclick = () => { if (list.children.length < 20) addLine(); };
  const error = element('p'); error.id = 'editError'; error.setAttribute('role','alert');
  const close = element('button',t('Закрыть')); close.type='button'; close.onclick=()=>dialog.close();
  const save = element('button',t(creating ? 'Создать заявку' : withdrawing ? 'Списать материалы' : 'Зачислить на склад'));
  const actions = element('div'); actions.className='editor-actions'; actions.append(close,save);
  form.append(add,error,actions);
  form.onsubmit = event => {
    event.preventDefault();
    const items = Object.create(null), units = Object.create(null);
    for (const line of list.children) {
      const [codeInput,qty] = line.querySelectorAll('input');
      const code = materialCode(codeInput.value);
      if (!code || Object.hasOwn(items,code) || !Number.isSafeInteger(qty.valueAsNumber)) {
        error.textContent=t('Проверьте код, количество и повторы материалов.'); return;
      }
      items[code] = qty.valueAsNumber;
      const unit = withdrawing ? '' : line.querySelector('select')?.value;
      if (creating && unit && known.has(code) && !Object.hasOwn(state?.units ?? {},code)) {
        error.textContent = t('У материала нет единицы. В заявке выберите «Без единицы».'); return;
      }
      if (unit && (creating || !known.has(code))) units[code] = unit;
    }
    const change = {items,units,warehouse:warehouse.value || null};
    if (creating) Object.assign(change,{id:id.value.trim(),priority:Number(priority.value)});
    if (busy) return;
    close.disabled = save.disabled = true;
    run('editError',async()=>{
      state=await json('/api/changes/'+operation+'?'+new URLSearchParams({revision:revision ?? 'empty'}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)});
      dialog.close();
      if (creating) { resetFilters(); byId('requestSearch').value = change.id; }
      notice=()=>t(creating ? 'Заявка создана.' : withdrawing ? 'Материалы списаны.' : 'Материалы зачислены.');
    }).finally(() => { close.disabled = save.disabled = false; });
  };
  dialog.oncancel = event => { if (save.disabled) event.preventDefault(); };
  dialog.showModal();
}
