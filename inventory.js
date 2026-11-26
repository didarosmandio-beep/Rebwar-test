/* =========================================================================
   js/inventory.js — Step 3: Full Inventory, FIFO Batch Dating, Suppliers,
   Food & Non-Food Categorization, Costing, Meat Yield & Stock Audit
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  const invUi = {
    activeTab: 'stock', // 'stock' | 'fifo' | 'suppliers' | 'waste'
    typeFilter: 'all',  // 'all' | 'food' | 'non-food' | 'low' | 'expiring'
    categoryFilter: 'All',
    supplierFilter: 'All',
    searchQuery: '',
    fifoFilter: 'active', // 'active' | 'urgent' | 'all'
    fifoItemFilter: 'all'
  };

  function daysUntil(dateStr) {
    if (!dateStr) return 9999;
    const today = new Date(R.TODAY_STR);
    const target = new Date(dateStr);
    return Math.ceil((target - today) / 86400000);
  }

  function batchCountdownBadge(expiryDate) {
    if (!expiryDate) return { label: 'No Expiry', cls: 'bg-oak-50 text-[#5C473B] border border-[#D6C7B8]', urgent: false, expired: false };
    const diff = daysUntil(expiryDate);
    if (diff < 0) return { label: `EXPIRED (${Math.abs(diff)}d ago)`, cls: 'bg-brick-700 text-white', urgent: true, expired: true };
    if (diff === 0) return { label: 'USE TODAY (0d)', cls: 'bg-brick-100 text-brick-700 border border-brick-200 animate-pulse', urgent: true, expired: false };
    if (diff <= 2) return { label: `URGENT • ${diff}d left`, cls: 'bg-gold-100 text-gold-700 border border-gold-400/60', urgent: true, expired: false };
    if (diff <= 7) return { label: `${diff}d left`, cls: 'bg-sage-50 text-sage-700 border border-sage-200', urgent: false, expired: false };
    return { label: `Fresh (${diff}d)`, cls: 'bg-sage-100 text-sage-800 border border-sage-200', urgent: false, expired: false };
  }

  window.setInvTab = function (tab) {
    invUi.activeTab = tab;
    R.renderInventoryView();
  };

  window.setInvTypeFilter = function (tf) {
    invUi.typeFilter = tf;
    R.renderInventoryView();
  };

  window.setFifoFilter = function (ff) {
    invUi.fifoFilter = ff;
    renderFifoTab();
  };

  window.inspectItemFifo = function (invId) {
    invUi.activeTab = 'fifo';
    invUi.fifoItemFilter = invId;
    invUi.fifoFilter = 'active';
    R.renderInventoryView();
  };

  // =========================================================================
  // MAIN RENDER ENTRYPOINT
  // =========================================================================
  R.renderInventoryView = function () {
    const items = R.state.inventory || [];
    const batches = R.state.batches || [];
    const suppliers = R.state.suppliers || [];
    const wasteLogs = R.state.wasteLogs || [];

    // 1. Update Top KPI Cards
    let foodVal = 0;
    let nonFoodVal = 0;
    let lowCount = 0;
    let reorderEstimate = 0;

    items.forEach((inv) => {
      const val = inv.qty * inv.unitCost;
      if (inv.type === 'non-food') nonFoodVal += val;
      else foodVal += val;
      if (inv.qty <= inv.min) {
        lowCount++;
        const par = inv.parLevel || inv.min * 3;
        reorderEstimate += Math.max(0, par - inv.qty) * inv.unitCost;
      }
    });

    const urgentBatches = batches.filter((b) => b.remainingQty > 0 && daysUntil(b.expiryDate) <= 2);
    const wasteLoss = wasteLogs.reduce((s, w) => s + (w.loss || 0), 0);
    const supplierDue = suppliers.reduce((s, sup) => s + (sup.balanceDue || 0), 0);

    document.getElementById('inv-kpi-val').textContent = R.formatIQD(foodVal + nonFoodVal);
    document.getElementById('inv-kpi-split').textContent = `Food: ${R.formatIQD(foodVal)} • Non-Food: ${R.formatIQD(nonFoodVal)}`;
    document.getElementById('inv-kpi-low').textContent = lowCount;
    document.getElementById('inv-kpi-reorder').textContent = lowCount > 0 ? `Est. Reorder: ${R.formatIQD(reorderEstimate)}` : 'All stock above par';
    document.getElementById('inv-kpi-fifo').textContent = urgentBatches.length;
    document.getElementById('inv-kpi-waste').textContent = R.formatIQD(wasteLoss);
    document.getElementById('inv-kpi-sup-due').textContent = R.formatIQD(supplierDue);
    document.getElementById('inv-kpi-sup-count').textContent = `${suppliers.length} Active Suppliers`;

    // 2. Toggle Sub-Tab Buttons & Panels
    const tabs = ['stock', 'fifo', 'suppliers', 'waste'];
    tabs.forEach((t) => {
      const btn = document.getElementById(`inv-tab-btn-${t}`);
      const panel = document.getElementById(`inv-panel-${t}`);
      if (btn) {
        btn.className = invUi.activeTab === t
          ? 'px-3.5 py-2 rounded-xl text-xs font-extrabold bg-maroon-600 text-white shadow-sm flex items-center gap-1.5 transition whitespace-nowrap'
          : 'px-3.5 py-2 rounded-xl text-xs font-bold text-[#5C473B] hover:bg-oak-100 flex items-center gap-1.5 transition whitespace-nowrap';
      }
      if (panel) panel.classList.toggle('hidden', invUi.activeTab !== t);
    });

    // Badge count on FIFO tab
    const fifoBadge = document.getElementById('inv-tab-fifo-badge');
    if (fifoBadge) {
      fifoBadge.textContent = urgentBatches.length;
      fifoBadge.classList.toggle('hidden', urgentBatches.length === 0);
    }

    // 3. Render Active Sub-Tab
    if (invUi.activeTab === 'stock') renderStockCatalogTab();
    if (invUi.activeTab === 'fifo') renderFifoTab();
    if (invUi.activeTab === 'suppliers') renderSuppliersTab();
    if (invUi.activeTab === 'waste') renderWasteAndAuditTab();

    if (window.lucide) lucide.createIcons();
  };

  // =========================================================================
  // SUB-TAB 1: STOCK & CATALOG (FOOD & NON-FOOD + COSTING)
  // =========================================================================
  function renderStockCatalogTab() {
    const items = R.state.inventory || [];

    // Populate Category & Supplier Filter Dropdowns
    const catSel = document.getElementById('inv-cat-filter');
    const allCats = [...new Set(items.map((i) => i.category).filter(Boolean))].sort();
    catSel.innerHTML = `<option value="All">All Categories</option>` +
      allCats.map((c) => `<option value="${c}" ${invUi.categoryFilter === c ? 'selected' : ''}>${c}</option>`).join('');

    const supSel = document.getElementById('inv-sup-filter');
    const allSups = [...new Set([...(R.state.suppliers || []).map((s) => s.name), ...items.map((i) => i.supplier).filter(Boolean)])].sort();
    supSel.innerHTML = `<option value="All">All Suppliers</option>` +
      allSups.map((s) => `<option value="${s}" ${invUi.supplierFilter === s ? 'selected' : ''}>${s}</option>`).join('');

    // Style quick type filter pills
    ['all', 'food', 'non-food', 'low', 'expiring'].forEach((tf) => {
      const btn = document.getElementById(`inv-pill-${tf}`);
      if (!btn) return;
      btn.className = invUi.typeFilter === tf
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-charcoal text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const q = invUi.searchQuery.trim().toLowerCase();
    const filtered = items.filter((inv) => {
      const badge = R.getStockFifoBadge(inv);
      if (invUi.typeFilter === 'food' && inv.type !== 'food') return false;
      if (invUi.typeFilter === 'non-food' && inv.type !== 'non-food') return false;
      if (invUi.typeFilter === 'low' && !badge.low) return false;
      if (invUi.typeFilter === 'expiring' && !badge.expiring) return false;
      if (invUi.categoryFilter !== 'All' && inv.category !== invUi.categoryFilter) return false;
      if (invUi.supplierFilter !== 'All' && inv.supplier !== invUi.supplierFilter) return false;
      if (q) {
        const hay = `${inv.sku || ''} ${inv.nameEn} ${inv.nameKu} ${inv.category} ${inv.supplier || ''} ${inv.storageZone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const tbody = document.getElementById('inv-table-body');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-10 text-center text-[#8C7568] font-semibold">No inventory items match the selected filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((inv) => {
        const badge = R.getStockFifoBadge(inv);
        const totalVal = inv.qty * inv.unitCost;
        const activeBatchCount = (R.state.batches || []).filter((b) => b.invId === inv.id && b.remainingQty > 0).length;
        const par = inv.parLevel || inv.min * 3;
        const fillPct = Math.min(100, Math.round((inv.qty / Math.max(1, par)) * 100));
        const barColor = inv.qty <= inv.min ? 'bg-brick-700' : fillPct < 50 ? 'bg-gold-500' : 'bg-sage-600';

        return `
          <tr class="hover:bg-cream/70 transition">
            <td class="px-3.5 py-3">
              <div class="flex items-center gap-1.5">
                <span class="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-oak-50 text-maroon-700 border border-[#D6C7B8]">${inv.sku || inv.id.toUpperCase()}</span>
                <span class="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded ${inv.type === 'food' ? 'bg-sage-50 text-sage-700 border border-sage-200' : 'bg-gray-100 text-gray-700 border border-gray-200'}">${inv.type === 'food' ? 'Food' : 'Non-Food'}</span>
              </div>
              <div class="font-bold text-charcoal mt-1">${inv.nameEn}</div>
              <div class="text-[11px] text-[#6E5A4F]">${inv.nameKu || ''} • <span class="italic">${inv.storageZone || 'Main Store'}</span></div>
            </td>
            <td class="px-3.5 py-3">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-oak-50 text-[#5C473B] border border-[#D6C7B8]">${R.tr(inv.category || 'Food')}</span>
              <div class="text-[11px] text-[#6E5A4F] mt-1">${inv.supplier || 'Direct'}</div>
            </td>
            <td class="px-3.5 py-3 text-end">
              <div class="font-extrabold text-charcoal">${inv.qty.toLocaleString('en-US')} <span class="text-xs font-semibold text-[#6E5A4F]">${inv.unit}</span></div>
              <div class="w-24 ms-auto h-1.5 bg-oak-100 rounded-full overflow-hidden mt-1">
                <div class="h-full ${barColor}" style="width:${fillPct}%"></div>
              </div>
              <div class="text-[10px] text-[#6E5A4F] mt-0.5">Min: ${inv.min.toLocaleString('en-US')} / Par: ${par.toLocaleString('en-US')}</div>
            </td>
            <td class="px-3.5 py-3 text-center">
              ${inv.type === 'food'
                ? `<div class="font-mono text-xs font-bold text-charcoal">${inv.expiryDate || 'Unstamped'}</div>
                   <button onclick="inspectItemFifo('${inv.id}')" class="text-[10px] font-extrabold text-maroon-700 hover:underline mt-0.5">${activeBatchCount} FIFO Batch${activeBatchCount === 1 ? '' : 'es'}</button>`
                : `<span class="text-[11px] text-[#8C7568] font-medium">N/A (Non-Food)</span>`
              }
            </td>
            <td class="px-3.5 py-3 text-end">
              <div class="font-bold text-charcoal">${Number(inv.unitCost).toLocaleString('en-US')} <span class="text-[10px] text-[#6E5A4F]">IQD/${inv.unit}</span></div>
              <div class="text-[10px] text-[#6E5A4F]">Last: ${Number(inv.lastPurchaseCost ?? inv.unitCost).toLocaleString('en-US')}</div>
            </td>
            <td class="px-3.5 py-3 text-end font-extrabold text-sage-700">${R.formatIQD(totalVal)}</td>
            <td class="px-3.5 py-3 text-center">
              <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${badge.cls}">${R.tr(badge.label)}</span>
            </td>
            <td class="px-3.5 py-3 text-center">
              <div class="flex items-center justify-center gap-1">
                <button onclick="openRestock('${inv.id}')" title="Stock-In Delivery" class="px-2 py-1 rounded-lg bg-sage-700 hover:bg-sage-800 text-white text-[11px] font-bold">+ In</button>
                <button onclick="openEditItemModal('${inv.id}')" title="Edit Item & Pricing" class="px-2 py-1 rounded-lg bg-oak-50 hover:bg-oak-200 text-charcoal border border-[#D6C7B8] text-[11px] font-bold">${R.tr('Edit')}</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  // =========================================================================
  // SUB-TAB 2: FIFO BATCH TRACKER (FOOD DATE STAMPS)
  // =========================================================================
  function renderFifoTab() {
    const foodItems = (R.state.inventory || []).filter((i) => i.type === 'food');
    const itemSel = document.getElementById('fifo-item-filter');
    itemSel.innerHTML = `<option value="all">All Food Items (FIFO Priority Order)</option>` +
      foodItems.map((i) => `<option value="${i.id}" ${invUi.fifoItemFilter === i.id ? 'selected' : ''}>${i.nameEn} (${i.sku})</option>`).join('');

    ['active', 'urgent', 'all'].forEach((ff) => {
      const btn = document.getElementById(`fifo-pill-${ff}`);
      if (!btn) return;
      btn.className = invUi.fifoFilter === ff
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-maroon-600 text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const sorted = [...(R.state.batches || [])]
      .filter((b) => {
        if (invUi.fifoItemFilter !== 'all' && b.invId !== invUi.fifoItemFilter) return false;
        if (invUi.fifoFilter === 'active' && b.remainingQty <= 0) return false;
        if (invUi.fifoFilter === 'urgent' && (b.remainingQty <= 0 || daysUntil(b.expiryDate) > 2)) return false;
        return true;
      })
      .sort((a, b) => {
        const expCmp = (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31');
        return expCmp !== 0 ? expCmp : (a.receivedDate || '').localeCompare(b.receivedDate || '');
      });

    const tbody = document.getElementById('fifo-table-body');
    if (!sorted.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-10 text-center text-[#8C7568] font-semibold">No food batches match this FIFO filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = sorted
      .map((b, idx) => {
        const inv = R.state.inventory.find((i) => i.id === b.invId);
        const unit = inv ? inv.unit : 'g';
        const cd = batchCountdownBadge(b.expiryDate);
        const isFirstToUse = idx === 0 && b.remainingQty > 0 && !cd.expired;

        return `
          <tr class="${cd.expired && b.remainingQty > 0 ? 'bg-brick-100/35' : 'hover:bg-cream/70'} transition">
            <td class="px-3.5 py-2.5 text-center">
              ${b.remainingQty > 0
                ? `<span class="inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-extrabold ${isFirstToUse ? 'bg-maroon-600 text-white' : 'bg-oak-100 text-charcoal'}">${idx + 1}</span>`
                : `<span class="text-[10px] text-[#8C7568] font-bold">DONE</span>`
              }
            </td>
            <td class="px-3.5 py-2.5">
              <div class="font-mono text-xs font-extrabold text-maroon-700">${b.lotCode}</div>
              <div class="text-[10px] text-[#6E5A4F]">Inv: ${b.invoiceNo || '—'}</div>
            </td>
            <td class="px-3.5 py-2.5">
              <div class="font-bold text-charcoal">${inv ? inv.nameEn : b.invId}</div>
              <div class="text-[11px] text-[#6E5A4F]">${inv ? inv.storageZone : 'Chiller'} • ${b.supplier || 'Direct'}</div>
            </td>
            <td class="px-3.5 py-2.5 text-center font-mono text-xs text-[#5C473B]">${b.receivedDate}</td>
            <td class="px-3.5 py-2.5 text-center font-mono text-xs font-extrabold text-charcoal">${b.expiryDate}</td>
            <td class="px-3.5 py-2.5 text-center">
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap ${cd.cls}">${cd.label}</span>
            </td>
            <td class="px-3.5 py-2.5 text-end">
              <div class="font-extrabold text-charcoal">${b.remainingQty.toLocaleString('en-US')} / ${b.initialQty.toLocaleString('en-US')} ${unit}</div>
            </td>
            <td class="px-3.5 py-2.5 text-end font-bold text-sage-700">${R.formatIQD(b.remainingQty * b.unitCost)}</td>
            <td class="px-3.5 py-2.5 text-center">
              ${b.remainingQty > 0 ? `
                <div class="flex items-center justify-center gap-1">
                  <button onclick="openFifoConsumeModal('${b.id}')" class="px-2 py-1 rounded-lg bg-sage-700 hover:bg-sage-800 text-white text-[10px] font-bold">${R.tr('Use FIFO')}</button>
                  <button onclick="writeOffExpiredBatch('${b.id}')" class="px-2 py-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700 text-[10px] font-bold">${R.tr('Write-Off')}</button>
                </div>
              ` : `<span class="text-[10px] text-[#8C7568] font-bold">Depleted</span>`}
            </td>
          </tr>
        `;
      })
      .join('');
  }

  window.openFifoConsumeModal = function (batchId) {
    const b = (R.state.batches || []).find((x) => x.id === batchId);
    if (!b) return;
    const inv = R.state.inventory.find((i) => i.id === b.invId);
    document.getElementById('fc-batch-id').value = b.id;
    document.getElementById('fc-batch-info').textContent = `${b.lotCode} — ${inv ? inv.nameEn : b.invId} (Available: ${b.remainingQty.toLocaleString('en-US')} ${inv ? inv.unit : ''} • Exp: ${b.expiryDate})`;
    document.getElementById('fc-qty').max = b.remainingQty;
    document.getElementById('fc-qty').value = Math.min(b.remainingQty, 1000);
    document.getElementById('fc-note').value = 'Kitchen Prep / Grill Line Issue';
    openModal('fifo-consume-modal');
  };

  window.writeOffExpiredBatch = async function (batchId) {
    const b = (R.state.batches || []).find((x) => x.id === batchId);
    if (!b || b.remainingQty <= 0) return;
    const inv = R.state.inventory.find((i) => i.id === b.invId);
    const lostQty = b.remainingQty;
    const lossVal = Math.round(lostQty * b.unitCost);

    b.remainingQty = 0;
    if (inv) {
      inv.qty = Math.max(0, Math.round(inv.qty - lostQty));
      R.syncItemFifoExpiry(inv);
      await R.saveDoc('inventory', inv.id, inv);
    }

    const wasteLog = {
      id: `WST-${Date.now()}`,
      timestamp: new Date().toISOString(),
      invId: b.invId,
      nameEn: inv ? inv.nameEn : b.invId,
      unit: inv ? inv.unit : 'g',
      qty: lostQty,
      reason: `FIFO Write-Off (${b.lotCode} • Exp ${b.expiryDate})`,
      loss: lossVal
    };
    R.state.wasteLogs.unshift(wasteLog);

    R.state.stockMovements.unshift({
      id: `MOV-${Date.now()}`,
      timestamp: new Date().toISOString(),
      invId: b.invId,
      itemName: inv ? inv.nameEn : b.invId,
      type: 'waste',
      qty: -lostQty,
      unit: inv ? inv.unit : 'g',
      totalCost: lossVal,
      supplier: b.supplier || 'Internal',
      ref: b.lotCode,
      note: `FIFO Batch Expired / Write-Off (Exp ${b.expiryDate})`
    });

    await R.saveDoc('waste_logs', wasteLog.id, wasteLog);
    R.renderCurrentContext();
    R.showToast(`Batch ${b.lotCode} written off (-${R.formatIQD(lossVal)})`, 'warning');
  };

  // =========================================================================
  // SUB-TAB 3: SUPPLIERS DIRECTORY & DELIVERIES
  // =========================================================================
  function renderSuppliersTab() {
    const suppliers = R.state.suppliers || [];
    const grid = document.getElementById('suppliers-cards-grid');

    grid.innerHTML = suppliers
      .map((s) => {
        const linkedItems = R.state.inventory.filter((i) => i.supplier === s.name);
        return `
          <div class="bg-white rounded-2xl border border-[#E4D9CD] shadow-sm p-4 flex flex-col justify-between gap-3">
            <div class="space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded bg-oak-50 text-maroon-700 border border-[#D6C7B8]">${s.code}</span>
                  <h4 class="font-extrabold text-base text-charcoal mt-1">${s.name}</h4>
                  <p class="text-xs text-[#6E5A4F]">${s.contact} • <span class="font-mono font-bold text-charcoal">${s.phone}</span></p>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sage-50 text-sage-700 border border-sage-200 whitespace-nowrap">${s.paymentTerms}</span>
              </div>

              <div class="text-xs text-[#5C473B] bg-cream rounded-xl p-2.5 border border-[#EAE0D5] space-y-1">
                <div class="flex justify-between"><span>Category:</span><strong class="text-charcoal">${s.category}</strong></div>
                <div class="flex justify-between"><span>Address:</span><span class="text-end">${s.address || 'Sulaymaniyah'}</span></div>
                <div class="flex justify-between"><span>Lead Time:</span><strong>${s.leadTimeDays || 1} day(s)</strong></div>
                <div class="flex justify-between"><span>Catalog Items:</span><strong>${linkedItems.length} items</strong></div>
              </div>

              ${s.notes ? `<p class="text-[11px] text-[#6E5A4F] italic">"${s.notes}"</p>` : ''}
            </div>

            <div class="pt-3 border-t border-[#F0E6DC] space-y-2.5">
              <div class="grid grid-cols-2 gap-2 text-center">
                <div class="p-2 rounded-xl bg-sage-50 border border-sage-200">
                  <span class="block text-[10px] font-bold uppercase text-sage-700">Total Purchases</span>
                  <span class="text-xs font-extrabold text-sage-800">${R.formatIQD(s.totalSpend || 0)}</span>
                </div>
                <div class="p-2 rounded-xl ${(s.balanceDue || 0) > 0 ? 'bg-brick-100/60 border border-brick-200' : 'bg-cream border border-[#E4D9CD]'}">
                  <span class="block text-[10px] font-bold uppercase ${(s.balanceDue || 0) > 0 ? 'text-brick-700' : 'text-[#6E5A4F]'}">Balance Due</span>
                  <span class="text-xs font-extrabold ${(s.balanceDue || 0) > 0 ? 'text-brick-700' : 'text-charcoal'}">${R.formatIQD(s.balanceDue || 0)}</span>
                </div>
              </div>

              <div class="flex gap-1.5">
                <button onclick="openRestockForSupplier('${s.name.replace(/'/g, "\\'")}')" class="flex-1 py-1.5 rounded-lg bg-sage-700 hover:bg-sage-800 text-white text-xs font-bold">${R.tr('+ Receive Delivery')}</button>
                ${(s.balanceDue || 0) > 0 ? `<button onclick="settleSupplierBalance('${s.id}')" class="px-2.5 py-1.5 rounded-lg bg-gold-600 hover:bg-gold-700 text-white text-xs font-bold">${R.tr('Pay Due')}</button>` : ''}
                <button onclick="openEditSupplierModal('${s.id}')" class="px-2.5 py-1.5 rounded-lg bg-oak-50 hover:bg-oak-200 text-charcoal border border-[#D6C7B8] text-xs font-bold">${R.tr('Edit')}</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    // Recent Deliveries Table
    const deliveries = (R.state.stockMovements || []).filter((m) => m.type === 'stock_in').slice(0, 12);
    document.getElementById('sup-deliveries-tbody').innerHTML = deliveries.length
      ? deliveries
          .map(
            (d) => `
          <tr class="hover:bg-cream/60">
            <td class="px-3 py-2 font-mono text-[11px] text-[#6E5A4F]">${(d.timestamp || '').slice(0, 10)}</td>
            <td class="px-3 py-2 font-mono text-xs font-bold text-maroon-700">${d.ref || d.id}</td>
            <td class="px-3 py-2 font-bold text-charcoal">${d.supplier}</td>
            <td class="px-3 py-2">${d.itemName} <span class="text-[11px] text-[#6E5A4F]">(${d.note || ''})</span></td>
            <td class="px-3 py-2 text-end font-bold text-sage-700">+${Math.abs(d.qty).toLocaleString('en-US')} ${d.unit}</td>
            <td class="px-3 py-2 text-end font-extrabold text-charcoal">${R.formatIQD(d.totalCost)}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="6" class="px-3 py-6 text-center text-[#8C7568]">No supplier deliveries logged yet.</td></tr>`;
  }

  window.openRestockForSupplier = function (supName) {
    const matching = R.state.inventory.find((i) => i.supplier === supName);
    window.openRestock(matching ? matching.id : null, supName);
  };

  window.settleSupplierBalance = async function (supId) {
    const sup = R.state.suppliers.find((s) => s.id === supId);
    if (!sup || !sup.balanceDue) return;
    const paidAmt = sup.balanceDue;
    sup.balanceDue = 0;

    const exp = {
      id: `EXP-${Date.now()}`,
      timestamp: new Date().toISOString(),
      category: 'Meat & Groceries',
      amount: paidAmt,
      note: `Supplier Balance Settled: ${sup.name} (${sup.code})`
    };
    R.state.expenses.unshift(exp);
    await R.saveDoc('suppliers', sup.id, sup);
    await R.saveDoc('expenses', exp.id, exp);
    R.renderCurrentContext();
    R.showToast(`Paid ${R.formatIQD(paidAmt)} balance to ${sup.name}!`);
  };

  window.openEditSupplierModal = function (supId) {
    const sup = R.state.suppliers.find((s) => s.id === supId);
    if (!sup) return;
    document.getElementById('sup-modal-title').textContent = `Edit Supplier (${sup.code})`;
    document.getElementById('sup-edit-id').value = sup.id;
    document.getElementById('sup-name').value = sup.name;
    document.getElementById('sup-contact').value = sup.contact;
    document.getElementById('sup-phone').value = sup.phone;
    document.getElementById('sup-address').value = sup.address || '';
    document.getElementById('sup-category').value = sup.category;
    document.getElementById('sup-terms').value = sup.paymentTerms;
    document.getElementById('sup-lead').value = sup.leadTimeDays || 1;
    document.getElementById('sup-balance').value = sup.balanceDue || 0;
    document.getElementById('sup-notes').value = sup.notes || '';
    openModal('supplier-modal');
  };

  // =========================================================================
  // SUB-TAB 4: MEAT YIELD, WASTE & STOCK AUDIT LOG
  // =========================================================================
  function renderWasteAndAuditTab() {
    document.getElementById('waste-table-body').innerHTML = R.state.wasteLogs.length
      ? R.state.wasteLogs
          .slice(0, 20)
          .map(
            (w) => `
          <tr class="hover:bg-cream/60">
            <td class="px-3 py-2 font-mono text-[11px] text-[#6E5A4F]">${new Date(w.timestamp).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
            <td class="px-3 py-2 font-bold text-charcoal">${w.nameEn}</td>
            <td class="px-3 py-2 text-end font-bold">${w.qty.toLocaleString('en-US')} ${w.unit}</td>
            <td class="px-3 py-2 text-[#5C473B]">${w.reason}</td>
            <td class="px-3 py-2 text-end font-extrabold text-brick-700">-${R.formatIQD(w.loss)}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" class="px-3 py-6 text-center text-[#8C7568]">No waste or meat yield shrinkage logged yet.</td></tr>`;

    const movs = (R.state.stockMovements || []).slice(0, 20);
    const typePill = {
      stock_in: 'bg-sage-100 text-sage-800',
      pos_out: 'bg-oak-100 text-charcoal',
      fifo_out: 'bg-gold-100 text-gold-700',
      waste: 'bg-brick-100 text-brick-700',
      audit: 'bg-maroon-100 text-maroon-800'
    };
    document.getElementById('inv-movements-tbody').innerHTML = movs
      .map(
        (m) => `
        <tr class="hover:bg-cream/60">
          <td class="px-3 py-2 font-mono text-[11px] text-[#6E5A4F]">${(m.timestamp || '').slice(0, 16).replace('T', ' ')}</td>
          <td class="px-3 py-2"><span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${typePill[m.type] || 'bg-oak-50'}">${m.type.replace('_', ' ')}</span></td>
          <td class="px-3 py-2 font-bold text-charcoal">${m.itemName}</td>
          <td class="px-3 py-2 text-end font-extrabold ${m.qty >= 0 ? 'text-sage-700' : 'text-brick-700'}">${m.qty >= 0 ? '+' : ''}${Number(m.qty).toLocaleString('en-US')} ${m.unit}</td>
          <td class="px-3 py-2 text-[#5C473B]">${m.note || m.ref || '—'}</td>
        </tr>
      `
      )
      .join('');
  }

  // =========================================================================
  // MODALS: ADD/EDIT ITEM, FIFO STOCK-IN, SUPPLIER, AUDIT
  // =========================================================================
  function populateItemCategoryOptions(typeVal, selectedCat) {
    const cats = R.INVENTORY_CATEGORIES[typeVal] || R.INVENTORY_CATEGORIES.food;
    const sel = document.getElementById('itm-category');
    sel.innerHTML = cats.map((c) => `<option value="${c}" ${selectedCat === c ? 'selected' : ''}>${c}</option>`).join('');
    const fifoBox = document.getElementById('itm-fifo-date-box');
    const expInput = document.getElementById('itm-expiry');
    const isFood = typeVal === 'food';
    fifoBox.classList.toggle('hidden', !isFood);
    expInput.required = isFood;
  }

  function populateSupplierSelect(selectId, preSelect) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    sel.innerHTML = (R.state.suppliers || [])
      .map((s) => `<option value="${s.name}" ${preSelect === s.name ? 'selected' : ''}>${s.name} (${s.category})</option>`)
      .join('');
  }

  window.openAddItemModal = function () {
    document.getElementById('itm-modal-title').textContent = 'Add New Inventory Item (Food / Non-Food)';
    document.getElementById('itm-edit-id').value = '';
    document.getElementById('item-form').reset();
    document.getElementById('itm-type').value = 'food';
    document.getElementById('itm-sku').value = `FD-${String(R.state.inventory.length + 1).padStart(3, '0')}`;
    document.getElementById('itm-received').value = R.TODAY_STR;
    document.getElementById('itm-expiry').value = R.offsetDateStr(3);
    populateItemCategoryOptions('food');
    populateSupplierSelect('itm-supplier');
    openModal('add-item-modal');
  };

  window.openEditItemModal = function (invId) {
    const inv = R.state.inventory.find((i) => i.id === invId);
    if (!inv) return;
    document.getElementById('itm-modal-title').textContent = `Edit Item — ${inv.nameEn}`;
    document.getElementById('itm-edit-id').value = inv.id;
    document.getElementById('itm-sku').value = inv.sku || '';
    document.getElementById('itm-name-en').value = inv.nameEn;
    document.getElementById('itm-name-ku').value = inv.nameKu || '';
    document.getElementById('itm-type').value = inv.type || 'food';
    populateItemCategoryOptions(inv.type || 'food', inv.category);
    populateSupplierSelect('itm-supplier', inv.supplier);
    document.getElementById('itm-zone').value = inv.storageZone || 'Main Store';
    document.getElementById('itm-unit').value = inv.unit;
    document.getElementById('itm-qty').value = inv.qty;
    document.getElementById('itm-min').value = inv.min;
    document.getElementById('itm-par').value = inv.parLevel || inv.min * 3;
    document.getElementById('itm-cost').value = inv.unitCost;
    document.getElementById('itm-received').value = inv.receivedDate || R.TODAY_STR;
    document.getElementById('itm-expiry').value = inv.expiryDate || '';
    openModal('add-item-modal');
  };

  function toggleRestockFifoFields() {
    const invId = document.getElementById('rs-inv-id').value;
    const inv = R.state.inventory.find((i) => i.id === invId);
    const isFood = !inv || inv.type === 'food';
    const box = document.getElementById('rs-fifo-box');
    const expInp = document.getElementById('rs-expiry');
    if (box) box.classList.toggle('hidden', !isFood);
    if (expInp) expInp.required = isFood;
    if (inv) {
      populateSupplierSelect('rs-supplier', inv.supplier);
      if (isFood && !expInp.value) expInp.value = R.offsetDateStr(3);
    }
  }

  window.openRestock = function (preId, preSupplier) {
    const sel = document.getElementById('rs-inv-id');
    sel.innerHTML = R.state.inventory
      .map((i) => `<option value="${i.id}">[${i.type === 'food' ? 'Food' : 'Non-Food'}] ${i.nameEn} (${i.unit})</option>`)
      .join('');
    if (preId) sel.value = preId;
    document.getElementById('rs-received').value = R.TODAY_STR;
    document.getElementById('rs-expiry').value = R.offsetDateStr(3);
    document.getElementById('rs-invoice').value = `INV-${String(Date.now()).slice(-4)}`;
    document.getElementById('rs-qty').value = '';
    document.getElementById('rs-cost').value = '';
    toggleRestockFifoFields();
    if (preSupplier) populateSupplierSelect('rs-supplier', preSupplier);
    openModal('restock-modal');
  };

  window.openStockAuditModal = function () {
    const sel = document.getElementById('aud-inv-id');
    sel.innerHTML = R.state.inventory
      .map((i) => `<option value="${i.id}">${i.nameEn} (System: ${i.qty.toLocaleString('en-US')} ${i.unit})</option>`)
      .join('');
    const first = R.state.inventory[0];
    document.getElementById('aud-counted').value = first ? first.qty : 0;
    document.getElementById('aud-reason').value = 'Evening Physical Shelf Count';
    openModal('stock-audit-modal');
  };

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  R.initInventoryEvents = function () {
    // Filter & Search listeners
    document.getElementById('inv-search').addEventListener('input', (e) => {
      invUi.searchQuery = e.target.value;
      renderStockCatalogTab();
    });
    document.getElementById('inv-cat-filter').addEventListener('change', (e) => {
      invUi.categoryFilter = e.target.value;
      renderStockCatalogTab();
    });
    document.getElementById('inv-sup-filter').addEventListener('change', (e) => {
      invUi.supplierFilter = e.target.value;
      renderStockCatalogTab();
    });
    document.getElementById('fifo-item-filter').addEventListener('change', (e) => {
      invUi.fifoItemFilter = e.target.value;
      renderFifoTab();
    });

    // Quick Action Buttons
    document.getElementById('inv-add-item-btn').addEventListener('click', window.openAddItemModal);
    document.getElementById('inv-restock-btn').addEventListener('click', () => window.openRestock());
    document.getElementById('inv-audit-btn').addEventListener('click', window.openStockAuditModal);
    document.getElementById('inv-waste-btn').addEventListener('click', () => {
      document.getElementById('ws-inv-id').innerHTML = R.state.inventory
        .map((i) => `<option value="${i.id}">${i.nameEn} (${i.qty.toLocaleString('en-US')} ${i.unit})</option>`)
        .join('');
      openModal('waste-modal');
    });

    document.getElementById('inv-add-supplier-btn').addEventListener('click', () => {
      document.getElementById('sup-modal-title').textContent = 'Add New Supplier';
      document.getElementById('sup-edit-id').value = '';
      document.getElementById('supplier-form').reset();
      openModal('supplier-modal');
    });

    document.getElementById('inv-export-csv-btn').addEventListener('click', () => {
      const rows = [['SKU', 'Name_EN', 'Name_KU', 'Type', 'Category', 'Supplier', 'Storage_Zone', 'Qty', 'Unit', 'Min', 'Par', 'Unit_Cost_IQD', 'Total_Value_IQD', 'FIFO_Expiry']];
      R.state.inventory.forEach((i) => {
        rows.push([
          i.sku || i.id,
          `"${i.nameEn}"`,
          `"${i.nameKu || ''}"`,
          i.type,
          `"${i.category}"`,
          `"${i.supplier || ''}"`,
          `"${i.storageZone || ''}"`,
          i.qty,
          i.unit,
          i.min,
          i.parLevel || i.min * 3,
          i.unitCost,
          Math.round(i.qty * i.unitCost),
          i.expiryDate || 'N/A'
        ]);
      });
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Inventory_FIFO_${R.TODAY_STR}.csv`;
      a.click();
      R.showToast('Inventory & FIFO CSV exported!');
    });

    // Item Type switch (Food requires FIFO expiry date)
    document.getElementById('itm-type').addEventListener('change', (e) => {
      populateItemCategoryOptions(e.target.value);
    });
    document.getElementById('rs-inv-id').addEventListener('change', toggleRestockFifoFields);

    // Save Add / Edit Inventory Item
    document.getElementById('item-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('itm-edit-id').value;
      const type = document.getElementById('itm-type').value;
      const receivedDate = document.getElementById('itm-received').value || R.TODAY_STR;
      const expiryDate = type === 'food' ? document.getElementById('itm-expiry').value : '';
      if (type === 'food' && !expiryDate) {
        return R.showToast('Expiry Date Stamp is mandatory for Food items (FIFO)!', 'error');
      }

      const qty = Number(document.getElementById('itm-qty').value) || 0;
      const unitCost = Number(document.getElementById('itm-cost').value) || 0;
      const supplier = document.getElementById('itm-supplier').value;

      const payload = {
        id: editId || `inv-${Date.now()}`,
        sku: document.getElementById('itm-sku').value.trim() || `ITM-${String(Date.now()).slice(-3)}`,
        nameEn: document.getElementById('itm-name-en').value.trim(),
        nameKu: document.getElementById('itm-name-ku').value.trim(),
        type,
        category: document.getElementById('itm-category').value,
        supplier,
        storageZone: document.getElementById('itm-zone').value.trim() || 'Main Store',
        unit: document.getElementById('itm-unit').value,
        qty,
        min: Number(document.getElementById('itm-min').value) || 0,
        parLevel: Number(document.getElementById('itm-par').value) || 0,
        unitCost,
        lastPurchaseCost: unitCost,
        receivedDate,
        expiryDate
      };

      const existing = R.state.inventory.find((i) => i.id === editId);
      if (existing) {
        Object.assign(existing, payload);
      } else {
        R.state.inventory.push(payload);
        if (type === 'food' && qty > 0) {
          R.state.batches.push({
            id: `BCH-${Date.now()}`,
            invId: payload.id,
            lotCode: `LOT-${payload.sku.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase()}-${String(Date.now()).slice(-3)}`,
            receivedDate,
            expiryDate,
            initialQty: qty,
            remainingQty: qty,
            unitCost,
            supplier,
            invoiceNo: 'OPENING-STOCK'
          });
        }
      }

      await R.saveDoc('inventory', payload.id, payload);
      closeModal('add-item-modal');
      R.renderCurrentContext();
      R.showToast(`${payload.nameEn} saved to inventory!`);
    });

    // Stock-In Delivery Form (Weighted Costing + Mandatory Food FIFO Batch Creation + Supplier Ledger)
    document.getElementById('restock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inv = R.state.inventory.find((i) => i.id === document.getElementById('rs-inv-id').value);
      if (!inv) return;

      const qty = Number(document.getElementById('rs-qty').value);
      const totalCost = Number(document.getElementById('rs-cost').value);
      const supplierName = document.getElementById('rs-supplier').value || inv.supplier;
      const invoiceNo = document.getElementById('rs-invoice').value.trim() || `INV-${String(Date.now()).slice(-4)}`;
      const paymentMode = document.getElementById('rs-payment-mode').value;
      const receivedDate = document.getElementById('rs-received').value || R.TODAY_STR;
      const expiryDate = inv.type === 'food' ? document.getElementById('rs-expiry').value : '';

      if (inv.type === 'food' && !expiryDate) {
        return R.showToast('FIFO Expiry Date Stamp is required for Food stock-in!', 'error');
      }

      const incomingUnitCost = qty > 0 ? +(totalCost / qty).toFixed(2) : inv.unitCost;
      const prevVal = inv.qty * inv.unitCost;
      const newQty = inv.qty + qty;
      inv.unitCost = newQty > 0 ? +((prevVal + totalCost) / newQty).toFixed(2) : incomingUnitCost;
      inv.lastPurchaseCost = incomingUnitCost;
      inv.qty = newQty;
      inv.receivedDate = receivedDate;
      inv.supplier = supplierName;

      let lotNote = 'Non-Food Stock-In';
      if (inv.type === 'food') {
        const lotCode = `LOT-${(inv.sku || inv.id).replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase()}-${String(Date.now()).slice(-3)}`;
        R.state.batches.push({
          id: `BCH-${Date.now()}`,
          invId: inv.id,
          lotCode,
          receivedDate,
          expiryDate,
          initialQty: qty,
          remainingQty: qty,
          unitCost: incomingUnitCost,
          supplier: supplierName,
          invoiceNo
        });
        R.syncItemFifoExpiry(inv);
        lotNote = `FIFO ${lotCode} • Exp ${expiryDate}`;
      }

      // Update Supplier Stats
      const sup = (R.state.suppliers || []).find((s) => s.name === supplierName);
      if (sup) {
        sup.totalSpend = (sup.totalSpend || 0) + totalCost;
        sup.deliveriesCount = (sup.deliveriesCount || 0) + 1;
        if (paymentMode === 'credit') {
          sup.balanceDue = (sup.balanceDue || 0) + totalCost;
        }
        await R.saveDoc('suppliers', sup.id, sup);
      }

      // Log Stock Movement
      R.state.stockMovements.unshift({
        id: `MOV-${Date.now()}`,
        timestamp: new Date().toISOString(),
        invId: inv.id,
        itemName: inv.nameEn,
        type: 'stock_in',
        qty,
        unit: inv.unit,
        totalCost,
        supplier: supplierName,
        ref: invoiceNo,
        note: lotNote
      });

      // Log Cash Expense immediately if Paid Cash
      if (totalCost > 0 && paymentMode === 'paid') {
        const exp = {
          id: `EXP-${Date.now()}`,
          timestamp: new Date().toISOString(),
          category: inv.type === 'food' ? 'Meat & Groceries' : 'Charcoal & Gas',
          amount: totalCost,
          note: `Delivery ${invoiceNo} (${supplierName}): ${qty}${inv.unit} ${inv.nameEn}`
        };
        R.state.expenses.unshift(exp);
        await R.saveDoc('expenses', exp.id, exp);
      }

      await R.saveDoc('inventory', inv.id, inv);
      closeModal('restock-modal');
      R.renderCurrentContext();
      R.showToast(`Received +${qty.toLocaleString('en-US')}${inv.unit} ${inv.nameEn} (${lotNote})!`);
    });

    // FIFO Batch Consume Form
    document.getElementById('fifo-consume-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const bId = document.getElementById('fc-batch-id').value;
      const qty = Number(document.getElementById('fc-qty').value) || 0;
      const note = document.getElementById('fc-note').value.trim() || 'Kitchen FIFO Issue';
      const b = R.state.batches.find((x) => x.id === bId);
      if (!b || qty <= 0) return;

      const actualQty = Math.min(b.remainingQty, qty);
      b.remainingQty = Math.max(0, Math.round(b.remainingQty - actualQty));
      const inv = R.state.inventory.find((i) => i.id === b.invId);
      if (inv) {
        inv.qty = Math.max(0, Math.round(inv.qty - actualQty));
        R.syncItemFifoExpiry(inv);
        await R.saveDoc('inventory', inv.id, inv);
      }

      R.state.stockMovements.unshift({
        id: `MOV-${Date.now()}`,
        timestamp: new Date().toISOString(),
        invId: b.invId,
        itemName: inv ? inv.nameEn : b.invId,
        type: 'fifo_out',
        qty: -actualQty,
        unit: inv ? inv.unit : 'g',
        totalCost: Math.round(actualQty * b.unitCost),
        supplier: b.supplier || 'Internal',
        ref: b.lotCode,
        note: `${note} (${b.lotCode})`
      });

      closeModal('fifo-consume-modal');
      R.renderCurrentContext();
      R.showToast(`Issued ${actualQty.toLocaleString('en-US')}${inv ? inv.unit : ''} from FIFO batch ${b.lotCode}!`);
    });

    // Save Add / Edit Supplier
    document.getElementById('supplier-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('sup-edit-id').value;
      const existing = R.state.suppliers.find((s) => s.id === editId);
      const sup = {
        id: editId || `sup-${Date.now()}`,
        code: existing ? existing.code : `SUP-${String(R.state.suppliers.length + 1).padStart(3, '0')}`,
        name: document.getElementById('sup-name').value.trim(),
        contact: document.getElementById('sup-contact').value.trim(),
        phone: document.getElementById('sup-phone').value.trim(),
        address: document.getElementById('sup-address').value.trim(),
        category: document.getElementById('sup-category').value,
        paymentTerms: document.getElementById('sup-terms').value,
        leadTimeDays: Number(document.getElementById('sup-lead').value) || 1,
        balanceDue: Number(document.getElementById('sup-balance').value) || 0,
        totalSpend: existing ? existing.totalSpend : 0,
        deliveriesCount: existing ? existing.deliveriesCount : 0,
        notes: document.getElementById('sup-notes').value.trim()
      };
      if (existing) Object.assign(existing, sup);
      else R.state.suppliers.push(sup);

      await R.saveDoc('suppliers', sup.id, sup);
      closeModal('supplier-modal');
      R.renderCurrentContext();
      R.showToast(`Supplier ${sup.name} saved!`);
    });

    // Waste / Meat Yield Form (Deducts from oldest FIFO batch first!)
    document.getElementById('waste-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const invId = document.getElementById('ws-inv-id').value;
      const inv = R.state.inventory.find((i) => i.id === invId);
      const qty = Number(document.getElementById('ws-qty').value);
      const reason = document.getElementById('ws-reason').value.trim();
      if (!inv || qty <= 0) return;

      const loss = Math.round(qty * inv.unitCost);
      R.deductInventoryFIFO(inv.id, qty, 'waste', `WST-${String(Date.now()).slice(-4)}`, reason);

      const log = {
        id: `WST-${Date.now()}`,
        timestamp: new Date().toISOString(),
        invId: inv.id,
        nameEn: inv.nameEn,
        unit: inv.unit,
        qty,
        reason,
        loss
      };
      R.state.wasteLogs.unshift(log);
      await R.saveDoc('inventory', inv.id, inv);
      await R.saveDoc('waste_logs', log.id, log);
      closeModal('waste-modal');
      R.renderCurrentContext();
      R.showToast(`Waste / Meat Yield logged (-${R.formatIQD(loss)})`, 'warning');
    });

    // Physical Stock Audit Adjustment Form
    document.getElementById('stock-audit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const invId = document.getElementById('aud-inv-id').value;
      const counted = Number(document.getElementById('aud-counted').value);
      const reason = document.getElementById('aud-reason').value.trim() || 'Physical Count Adjustment';
      const inv = R.state.inventory.find((i) => i.id === invId);
      if (!inv || isNaN(counted) || counted < 0) return;

      const diff = counted - inv.qty;
      if (diff === 0) {
        closeModal('stock-audit-modal');
        return R.showToast('Count matches system stock — 0 variance!');
      }

      if (diff < 0) {
        R.deductInventoryFIFO(inv.id, Math.abs(diff), 'audit', 'AUDIT', `${reason} (Counted: ${counted}${inv.unit})`);
      } else {
        inv.qty = counted;
        R.state.stockMovements.unshift({
          id: `MOV-${Date.now()}`,
          timestamp: new Date().toISOString(),
          invId: inv.id,
          itemName: inv.nameEn,
          type: 'audit',
          qty: diff,
          unit: inv.unit,
          totalCost: Math.round(diff * inv.unitCost),
          supplier: 'Physical Audit',
          ref: 'AUDIT',
          note: `${reason} (Counted: ${counted}${inv.unit})`
        });
      }

      await R.saveDoc('inventory', inv.id, inv);
      closeModal('stock-audit-modal');
      R.renderCurrentContext();
      R.showToast(`Stock adjusted for ${inv.nameEn} (${diff > 0 ? '+' : ''}${diff}${inv.unit})!`, diff < 0 ? 'warning' : 'success');
    });

    // Auto-fill system stock when changing audit item dropdown
    document.getElementById('aud-inv-id').addEventListener('change', (e) => {
      const inv = R.state.inventory.find((i) => i.id === e.target.value);
      if (inv) document.getElementById('aud-counted').value = inv.qty;
    });
  };
})(window.Rebwar);
