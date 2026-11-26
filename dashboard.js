/* =========================================================================
   js/dashboard.js — Main Dashboard (General 8 KPIs, Charts & FIFO Inventory)
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  let dashSalesChart = null;
  let dashMixChart = null;

  R.setDashPreset = function (preset) {
    const fromEl = document.getElementById('dash-date-from');
    const toEl = document.getElementById('dash-date-to');
    if (!fromEl || !toEl) return;
    toEl.value = R.TODAY_STR;
    if (preset === 'today') fromEl.value = R.TODAY_STR;
    else if (preset === 'week') fromEl.value = R.offsetDateStr(-6);
    else if (preset === 'month') fromEl.value = R.offsetDateStr(-29);
    else fromEl.value = '';
    R.renderDashboardView();
  };

  R.renderDashboardView = function () {
    const from = document.getElementById('dash-date-from')?.value || '';
    const to = document.getElementById('dash-date-to')?.value || '';

    const rangeOrders = R.state.orders.filter((o) => R.inDateRange(o.timestamp, from, to));
    const rangeRes = R.state.reservations.filter((r) => R.inDateRange(r.date, from, to));
    const rangeExp = R.state.expenses.filter((e) => R.inDateRange(e.timestamp, from, to));

    const validCompleted = rangeOrders.filter((o) => o.status === 'completed' && !o.excluded);
    const cancelledOrders = rangeOrders.filter((o) => o.status === 'cancelled');
    const excludedReceipts = rangeOrders.filter((o) => o.excluded);

    const sales = validCompleted.reduce((s, o) => s + o.total, 0);
    const ordersCount = rangeOrders.length;
    const cancelledCount = cancelledOrders.length;
    const reservationsCount = rangeRes.length;
    const receiptsCount = validCompleted.length;
    const excludedCount = excludedReceipts.length;
    const cogs = rangeOrders.reduce((s, o) => s + (o.cogs || 0), 0);
    const exp = rangeExp.reduce((s, e) => s + e.amount, 0);
    const profitLoss = sales - cogs - exp;

    document.getElementById('dash-kpi-sales').textContent = R.formatIQD(sales);
    document.getElementById('dash-kpi-orders').textContent = ordersCount.toLocaleString('en-US');
    document.getElementById('dash-kpi-cancelled').textContent = cancelledCount.toLocaleString('en-US');
    document.getElementById('dash-kpi-reservations').textContent = reservationsCount.toLocaleString('en-US');
    document.getElementById('dash-kpi-receipts').textContent = receiptsCount.toLocaleString('en-US');
    document.getElementById('dash-kpi-excluded').textContent = excludedCount.toLocaleString('en-US');
    document.getElementById('dash-kpi-cogs').textContent = R.formatIQD(cogs);

    const plEl = document.getElementById('dash-kpi-profit');
    plEl.textContent = `${profitLoss >= 0 ? '+' : ''}${R.formatIQD(profitLoss)}`;
    plEl.className = `text-xl sm:text-2xl font-extrabold mt-1 ${profitLoss >= 0 ? 'text-sage-700' : 'text-brick-700'}`;

    // ---- Charts ----
    const byDate = {};
    rangeOrders.forEach((o) => {
      const d = o.timestamp.slice(0, 10);
      if (!byDate[d]) byDate[d] = { sales: 0, cogs: 0 };
      if (o.status === 'completed' && !o.excluded) byDate[d].sales += o.total;
      byDate[d].cogs += (o.cogs || 0);
    });
    const labels = Object.keys(byDate).sort();
    const salesSeries = labels.map((d) => byDate[d].sales);
    const cogsSeries = labels.map((d) => byDate[d].cogs);
    const profitSeries = labels.map((d) => byDate[d].sales - byDate[d].cogs);

    const ctx1 = document.getElementById('dash-sales-chart');
    if (ctx1) {
      if (dashSalesChart) dashSalesChart.destroy();
      dashSalesChart = new Chart(ctx1, {
        type: 'bar',
        data: {
          labels: labels.length ? labels : [R.TODAY_STR],
          datasets: [
            { label: 'Sales (IQD)', data: labels.length ? salesSeries : [0], backgroundColor: '#2F5233', borderRadius: 6 },
            { label: 'Cost of Sales (COGS)', data: labels.length ? cogsSeries : [0], backgroundColor: '#D4A359', borderRadius: 6 },
            { label: 'Gross Profit', data: labels.length ? profitSeries : [0], backgroundColor: '#C85A32', borderRadius: 6 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
        }
      });
    }

    const payMap = { 'Cash IQD': 0, 'FIB': 0, 'FastPay': 0, 'Split (Cash + Digital)': 0 };
    validCompleted.forEach((o) => {
      payMap[o.paymentMethod] = (payMap[o.paymentMethod] || 0) + o.total;
    });
    const ctx2 = document.getElementById('dash-mix-chart');
    if (ctx2) {
      if (dashMixChart) dashMixChart.destroy();
      dashMixChart = new Chart(ctx2, {
        type: 'doughnut',
        data: {
          labels: Object.keys(payMap),
          datasets: [{ data: Object.values(payMap), backgroundColor: ['#2F5233', '#C85A32', '#D4A359', '#6E5A4F'] }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
        }
      });
    }

    // ---- Separate Inventory Overview Section (Requirement #3) ----
    let stockVal = 0;
    let lowCount = 0;
    let expCount = 0;
    const wasteLoss = R.state.wasteLogs.reduce((s, w) => s + (w.loss || 0), 0);

    const invRows = R.state.inventory.map((inv) => {
      stockVal += inv.qty * inv.unitCost;
      const badge = R.getStockFifoBadge(inv);
      if (badge.low) lowCount++;
      if (badge.expiring) expCount++;
      return { inv, badge };
    });

    document.getElementById('dash-inv-value').textContent = R.formatIQD(stockVal);
    document.getElementById('dash-inv-low').textContent = lowCount;
    document.getElementById('dash-inv-expiring').textContent = expCount;
    document.getElementById('dash-inv-waste').textContent = R.formatIQD(wasteLoss);

    // Sort FIFO expiring / low stock to the top
    invRows.sort((a, b) => Number(b.badge.expiring || b.badge.low) - Number(a.badge.expiring || a.badge.low));

    document.getElementById('dash-inv-tbody').innerHTML = invRows
      .slice(0, 8)
      .map(
        ({ inv, badge }) => `
        <tr class="hover:bg-cream/60">
          <td class="px-3.5 py-2.5">
            <div class="font-bold text-charcoal">${R.itemName(inv)}</div>
            <div class="text-[11px] text-[#6E5A4F]">${inv.supplier || 'Direct'}</div>
          </td>
          <td class="px-3.5 py-2.5">
            <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${
              inv.type === 'food' ? 'bg-oak-50 text-[#5C473B] border border-[#D6C7B8]' : 'bg-gray-100 text-gray-700 border border-gray-200'
            }">${inv.category}</span>
          </td>
          <td class="px-3.5 py-2.5 text-end font-extrabold text-charcoal">${inv.qty.toLocaleString('en-US')} ${inv.unit}</td>
          <td class="px-3.5 py-2.5 text-center font-mono text-xs text-[#5C473B]">${inv.expiryDate || 'Non-Food'}</td>
          <td class="px-3.5 py-2.5 text-end font-semibold text-[#5C473B]">${R.formatIQD(inv.qty * inv.unitCost)}</td>
          <td class="px-3.5 py-2.5 text-center">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.cls}">${badge.label}</span>
          </td>
        </tr>
      `
      )
      .join('');
  };

  R.initDashboardEvents = function () {
    document.getElementById('dash-date-from').addEventListener('change', R.renderDashboardView);
    document.getElementById('dash-date-to').addEventListener('change', R.renderDashboardView);
    document.querySelectorAll('[data-dash-preset]').forEach((btn) => {
      btn.addEventListener('click', () => R.setDashPreset(btn.getAttribute('data-dash-preset')));
    });

    document.getElementById('open-reservation-btn').addEventListener('click', () => {
      document.getElementById('res-date').value = R.TODAY_STR;
      openModal('reservation-modal');
    });

    document.getElementById('reservation-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = {
        id: `RES-${Date.now()}`,
        date: document.getElementById('res-date').value || R.TODAY_STR,
        time: document.getElementById('res-time').value || '19:30',
        guest: document.getElementById('res-guest').value.trim(),
        phone: document.getElementById('res-phone').value.trim(),
        guests: Number(document.getElementById('res-guests').value) || 4,
        table: document.getElementById('res-table').value,
        status: 'confirmed'
      };
      R.state.reservations.unshift(res);
      await R.saveDoc('reservations', res.id, res);
      closeModal('reservation-modal');
      document.getElementById('reservation-form').reset();
      document.getElementById('res-date').value = R.TODAY_STR;
      R.renderCurrentContext();
      R.showToast(`Reservation saved for ${res.guest} (${res.table})!`);
    });
  };
})(window.Rebwar);
