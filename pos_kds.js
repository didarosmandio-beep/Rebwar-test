/* =========================================================================
   js/pos_kds.js — Waiter Tablet, Cashier POS, KDS, Print Queue & Menu BOM
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  let waiterSelectedTableId = null;
  let waiterCategory = 'all';
  let waiterDraftItems = [];
  let activeModDish = null;
  let activeModQty = 1;
  let activeModSelected = new Set();

  let posMode = 'takeaway';
  let posSelectedTableId = null;
  let posCategory = 'all';
  let posWalkinItems = [];
  let posDiscountPct = 0;

  // =========================================================================
  // VIEW 1: WAITER TABLET LAYOUT
  // =========================================================================
  R.renderWaiterView = function () {
    const sortedTables = [...R.state.tables].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    const vips = sortedTables.filter((tb) => tb.isVip);
    const regulars = sortedTables.filter((tb) => !tb.isVip);

    const statusStyles = {
      available: 'bg-sage-50 border-sage-600/60 text-sage-800',
      occupied: 'bg-gold-100/70 border-gold-500 text-charcoal',
      food_ready: 'bg-blue-50 border-blue-500 text-blue-900 ring-2 ring-blue-300',
      bill_requested: 'bg-brick-100 border-brick-700 text-brick-700 ring-2 ring-brick-200'
    };
    const statusDot = {
      available: 'bg-sage-600',
      occupied: 'bg-gold-500',
      food_ready: 'bg-blue-500 animate-bounce',
      bill_requested: 'bg-brick-700 animate-pulse'
    };

    const renderCard = (tb) => {
      const total = (tb.items || []).reduce((s, i) => s + i.price * i.qty, 0);
      return `
        <button onclick="selectWaiterTable('${tb.id}')" class="p-3.5 rounded-2xl border-2 text-start transition active:scale-95 flex flex-col justify-between min-h-[100px] shadow-sm ${statusStyles[tb.status] || statusStyles.available}">
          <div class="flex items-center justify-between w-full">
            <span class="font-extrabold text-sm">${R.itemName(tb)}</span>
            <span class="w-3 h-3 rounded-full ${statusDot[tb.status] || 'bg-sage-600'}"></span>
          </div>
          <div class="mt-2">
            <div class="text-[11px] font-bold uppercase opacity-80">${tb.status.replace('_', ' ')}</div>
            ${total > 0 ? `<div class="text-xs font-extrabold mt-0.5">${R.formatIQD(total)}</div>` : `<div class="text-[11px] opacity-60">Tap to open</div>`}
          </div>
        </button>
      `;
    };

    document.getElementById('waiter-vip-grid').innerHTML = vips.map(renderCard).join('');
    document.getElementById('waiter-tables-grid').innerHTML = regulars.map(renderCard).join('');
    renderWaiterMenuAndDrawer();
  };

  window.selectWaiterTable = function (tableId) {
    waiterSelectedTableId = tableId;
    waiterDraftItems = [];
    const tb = R.state.tables.find((x) => x.id === tableId);
    if (tb) {
      document.getElementById('waiter-active-table-pill').classList.remove('hidden');
      document.getElementById('waiter-active-table-name').textContent = R.itemName(tb);
    }
    setWaiterSubTab('menu');
    renderWaiterMenuAndDrawer();
  };

  function setWaiterSubTab(tab) {
    const isFloor = tab === 'floor';
    document.getElementById('waiter-floor-panel').classList.toggle('hidden', !isFloor);
    document.getElementById('waiter-menu-panel').classList.toggle('hidden', isFloor);
    document.getElementById('waiter-tab-floor').className = isFloor ? 'px-4 py-2 rounded-lg text-sm font-bold bg-maroon-600 text-white transition' : 'px-4 py-2 rounded-lg text-sm font-bold text-[#5C473B] transition';
    document.getElementById('waiter-tab-menu').className = !isFloor ? 'px-4 py-2 rounded-lg text-sm font-bold bg-maroon-600 text-white transition' : 'px-4 py-2 rounded-lg text-sm font-bold text-[#5C473B] transition';
  }

  function renderWaiterMenuAndDrawer() {
    const cats = [
      { id: 'all', en: 'All Menu', ku: 'هەموو' },
      { id: 'grill', en: 'Grill / Kebab', ku: 'کەباب و برژاو' },
      { id: 'chisht', en: 'Chîsht / Stews', ku: 'چێشت و شلە' },
      { id: 'tea_bar', en: 'Samovar Tea & Drinks', ku: 'چای سەماوەر و خواردنەوە' },
      { id: 'appetizers', en: 'Appetizers / Salads', ku: 'زەڵاتە و مەزە' }
    ];

    document.getElementById('waiter-cat-tabs').innerHTML = cats
      .map(
        (c) => `
      <button onclick="setWaiterCat('${c.id}')" class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition ${
        waiterCategory === c.id ? 'bg-maroon-600 text-white shadow' : 'bg-white border border-[#E4D9CD] text-charcoal'
      }">${R.state.lang === 'ckb' ? c.ku : c.en}</button>
    `
      )
      .join('');

    const dishes = R.state.menu.filter((m) => waiterCategory === 'all' || m.category === waiterCategory);
    document.getElementById('waiter-menu-grid').innerHTML = dishes
      .map(
        (d) => `
      <button onclick="openModifierModal('${d.id}')" class="bg-white p-3.5 rounded-2xl border border-[#E4D9CD] hover:border-maroon-600 active:scale-95 text-start flex flex-col justify-between min-h-[108px] shadow-sm transition">
        <div>
          <span class="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${R.STATION_META[d.station]?.badge || 'bg-oak-50'} mb-1">${R.stationLabel(d.station)}</span>
          <h4 class="font-bold text-sm text-charcoal leading-snug">${R.itemName(d)}</h4>
        </div>
        <div class="flex items-center justify-between pt-2 mt-2 border-t border-[#F0E6DC]">
          <span class="font-extrabold text-sm ${d.price === 0 ? 'text-sage-700' : 'text-maroon-600'}">${d.price === 0 ? R.tr('Free') : R.formatIQD(d.price)}</span>
          <span class="w-7 h-7 rounded-lg bg-maroon-50 text-maroon-600 font-bold flex items-center justify-center">+</span>
        </div>
      </button>
    `
      )
      .join('');

    const tb = R.state.tables.find((x) => x.id === waiterSelectedTableId);
    if (!tb) return;

    document.getElementById('waiter-drawer-table-title').textContent = R.itemName(tb);
    document.getElementById('waiter-drawer-status').textContent = `Status: ${tb.status.toUpperCase()} • Waiter: ${tb.waiterName || R.state.currentUser.name}`;

    const sentWrap = document.getElementById('waiter-sent-items-wrap');
    const sentItems = tb.items || [];
    sentWrap.classList.toggle('hidden', sentItems.length === 0);
    document.getElementById('waiter-sent-items').innerHTML = sentItems
      .map(
        (it, idx) => `
      <div class="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-[#E4D9CD]">
        <div>
          <span class="font-bold">${it.qty}x ${R.itemName(it)}</span>
          ${it.modifiers?.length ? `<div class="text-[10px] text-gold-700">${it.modifiers.join(', ')}</div>` : ''}
        </div>
        <div class="flex items-center gap-2">
          <span class="font-semibold">${R.formatIQD(it.price * it.qty)}</span>
          <button onclick="voidSentTableItem('${tb.id}', ${idx})" class="text-[10px] px-1.5 py-0.5 rounded bg-brick-100 text-brick-700 font-bold">${R.tr('Void')}</button>
        </div>
      </div>
    `
      )
      .join('');

    const draftEl = document.getElementById('waiter-draft-items');
    if (!waiterDraftItems.length) {
      draftEl.innerHTML = `<p class="text-center text-xs text-[#8C7568] py-4">Tap menu items to add to this table</p>`;
    } else {
      draftEl.innerHTML = waiterDraftItems
        .map(
          (it, idx) => `
        <div class="flex items-center justify-between text-xs bg-maroon-50/60 p-2 rounded-xl border border-maroon-200">
          <div>
            <span class="font-bold text-charcoal">${it.qty}x ${R.itemName(it)}</span>
            ${it.modifiers?.length ? `<div class="text-[10px] text-maroon-700 font-semibold">${it.modifiers.join(', ')}</div>` : ''}
            ${it.note ? `<div class="text-[10px] text-[#6E5A4F] italic">"${it.note}"</div>` : ''}
          </div>
          <button onclick="removeWaiterDraft(${idx})" class="p-1 text-brick-700 hover:bg-brick-100 rounded-lg"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
        </div>
      `
        )
        .join('');
    }

    const runningTotal = [...sentItems, ...waiterDraftItems].reduce((s, i) => s + i.price * i.qty, 0);
    document.getElementById('waiter-table-total').textContent = R.formatIQD(runningTotal);
    if (window.lucide) lucide.createIcons();
  }

  window.setWaiterCat = (cat) => { waiterCategory = cat; renderWaiterMenuAndDrawer(); };
  window.removeWaiterDraft = (idx) => { waiterDraftItems.splice(idx, 1); renderWaiterMenuAndDrawer(); };

  window.voidSentTableItem = async (tableId, idx) => {
    if (!R.state.currentUser.perms?.can_void) {
      const ok = await R.requireManagerPin('Voiding an item already sent to the kitchen requires 6-digit Manager/Owner PIN.');
      if (!ok) return;
    }
    const tb = R.state.tables.find((x) => x.id === tableId);
    if (!tb) return;
    tb.items.splice(idx, 1);
    if (tb.items.length === 0) tb.status = 'available';
    await R.saveDoc('tables', tb.id, tb);
    R.renderCurrentContext();
    R.showToast('Sent item voided.', 'warning');
  };

  window.openModifierModal = (dishId) => {
    activeModDish = R.state.menu.find((m) => m.id === dishId);
    if (!activeModDish) return;
    activeModQty = 1;
    activeModSelected = new Set();
    document.getElementById('mod-dish-title').textContent = R.itemName(activeModDish);
    document.getElementById('mod-qty-val').textContent = '1';
    document.getElementById('mod-custom-note').value = '';
    renderModChips();
    openModal('modifier-modal');
  };

  function renderModChips() {
    document.getElementById('mod-chips').innerHTML = R.QUICK_MODIFIERS.map((m) => {
      const active = activeModSelected.has(m.id);
      return `<button type="button" onclick="toggleModChip('${m.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
        active ? 'bg-maroon-600 text-white border-maroon-600' : 'bg-cream text-charcoal border-[#D6C7B8]'
      }">${m.en} / ${m.ku}</button>`;
    }).join('');
  }

  window.toggleModChip = (id) => {
    if (activeModSelected.has(id)) activeModSelected.delete(id);
    else activeModSelected.add(id);
    renderModChips();
  };

  // =========================================================================
  // VIEW 2: CASHIER / MAIN POS TERMINAL
  // =========================================================================
  R.renderPosView = function () {
    const openTables = R.state.tables.filter((tb) => tb.status !== 'available');
    document.getElementById('pos-open-count').textContent = openTables.length;

    const listEl = document.getElementById('pos-open-tables-list');
    if (!openTables.length) {
      listEl.innerHTML = `<p class="text-center text-xs text-[#8C7568] py-8">No open tables from waiters yet.<br/>Use Takeaway or Delivery above.</p>`;
    } else {
      listEl.innerHTML = openTables
        .map((tb) => {
          const total = (tb.items || []).reduce((s, i) => s + i.price * i.qty, 0);
          const isSel = posMode === 'table' && posSelectedTableId === tb.id;
          const badge = tb.status === 'bill_requested'
            ? 'bg-brick-700 text-white animate-pulse'
            : tb.status === 'food_ready'
            ? 'bg-sage-700 text-white'
            : 'bg-gold-100 text-gold-700';

          return `
            <button onclick="selectPosTable('${tb.id}')" class="w-full p-3 rounded-xl border text-start transition ${
              isSel ? 'border-maroon-600 bg-maroon-50 ring-2 ring-maroon-200' : 'border-[#E4D9CD] bg-cream hover:border-maroon-600/50'
            }">
              <div class="flex justify-between items-center">
                <span class="font-extrabold text-sm text-charcoal">${R.itemName(tb)}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${badge}">${tb.status.replace('_', ' ')}</span>
              </div>
              <div class="flex justify-between items-center mt-1.5 text-xs">
                <span class="text-[#6E5A4F]">${tb.waiterName || 'Waiter'} • ${(tb.items || []).length} items</span>
                <span class="font-extrabold text-maroon-600">${R.formatIQD(total)}</span>
              </div>
            </button>
          `;
        })
        .join('');
    }

    const cats = [
      { id: 'all', label: 'All' },
      { id: 'grill', label: 'Grill' },
      { id: 'chisht', label: 'Chîsht' },
      { id: 'tea_bar', label: 'Tea & Drinks' },
      { id: 'appetizers', label: 'Salads' }
    ];
    document.getElementById('pos-cat-tabs').innerHTML = cats
      .map(
        (c) => `
      <button onclick="setPosCat('${c.id}')" class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
        posCategory === c.id ? 'bg-maroon-600 text-white' : 'bg-white border border-[#E4D9CD] text-charcoal'
      }">${c.label}</button>
    `
      )
      .join('');

    const q = (document.getElementById('pos-search')?.value || '').trim().toLowerCase();
    const dishes = R.state.menu.filter(
      (m) => (posCategory === 'all' || m.category === posCategory) && (!q || m.nameEn.toLowerCase().includes(q) || m.nameKu.includes(q))
    );
    document.getElementById('pos-menu-grid').innerHTML = dishes
      .map(
        (d) => `
      <button onclick="addPosItem('${d.id}')" class="bg-white p-3 rounded-xl border border-[#E4D9CD] hover:border-maroon-600 active:scale-95 text-start flex flex-col justify-between min-h-[86px] transition">
        <div class="font-bold text-xs text-charcoal leading-snug">${R.itemName(d)}</div>
        <div class="font-extrabold text-xs ${d.price === 0 ? 'text-sage-700' : 'text-maroon-600'} mt-2">${d.price === 0 ? R.tr('Free') : R.formatIQD(d.price)}</div>
      </button>
    `
      )
      .join('');

    renderPosCart();
  };

  window.setPosCat = (c) => { posCategory = c; R.renderPosView(); };
  window.selectPosTable = (id) => {
    posMode = 'table';
    posSelectedTableId = id;
    const tb = R.state.tables.find((x) => x.id === id);
    posDiscountPct = tb?.discountPct || 0;
    document.getElementById('pos-discount-input').value = posDiscountPct;
    document.getElementById('pos-delivery-platform').classList.add('hidden');
    R.renderPosView();
  };

  window.addPosItem = async (dishId) => {
    const d = R.state.menu.find((m) => m.id === dishId);
    if (!d) return;
    const newEntry = { menuId: d.id, nameEn: d.nameEn, nameKu: d.nameKu, station: d.station, price: d.price, qty: 1, modifiers: [], note: '' };

    if (posMode === 'table' && posSelectedTableId) {
      const tb = R.state.tables.find((x) => x.id === posSelectedTableId);
      if (!tb) return;
      tb.items = tb.items || [];
      const existing = tb.items.find((i) => i.menuId === d.id && !(i.modifiers || []).length);
      if (existing) existing.qty += 1;
      else tb.items.push(newEntry);
      await R.saveDoc('tables', tb.id, tb);
    } else {
      const existing = posWalkinItems.find((i) => i.menuId === d.id);
      if (existing) existing.qty += 1;
      else posWalkinItems.push(newEntry);
    }
    renderPosCart();
  };

  function getActivePosItems() {
    if (posMode === 'table' && posSelectedTableId) {
      const tb = R.state.tables.find((x) => x.id === posSelectedTableId);
      return tb ? (tb.items || []) : [];
    }
    return posWalkinItems;
  }

  function renderPosCart() {
    const items = getActivePosItems();
    const titleEl = document.getElementById('pos-active-title');
    const metaEl = document.getElementById('pos-active-meta');

    if (posMode === 'table' && posSelectedTableId) {
      const tb = R.state.tables.find((x) => x.id === posSelectedTableId);
      titleEl.textContent = tb ? R.itemName(tb) : 'Table';
      metaEl.textContent = `Dine-In • Waiter: ${tb?.waiterName || 'Floor'}`;
    } else if (posMode === 'delivery') {
      titleEl.textContent = `Delivery (${document.getElementById('pos-delivery-platform').value})`;
      metaEl.textContent = 'Counter Delivery Order';
    } else {
      titleEl.textContent = 'Walk-In Takeaway';
      metaEl.textContent = 'Counter Quick Order';
    }

    const listEl = document.getElementById('pos-cart-list');
    if (!items.length) {
      listEl.innerHTML = `<p class="text-center text-xs text-[#8C7568] py-8">No items selected yet</p>`;
    } else {
      listEl.innerHTML = items
        .map(
          (it, idx) => `
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-[#F0E6DC] text-xs">
          <div class="flex-1">
            <div class="font-bold text-charcoal">${it.qty}x ${R.itemName(it)}</div>
            <div class="text-[10px] text-[#6E5A4F]">${R.stationLabel(it.station)} ${it.modifiers?.length ? '• ' + it.modifiers.join(', ') : ''}</div>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-bold">${R.formatIQD(it.price * it.qty)}</span>
            <button onclick="voidPosItem(${idx})" class="px-2 py-1 rounded bg-brick-100 hover:bg-brick-200 text-brick-700 font-bold text-[10px]">${R.tr('Void')}</button>
          </div>
        </div>
      `
        )
        .join('');
    }

    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const discAmt = Math.round(subtotal * (posDiscountPct / 100));
    const total = Math.max(0, subtotal - discAmt);

    document.getElementById('pos-subtotal').textContent = R.formatIQD(subtotal);
    document.getElementById('pos-discount-amt').textContent = `-${R.formatIQD(discAmt)}`;
    document.getElementById('pos-total-due').textContent = R.formatIQD(total);
  }

  window.voidPosItem = async (idx) => {
    if (!R.state.currentUser.perms?.can_void) {
      const ok = await R.requireManagerPin('Voiding an item requires 6-digit Manager/Owner PIN authorization.');
      if (!ok) return;
    }
    if (posMode === 'table' && posSelectedTableId) {
      const tb = R.state.tables.find((x) => x.id === posSelectedTableId);
      if (!tb) return;
      tb.items.splice(idx, 1);
      if (!tb.items.length) tb.status = 'available';
      await R.saveDoc('tables', tb.id, tb);
    } else {
      posWalkinItems.splice(idx, 1);
    }
    R.renderPosView();
    R.showToast('Item voided.', 'warning');
  };

  function previewCustomerReceipt(order) {
    document.getElementById('print-modal-title').textContent = `Customer Receipt (${order.id}) — 80mm`;
    const rows = order.items
      .map(
        (i) => `
      <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
        <span>${i.qty}x ${i.nameEn}<br/><span style="font-size:10px;">${i.nameKu}</span></span>
        <span style="font-weight:bold;">${(i.price * i.qty).toLocaleString('en-US')}</span>
      </div>
    `
      )
      .join('');

    document.getElementById('print-area').innerHTML = `
      <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
        ${(R.state.settings?.showKurdishReceipt !== false) ? `<div style="font-size:14px;font-weight:bold;">${R.state.settings?.restaurantNameKu || 'چێشتخانە و کەبابی ڕێبوار'}</div>` : ''}
        <div style="font-size:12px;font-weight:bold;">${R.state.settings?.restaurantNameEn || 'Rebwar Restaurant &amp; Kebab'}</div>
        <div style="font-size:10px;">${R.state.settings?.branchName || 'Sulaymaniyah'} • ${R.state.settings?.phone || '0770 199 7965'}</div>
        ${R.state.settings?.receiptHeaderNote ? `<div style="font-size:9px;margin-top:2px;">${R.state.settings.receiptHeaderNote}</div>` : ''}
      </div>
      <div style="font-size:10px;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
        <div><strong>Receipt:</strong> ${order.id}</div>
        <div><strong>Date:</strong> ${new Date(order.timestamp).toLocaleString()}</div>
        <div><strong>Table/Ch:</strong> ${order.channel}</div>
        <div><strong>Payment:</strong> ${order.paymentMethod}</div>
      </div>
      <div style="border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">${rows}</div>
      <div style="font-size:11px;">
        <div style="display:flex;justify-content:space-between;"><span>Subtotal:</span><span>${order.subtotal.toLocaleString('en-US')} IQD</span></div>
        ${order.discountAmt > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Discount (${order.discountPct}%):</span><span>-${order.discountAmt.toLocaleString('en-US')} IQD</span></div>` : ''}
        <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:bold;border-top:1px solid #000;padding-top:4px;margin-top:4px;">
          <span>TOTAL:</span><span>${order.total.toLocaleString('en-US')} IQD</span>
        </div>
      </div>
      <div style="text-align:center;margin-top:10px;font-size:10px;border-top:1px dashed #000;padding-top:6px;">
        ${(R.state.settings?.showKurdishReceipt !== false) ? `<div>${R.state.settings?.receiptFooterKu || 'بە نۆشی گیانتان بێت'}</div>` : ''}
        <div>${R.state.settings?.receiptFooterEn || 'Thank You! Complimentary Kurdish Samovar Tea Included'}</div>
        ${(R.state.settings?.showWifiOnReceipt && R.state.settings?.wifiSsid) ? `<div style="margin-top:4px;font-size:9px;">Wi-Fi: <strong>${R.state.settings.wifiSsid}</strong> | Pass: <strong>${R.state.settings.wifiPass || ''}</strong></div>` : ''}
      </div>
    `;
    openModal('print-modal');
  }

  // =========================================================================
  // VIEW 3: KITCHEN DISPLAY & STATION PRINT MODE (KDS)
  // =========================================================================
  R.renderKdsView = function () {
    const selectedStation = document.getElementById('kds-station-select').value;
    const activeJobs = R.state.printQueue.filter(
      (j) => j.type === 'KOT' && j.status !== 'ready' && j.status !== 'archived' && (selectedStation === 'all' || j.station === selectedStation)
    );

    const grid = document.getElementById('kds-tickets-grid');
    if (!activeJobs.length) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl border border-dashed border-[#D6C7B8] p-12 text-center text-[#8C7568]">
          <p class="font-bold text-base">All clear! No pending tickets for this station.</p>
          <p class="text-xs mt-1">New tickets from Waiter Tablets or Cashier POS will appear here instantly with an audio chime.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = activeJobs
      .map((job) => {
        const mins = Math.floor((Date.now() - new Date(job.createdAt).getTime()) / 60000);
        const isLate = mins >= 15;
        const headerBg = isLate ? 'bg-brick-700' : job.status === 'preparing' ? 'bg-gold-600' : 'bg-charcoal';

        return `
          <div class="bg-white rounded-2xl shadow-md border-2 ${isLate ? 'border-brick-700' : 'border-[#E4D9CD]'} overflow-hidden flex flex-col justify-between">
            <div>
              <div class="${headerBg} text-white px-4 py-3 flex justify-between items-center">
                <div>
                  <div class="font-extrabold text-base">${job.tableLabel}</div>
                  <div class="text-[11px] opacity-90">${R.stationLabel(job.station)} • Waiter: ${job.waiterName}</div>
                </div>
                <div class="text-end">
                  <div class="text-sm font-mono font-extrabold ${isLate ? 'animate-pulse' : ''}">${mins}m</div>
                  <div class="text-[10px] opacity-80">${new Date(job.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                </div>
              </div>
              <div class="p-4 space-y-2.5">
                ${(job.items || [])
                  .map(
                    (it) => `
                  <div class="pb-2 border-b border-[#F0E6DC]">
                    <div class="flex items-start justify-between">
                      <span class="font-extrabold text-base text-maroon-700">${it.qty}x ${R.itemName(it)}</span>
                    </div>
                    ${it.modifiers?.length ? `<div class="text-xs font-bold text-gold-700 mt-0.5">★ ${it.modifiers.join(' • ')}</div>` : ''}
                    ${it.note ? `<div class="text-xs italic text-brick-700 mt-0.5">Note: ${it.note}</div>` : ''}
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>

            <div class="p-3 bg-cream border-t border-[#E4D9CD] flex gap-2">
              ${job.status === 'pending'
                ? `<button onclick="updateKdsStatus('${job.id}', 'preparing')" class="flex-1 py-2.5 rounded-xl bg-gold-600 hover:bg-gold-700 text-white font-bold text-xs shadow">${R.tr('Start Preparing')}</button>`
                : `<button onclick="updateKdsStatus('${job.id}', 'ready')" class="flex-1 py-2.5 rounded-xl bg-sage-700 hover:bg-sage-800 text-white font-bold text-xs shadow">${R.tr('Ready for Pickup')}</button>`
              }
              <button onclick="reprintKotById('${job.id}')" class="px-3 py-2.5 rounded-xl bg-white border border-[#D6C7B8] hover:bg-oak-50 text-charcoal font-bold text-xs flex items-center gap-1">
                <i data-lucide="printer" class="w-3.5 h-3.5"></i> KOT
              </button>
            </div>
          </div>
        `;
      })
      .join('');
    if (window.lucide) lucide.createIcons();
  };

  window.updateKdsStatus = async (jobId, newStatus) => {
    const job = R.state.printQueue.find((j) => j.id === jobId);
    if (!job) return;
    job.status = newStatus;
    await R.saveDoc('print_queue', job.id, job);

    if (newStatus === 'ready' && job.orderRef) {
      const tb = R.state.tables.find((t) => t.id === job.orderRef);
      if (tb && tb.status === 'occupied') {
        tb.status = 'food_ready';
        await R.saveDoc('tables', tb.id, tb);
      }
      R.showToast(`${job.tableLabel} marked READY — Waiter Tablet alerted!`);
    }
    R.renderCurrentContext();
  };

  window.reprintKotById = (jobId) => {
    const job = R.state.printQueue.find((j) => j.id === jobId);
    if (job) R.previewAndPrintKOT(job, false);
  };

  // =========================================================================
  // PRINT QUEUE MONITOR & MENU MANAGER
  // =========================================================================
  window.openPrintQueueModal = () => {
    const list = document.getElementById('print-queue-list');
    document.getElementById('queue-summary-text').textContent = `${R.state.printQueue.length} Total Station Print Jobs`;

    if (!R.state.printQueue.length) {
      list.innerHTML = `<p class="text-center text-xs text-[#8C7568] py-8">No split KOT print jobs in queue yet.</p>`;
    } else {
      list.innerHTML = R.state.printQueue
        .map(
          (j) => `
        <div class="p-3.5 rounded-xl border border-[#E4D9CD] bg-cream flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${R.STATION_META[j.station]?.badge || 'bg-oak-50'}">${R.stationLabel(j.station)}</span>
              <span class="font-extrabold text-sm text-charcoal">${j.tableLabel}</span>
              <span class="text-[11px] font-mono text-[#6E5A4F]">${j.printerIp}:${j.printerPort}</span>
              <span class="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-white border border-[#D6C7B8]">${j.status}</span>
            </div>
            <div class="text-xs text-[#5C473B] mt-1.5 font-medium">
              ${(j.items || []).map((i) => `${i.qty}x ${R.itemName(i)}`).join(' • ')}
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="reprintKotById('${j.id}')" class="px-3 py-1.5 rounded-lg bg-maroon-600 hover:bg-maroon-700 text-white text-xs font-bold flex items-center gap-1">
              <i data-lucide="printer" class="w-3.5 h-3.5"></i> Print / Preview
            </button>
            <button onclick="deletePrintJob('${j.id}')" class="p-1.5 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
          </div>
        </div>
      `
        )
        .join('');
    }
    openModal('print-queue-modal');
  };

  window.deletePrintJob = async (id) => {
    R.state.printQueue = R.state.printQueue.filter((j) => j.id !== id);
    await R.removeDoc('print_queue', id);
    openPrintQueueModal();
    R.updateGlobalCounters();
  };

  R.renderMenuManager = function () {
    document.getElementById('menu-table-body').innerHTML = R.state.menu
      .map((m) => {
        const cogs = Math.round(R.calcRecipeCost(m.recipe));
        const margin = m.price > 0 ? (((m.price - cogs) / m.price) * 100).toFixed(0) : 0;
        const bom = (m.recipe || [])
          .map((r) => {
            const inv = R.state.inventory.find((i) => i.id === r.invId);
            return inv ? `${r.qty}${inv.unit} ${inv.nameEn}` : '';
          })
          .filter(Boolean)
          .join(', ') || '—';

        return `
          <tr class="hover:bg-cream/60">
            <td class="px-4 py-3"><div class="font-bold text-charcoal">${m.nameEn}</div><div class="text-xs text-[#6E5A4F]">${m.nameKu}</div></td>
            <td class="px-4 py-3"><span class="px-2 py-0.5 rounded-full text-xs font-bold ${R.STATION_META[m.station]?.badge || ''}">${R.stationLabel(m.station)}</span></td>
            <td class="px-4 py-3 text-xs text-[#5C473B] max-w-xs">${bom}</td>
            <td class="px-4 py-3 text-end font-bold">${R.formatIQD(m.price)}</td>
            <td class="px-4 py-3 text-end text-[#6E5A4F]">${R.formatIQD(cogs)}</td>
            <td class="px-4 py-3 text-center font-bold text-sage-700">${margin}%</td>
            <td class="px-4 py-3 text-center">
              <button onclick="editMenuDish('${m.id}')" class="px-2.5 py-1 rounded-lg bg-oak-50 hover:bg-maroon-100 text-xs font-bold text-charcoal">Edit</button>
            </td>
          </tr>
        `;
      })
      .join('');
  };

  window.editMenuDish = (id) => {
    const m = R.state.menu.find((x) => x.id === id);
    if (!m) return;
    document.getElementById('m-edit-id').value = m.id;
    document.getElementById('m-name-en').value = m.nameEn;
    document.getElementById('m-name-ku').value = m.nameKu;
    document.getElementById('m-cat').value = m.category;
    document.getElementById('m-station').value = m.station;
    document.getElementById('m-price').value = m.price;
    openModal('menu-modal');
  };

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  R.initPosKdsEvents = function () {
    document.getElementById('waiter-tab-floor').addEventListener('click', () => setWaiterSubTab('floor'));
    document.getElementById('waiter-tab-menu').addEventListener('click', () => {
      if (!waiterSelectedTableId) return R.showToast('Please tap a table on the Floor Plan first.', 'warning');
      setWaiterSubTab('menu');
    });

    document.getElementById('mod-qty-minus').addEventListener('click', () => {
      activeModQty = Math.max(1, activeModQty - 1);
      document.getElementById('mod-qty-val').textContent = activeModQty;
    });
    document.getElementById('mod-qty-plus').addEventListener('click', () => {
      activeModQty += 1;
      document.getElementById('mod-qty-val').textContent = activeModQty;
    });
    document.getElementById('mod-add-confirm-btn').addEventListener('click', () => {
      if (!activeModDish) return;
      const mods = R.QUICK_MODIFIERS.filter((m) => activeModSelected.has(m.id)).map((m) => `${m.en}/${m.ku}`);
      const note = document.getElementById('mod-custom-note').value.trim();
      waiterDraftItems.push({
        menuId: activeModDish.id,
        nameEn: activeModDish.nameEn,
        nameKu: activeModDish.nameKu,
        station: activeModDish.station,
        price: activeModDish.price,
        qty: activeModQty,
        modifiers: mods,
        note
      });
      closeModal('modifier-modal');
      renderWaiterMenuAndDrawer();
    });

    document.getElementById('waiter-send-kitchen-btn').addEventListener('click', async () => {
      const tb = R.state.tables.find((x) => x.id === waiterSelectedTableId);
      if (!tb) return;
      if (!waiterDraftItems.length) return R.showToast('Add at least one new item before sending to kitchen.', 'warning');

      const itemsToSend = structuredClone(waiterDraftItems);
      tb.items = [...(tb.items || []), ...itemsToSend];
      tb.status = 'occupied';
      tb.waiterName = R.state.currentUser.name;
      tb.updatedAt = new Date().toISOString();
      waiterDraftItems = [];

      await R.saveDoc('tables', tb.id, tb);
      const jobs = await R.dispatchOrderToStations(itemsToSend, `${tb.nameEn} (${tb.nameKu})`, R.state.currentUser.name, tb.id);
      R.renderCurrentContext();
      R.showToast(`Order sent! Split into ${jobs.length} station KOT ticket(s).`);
    });

    document.getElementById('waiter-request-bill-btn').addEventListener('click', async () => {
      const tb = R.state.tables.find((x) => x.id === waiterSelectedTableId);
      if (!tb || !(tb.items || []).length) return R.showToast('No active items on this table to bill.', 'warning');
      tb.status = 'bill_requested';
      tb.updatedAt = new Date().toISOString();
      await R.saveDoc('tables', tb.id, tb);
      R.renderCurrentContext();
      R.showToast(`Bill requested for ${tb.nameEn} — Cashier alerted!`, 'warning');
    });

    document.getElementById('pos-new-takeaway-btn').addEventListener('click', () => {
      posMode = 'takeaway';
      posSelectedTableId = null;
      posDiscountPct = 0;
      document.getElementById('pos-discount-input').value = 0;
      document.getElementById('pos-delivery-platform').classList.add('hidden');
      R.renderPosView();
    });

    document.getElementById('pos-new-delivery-btn').addEventListener('click', () => {
      posMode = 'delivery';
      posSelectedTableId = null;
      posDiscountPct = 0;
      document.getElementById('pos-discount-input').value = 0;
      document.getElementById('pos-delivery-platform').classList.remove('hidden');
      R.renderPosView();
    });

    document.getElementById('pos-apply-disc-btn').addEventListener('click', async () => {
      const requested = Math.min(100, Math.max(0, Number(document.getElementById('pos-discount-input').value) || 0));
      const maxDisc = Number(R.state.settings?.maxCashierDiscountPct ?? 10);
      if (requested > maxDisc && !R.state.currentUser.perms?.can_discount) {
        const ok = await R.requireManagerPin(`Discounts above ${maxDisc}% (${requested}%) require 6-digit Manager/Owner PIN.`);
        if (!ok) {
          document.getElementById('pos-discount-input').value = posDiscountPct;
          return;
        }
      }
      posDiscountPct = requested;
      renderPosCart();
      R.showToast(`Discount set to ${posDiscountPct}%`);
    });

    document.getElementById('pos-clear-btn').addEventListener('click', () => {
      if (posMode !== 'table') {
        posWalkinItems = [];
        posDiscountPct = 0;
        document.getElementById('pos-discount-input').value = 0;
        renderPosCart();
      }
    });

    document.getElementById('pos-search').addEventListener('input', () => R.renderPosView());

    document.getElementById('pos-send-kot-btn').addEventListener('click', async () => {
      const items = getActivePosItems();
      if (!items.length) return R.showToast('Add items first.', 'warning');
      const label = posMode === 'table' ? document.getElementById('pos-active-title').textContent : `${posMode.toUpperCase()} Counter`;
      const jobs = await R.dispatchOrderToStations(items, label, R.state.currentUser.name, `POS-${Date.now()}`);
      R.showToast(`Sent ${jobs.length} split KOT job(s) to station printers!`);
      openPrintQueueModal();
    });

    document.getElementById('pos-settle-print-btn').addEventListener('click', async () => {
      const items = structuredClone(getActivePosItems());
      if (!items.length) return R.showToast('Cart is empty.', 'warning');

      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      const discAmt = Math.round(subtotal * (posDiscountPct / 100));
      const total = Math.max(0, subtotal - discAmt);
      const paymentMethod = document.getElementById('pos-payment-method').value;
      const orderId = `ORD-${String(Date.now()).slice(-5)}`;

      const cogs = Math.round(
        items.reduce((s, i) => {
          const d = R.state.menu.find((m) => m.id === i.menuId);
          return s + (d ? R.calcRecipeCost(d.recipe) * i.qty : 0);
        }, 0)
      );

      let label = 'Walk-In Takeaway';
      if (posMode === 'table' && posSelectedTableId) {
        const tb = R.state.tables.find((x) => x.id === posSelectedTableId);
        label = tb ? tb.nameEn : 'Table';
        if (tb) {
          tb.status = 'available';
          tb.items = [];
          tb.waiterName = '';
          tb.discountPct = 0;
          await R.saveDoc('tables', tb.id, tb);
        }
        posSelectedTableId = null;
        posMode = 'takeaway';
      } else {
        label = posMode === 'delivery' ? document.getElementById('pos-delivery-platform').value : 'Walk-In Takeaway';
        await R.dispatchOrderToStations(items, label, R.state.currentUser.name, orderId);
        posWalkinItems = [];
      }

      const orderDoc = {
        id: orderId,
        timestamp: new Date().toISOString(),
        channel: label,
        cashierName: R.state.currentUser.name,
        paymentMethod,
        subtotal,
        discountPct: posDiscountPct,
        discountAmt: discAmt,
        total,
        cogs,
        status: 'completed',
        excluded: false,
        items
      };

      R.state.orders.unshift(orderDoc);
      await R.saveDoc('orders', orderDoc.id, orderDoc);

      posDiscountPct = 0;
      document.getElementById('pos-discount-input').value = 0;
      R.renderCurrentContext();
      previewCustomerReceipt(orderDoc);
      R.showToast(`Order ${orderId} settled (${R.formatIQD(total)})!`);
    });

    document.getElementById('kds-station-select').addEventListener('change', () => R.renderKdsView());
    document.getElementById('kds-test-chime-btn').addEventListener('click', () => {
      R.playKdsChime();
      R.showToast('KDS Audio Chime tested!');
    });

    document.getElementById('header-print-queue-btn').addEventListener('click', () => openPrintQueueModal());
    document.getElementById('clear-printed-jobs-btn').addEventListener('click', async () => {
      const toRemove = R.state.printQueue.filter((j) => j.status === 'ready' || j.status === 'failed');
      for (const j of toRemove) await R.removeDoc('print_queue', j.id);
      R.state.printQueue = R.state.printQueue.filter((j) => j.status !== 'ready' && j.status !== 'failed');
      openPrintQueueModal();
      R.updateGlobalCounters();
      R.showToast('Cleared completed/failed jobs.');
    });

    document.getElementById('open-add-menu-btn').addEventListener('click', () => {
      document.getElementById('m-edit-id').value = '';
      document.getElementById('menu-form').reset();
      openModal('menu-modal');
    });

    document.getElementById('menu-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('m-edit-id').value;
      const existing = R.state.menu.find((x) => x.id === editId);
      const dish = {
        id: editId || `m-${Date.now()}`,
        nameEn: document.getElementById('m-name-en').value.trim(),
        nameKu: document.getElementById('m-name-ku').value.trim(),
        category: document.getElementById('m-cat').value,
        station: document.getElementById('m-station').value,
        price: Number(document.getElementById('m-price').value) || 0,
        recipe: existing ? existing.recipe : []
      };
      if (existing) Object.assign(existing, dish);
      else R.state.menu.push(dish);
      await R.saveDoc('menu', dish.id, dish);
      closeModal('menu-modal');
      R.renderCurrentContext();
      R.showToast('Menu dish saved!');
    });
  };
})(window.Rebwar);
