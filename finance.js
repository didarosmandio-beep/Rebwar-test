/* =========================================================================
   js/finance.js — Step 4: Full Restaurant Finance, P&L, Expense & Income
   Ledger, Staff Payroll & Tips, IQD Cash Counter, Z-Report & Payables
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  let paymentChart = null;
  let pnlChart = null;

  const finUi = {
    activeTab: 'pnl', // 'pnl' | 'ledger' | 'payroll' | 'zreport' | 'payables'
    ledgerType: 'all', // 'all' | 'expense' | 'income'
    ledgerCat: 'All',
    ledgerSearch: ''
  };

  window.setFinTab = function (tab) {
    finUi.activeTab = tab;
    R.renderAccountingView();
  };

  window.setFinPreset = function (preset) {
    const fromEl = document.getElementById('fin-date-from');
    const toEl = document.getElementById('fin-date-to');
    if (!fromEl || !toEl) return;
    toEl.value = R.TODAY_STR;
    if (preset === 'today') fromEl.value = R.TODAY_STR;
    else if (preset === 'week') fromEl.value = R.offsetDateStr(-6);
    else if (preset === 'month') fromEl.value = R.offsetDateStr(-29);
    else fromEl.value = '';
    R.renderAccountingView();
  };

  window.setLedgerTypeFilter = function (lt) {
    finUi.ledgerType = lt;
    renderLedgerTab();
  };

  function getRangeData() {
    const from = document.getElementById('fin-date-from')?.value || '';
    const to = document.getElementById('fin-date-to')?.value || '';

    const orders = (R.state.orders || []).filter((o) => o.status === 'completed' && !o.excluded && R.inDateRange(o.timestamp, from, to));
    const allOrders = (R.state.orders || []).filter((o) => R.inDateRange(o.timestamp, from, to));
    const expenses = (R.state.expenses || []).filter((e) => R.inDateRange(e.timestamp, from, to));
    const incomes = (R.state.otherIncome || []).filter((i) => R.inDateRange(i.timestamp, from, to));
    const wastes = (R.state.wasteLogs || []).filter((w) => R.inDateRange(w.timestamp, from, to));

    const grossSales = orders.reduce((s, o) => s + (o.subtotal || o.total), 0);
    const discounts = orders.reduce((s, o) => s + (o.discountAmt || 0), 0);
    const netSales = orders.reduce((s, o) => s + o.total, 0);
    const otherIncomeTotal = incomes.reduce((s, i) => s + i.amount, 0);
    const totalRevenue = netSales + otherIncomeTotal;

    const recipeCogs = orders.reduce((s, o) => s + (o.cogs || 0), 0);
    const wasteLoss = wastes.reduce((s, w) => s + (w.loss || 0), 0);
    const totalCogs = recipeCogs + wasteLoss;

    const payrollExpenses = expenses.filter((e) => e.category === 'Staff Salaries').reduce((s, e) => s + e.amount, 0);
    const otherOpex = expenses.filter((e) => e.category !== 'Staff Salaries').reduce((s, e) => s + e.amount, 0);
    const totalExpenses = payrollExpenses + otherOpex;

    const grossProfit = totalRevenue - totalCogs;
    const primeCost = totalCogs + payrollExpenses;
    const netProfit = totalRevenue - totalCogs - totalExpenses;

    const primePct = totalRevenue > 0 ? (primeCost / totalRevenue) * 100 : 0;
    const grossMarginPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
    const netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    return {
      from, to, orders, allOrders, expenses, incomes, wastes,
      grossSales, discounts, netSales, otherIncomeTotal, totalRevenue,
      recipeCogs, wasteLoss, totalCogs, payrollExpenses, otherOpex, totalExpenses,
      grossProfit, primeCost, netProfit, primePct, grossMarginPct, netMarginPct
    };
  }

  function calcNetPayroll(p) {
    return Math.max(0, (Number(p.baseSalary) || 0) + (Number(p.overtimeBonus) || 0) + (Number(p.tipsShare) || 0) - (Number(p.advances) || 0));
  }

  // =========================================================================
  // MAIN FINANCE RENDERER
  // =========================================================================
  R.renderAccountingView = function () {
    const d = getRangeData();

    const supplierDue = (R.state.suppliers || []).reduce((s, sup) => s + (sup.balanceDue || 0), 0);
    const pendingPayroll = (R.state.payroll || [])
      .filter((p) => p.status !== 'paid')
      .reduce((s, p) => s + calcNetPayroll(p), 0);
    const totalPayables = supplierDue + pendingPayroll;

    // 1. Update 5 Executive Financial KPIs
    document.getElementById('acc-kpi-sales').textContent = R.formatIQD(d.totalRevenue);
    document.getElementById('acc-kpi-sales-sub').textContent = `POS: ${R.formatIQD(d.netSales)} • Other: ${R.formatIQD(d.otherIncomeTotal)}`;

    document.getElementById('acc-kpi-cogs').textContent = R.formatIQD(d.primeCost);
    const primeBadge = document.getElementById('acc-kpi-prime-pct');
    primeBadge.textContent = `Prime Cost: ${d.primePct.toFixed(1)}% (Target ≤60%)`;
    primeBadge.className = `text-[10px] font-extrabold mt-1 ${d.primePct <= 60 ? 'text-sage-700' : d.primePct <= 68 ? 'text-gold-700' : 'text-brick-700'}`;

    document.getElementById('acc-kpi-exp').textContent = R.formatIQD(d.otherOpex);
    document.getElementById('acc-kpi-exp-sub').textContent = `${d.expenses.length} vouchers • Payroll: ${R.formatIQD(d.payrollExpenses)}`;

    const profitEl = document.getElementById('acc-kpi-profit');
    profitEl.textContent = `${d.netProfit >= 0 ? '+' : ''}${R.formatIQD(d.netProfit)}`;
    profitEl.className = `text-xl font-extrabold mt-1 ${d.netProfit >= 0 ? 'text-sage-700' : 'text-brick-700'}`;
    document.getElementById('acc-kpi-margin').textContent = `Net Margin: ${d.netMarginPct.toFixed(1)}% • Gross: ${d.grossMarginPct.toFixed(1)}%`;

    document.getElementById('acc-kpi-payables').textContent = R.formatIQD(totalPayables);
    document.getElementById('acc-kpi-payables-sub').textContent = `Suppliers: ${R.formatIQD(supplierDue)} • Payroll: ${R.formatIQD(pendingPayroll)}`;

    // 2. Toggle Sub-Tab Buttons & Panels
    ['pnl', 'ledger', 'payroll', 'zreport', 'payables'].forEach((tab) => {
      const btn = document.getElementById(`fin-tab-btn-${tab}`);
      const panel = document.getElementById(`fin-panel-${tab}`);
      if (btn) {
        btn.className = finUi.activeTab === tab
          ? 'px-3.5 py-2 rounded-xl text-xs font-extrabold bg-maroon-600 text-white shadow-sm flex items-center gap-1.5 transition whitespace-nowrap'
          : 'px-3.5 py-2 rounded-xl text-xs font-bold text-[#5C473B] hover:bg-oak-100 flex items-center gap-1.5 transition whitespace-nowrap';
      }
      if (panel) panel.classList.toggle('hidden', finUi.activeTab !== tab);
    });

    // Pending Payables Badge
    const payBadge = document.getElementById('fin-tab-pay-badge');
    if (payBadge) {
      const dueCount = (R.state.suppliers || []).filter((s) => (s.balanceDue || 0) > 0).length;
      payBadge.textContent = dueCount;
      payBadge.classList.toggle('hidden', dueCount === 0);
    }

    // 3. Render Active Tab
    if (finUi.activeTab === 'pnl') renderPnlTab(d);
    if (finUi.activeTab === 'ledger') renderLedgerTab();
    if (finUi.activeTab === 'payroll') renderPayrollTab();
    if (finUi.activeTab === 'zreport') renderZReportTab();
    if (finUi.activeTab === 'payables') renderPayablesTab(d);

    if (window.lucide) lucide.createIcons();
  };

  // =========================================================================
  // SUB-TAB 1: P&L INCOME STATEMENT & FINANCIAL CHARTS
  // =========================================================================
  function renderPnlTab(d) {
    const expByCat = {};
    d.expenses.forEach((e) => {
      if (e.category === 'Staff Salaries') return;
      expByCat[e.category] = (expByCat[e.category] || 0) + e.amount;
    });

    const pct = (val) => (d.totalRevenue > 0 ? `${((val / d.totalRevenue) * 100).toFixed(1)}%` : '0.0%');

    const rows = [
      { label: 'Gross POS Food & Beverage Sales', val: d.grossSales, share: pct(d.grossSales), cls: 'font-bold text-charcoal' },
      { label: 'Less: Customer Discounts & Comps', val: -d.discounts, share: pct(d.discounts), cls: 'text-brick-700 ps-6' },
      { label: 'Net POS Sales', val: d.netSales, share: pct(d.netSales), cls: 'font-extrabold bg-cream/80 text-charcoal' },
      { label: 'Plus: Other Income (Catering / Events / Delivery Fees)', val: d.otherIncomeTotal, share: pct(d.otherIncomeTotal), cls: 'text-sage-700 font-semibold ps-6' },
      { label: 'TOTAL REVENUE', val: d.totalRevenue, share: '100.0%', cls: 'font-extrabold bg-sage-50 text-sage-800 border-y border-sage-200' },
      { label: 'Less: Recipe Cost of Goods Sold (COGS)', val: -d.recipeCogs, share: pct(d.recipeCogs), cls: 'text-[#5C473B] ps-6' },
      { label: 'Less: Kitchen Waste, Shrinkage & FIFO Write-Offs', val: -d.wasteLoss, share: pct(d.wasteLoss), cls: 'text-gold-700 ps-6' },
      { label: 'GROSS PROFIT', val: d.grossProfit, share: pct(d.grossProfit), cls: 'font-extrabold bg-oak-50/70 text-charcoal' },
      { label: 'Less: Staff Payroll & Labor Disbursed', val: -d.payrollExpenses, share: pct(d.payrollExpenses), cls: 'text-maroon-700 font-semibold ps-6' },
      ...Object.entries(expByCat).map(([cat, amt]) => ({
        label: `Less: OPEX — ${cat}`,
        val: -amt,
        share: pct(amt),
        cls: 'text-[#5C473B] ps-6'
      })),
      {
        label: 'NET OPERATING PROFIT / (LOSS)',
        val: d.netProfit,
        share: `${d.netMarginPct.toFixed(1)}%`,
        cls: `font-extrabold text-sm ${d.netProfit >= 0 ? 'bg-sage-700 text-white' : 'bg-brick-700 text-white'}`
      }
    ];

    document.getElementById('fin-pnl-tbody').innerHTML = rows
      .map(
        (r) => `
        <tr class="${r.cls}">
          <td class="px-4 py-2.5">${R.tr(r.label)}</td>
          <td class="px-4 py-2.5 text-center font-mono text-xs">${r.share}</td>
          <td class="px-4 py-2.5 text-end font-mono font-extrabold">${r.val < 0 ? '-' : ''}${R.formatIQD(Math.abs(r.val))}</td>
        </tr>
      `
      )
      .join('');

    // Charts
    const payMap = { 'Cash IQD': 0, 'FIB': 0, 'FastPay': 0, 'Split (Cash + Digital)': 0 };
    d.orders.forEach((o) => {
      payMap[o.paymentMethod] = (payMap[o.paymentMethod] || 0) + o.total;
    });

    const ctx1 = document.getElementById('acc-payment-chart');
    if (ctx1) {
      if (paymentChart) paymentChart.destroy();
      paymentChart = new Chart(ctx1, {
        type: 'doughnut',
        data: {
          labels: Object.keys(payMap),
          datasets: [{ data: Object.values(payMap), backgroundColor: ['#2F5233', '#C85A32', '#D4A359', '#6E5A4F'] }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } } }
      });
    }

    const ctx2 = document.getElementById('acc-pnl-chart');
    if (ctx2) {
      if (pnlChart) pnlChart.destroy();
      pnlChart = new Chart(ctx2, {
        type: 'bar',
        data: {
          labels: ['Revenue', 'COGS + Waste', 'Payroll', 'OPEX', 'Net Profit'],
          datasets: [{
            data: [d.totalRevenue, d.totalCogs, d.payrollExpenses, d.otherOpex, d.netProfit],
            backgroundColor: ['#2F5233', '#D4A359', '#C85A32', '#991B1B', '#4D7C0F'],
            borderRadius: 8
          }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
      });
    }
  }

  // =========================================================================
  // SUB-TAB 2: EXPENSES, OTHER INCOME & RECURRING OVERHEAD BILLS
  // =========================================================================
  function renderLedgerTab() {
    const from = document.getElementById('fin-date-from')?.value || '';
    const to = document.getElementById('fin-date-to')?.value || '';

    ['all', 'expense', 'income'].forEach((lt) => {
      const btn = document.getElementById(`fin-led-pill-${lt}`);
      if (!btn) return;
      btn.className = finUi.ledgerType === lt
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-charcoal text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const combined = [
      ...(R.state.expenses || []).map((e) => ({
        id: e.id,
        kind: 'expense',
        timestamp: e.timestamp,
        category: e.category,
        paymentSource: e.paymentSource || 'Cash Drawer',
        vendor: e.vendor || 'Direct',
        note: e.note || '',
        amount: -Math.abs(e.amount)
      })),
      ...(R.state.otherIncome || []).map((i) => ({
        id: i.id,
        kind: 'income',
        timestamp: i.timestamp,
        category: i.category,
        paymentSource: i.paymentSource || 'Cash Drawer',
        vendor: 'Other Income',
        note: i.note || '',
        amount: Math.abs(i.amount)
      }))
    ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const catSel = document.getElementById('fin-led-cat-filter');
    const cats = [...new Set(combined.map((x) => x.category))].sort();
    catSel.innerHTML = `<option value="All">All Categories</option>` +
      cats.map((c) => `<option value="${c}" ${finUi.ledgerCat === c ? 'selected' : ''}>${c}</option>`).join('');

    const q = finUi.ledgerSearch.trim().toLowerCase();
    const filtered = combined.filter((row) => {
      if (!R.inDateRange(row.timestamp, from, to)) return false;
      if (finUi.ledgerType !== 'all' && row.kind !== finUi.ledgerType) return false;
      if (finUi.ledgerCat !== 'All' && row.category !== finUi.ledgerCat) return false;
      if (q) {
        const hay = `${row.id} ${row.category} ${row.vendor} ${row.note} ${row.paymentSource}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const tbody = document.getElementById('fin-ledger-tbody');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-[#8C7568] font-semibold">No vouchers match the selected filters.</td></tr>`;
    } else {
      tbody.innerHTML = filtered
        .map(
          (row) => `
          <tr class="hover:bg-cream/60">
            <td class="px-3.5 py-2.5 font-mono text-[11px] text-[#6E5A4F]">${(row.timestamp || '').slice(0, 16).replace('T', ' ')}</td>
            <td class="px-3.5 py-2.5 font-mono text-xs font-bold text-maroon-700">${row.id}</td>
            <td class="px-3.5 py-2.5">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                row.kind === 'income' ? 'bg-sage-100 text-sage-800 border border-sage-200' : 'bg-brick-100 text-brick-700 border border-brick-200'
              }">${row.kind}</span>
            </td>
            <td class="px-3.5 py-2.5">
              <div class="font-bold text-charcoal">${R.tr(row.category)}</div>
              <div class="text-[11px] text-[#6E5A4F]">${row.vendor} • ${row.paymentSource}</div>
            </td>
            <td class="px-3.5 py-2.5 text-xs text-[#5C473B]">${row.note}</td>
            <td class="px-3.5 py-2.5 text-end font-extrabold ${row.amount >= 0 ? 'text-sage-700' : 'text-brick-700'}">${row.amount >= 0 ? '+' : '-'}${R.formatIQD(Math.abs(row.amount))}</td>
            <td class="px-3.5 py-2.5 text-center">
              <button onclick="deleteLedgerEntry('${row.kind}', '${row.id}')" class="p-1.5 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
            </td>
          </tr>
        `
        )
        .join('');
    }

    // Recurring Monthly Overhead Bills Checklist
    const currentMonth = R.TODAY_STR.slice(0, 7);
    document.getElementById('fin-recurring-list').innerHTML = (R.state.recurringBills || [])
      .map((bill) => {
        const postedThisMonth = bill.lastPostedMonth === currentMonth;
        return `
          <div class="p-3 rounded-xl border border-[#E4D9CD] bg-cream flex items-center justify-between gap-2">
            <div>
              <div class="font-bold text-xs text-charcoal">${bill.name}</div>
              <div class="text-[10px] text-[#6E5A4F]">${bill.category} • Due Day ${bill.dueDay} • ${bill.paymentSource}</div>
              <div class="text-xs font-extrabold text-maroon-700 mt-0.5">${R.formatIQD(bill.amount)}</div>
            </div>
            ${postedThisMonth
              ? `<span class="px-2.5 py-1 rounded-lg bg-sage-100 text-sage-800 text-[10px] font-extrabold border border-sage-200">Posted (${currentMonth})</span>`
              : `<button onclick="postRecurringBill('${bill.id}')" class="px-3 py-1.5 rounded-lg bg-maroon-600 hover:bg-maroon-700 text-white text-[11px] font-bold shrink-0">${R.tr('Post Bill')}</button>`
            }
          </div>
        `;
      })
      .join('');
  }

  window.deleteLedgerEntry = async function (kind, id) {
    if (kind === 'expense') {
      R.state.expenses = (R.state.expenses || []).filter((e) => e.id !== id);
      await R.removeDoc('expenses', id);
    } else {
      R.state.otherIncome = (R.state.otherIncome || []).filter((i) => i.id !== id);
      await R.removeDoc('other_income', id);
    }
    R.renderCurrentContext();
    R.showToast('Ledger voucher removed.', 'warning');
  };

  window.postRecurringBill = async function (billId) {
    const bill = (R.state.recurringBills || []).find((b) => b.id === billId);
    if (!bill) return;
    const currentMonth = R.TODAY_STR.slice(0, 7);
    bill.lastPostedMonth = currentMonth;

    const exp = {
      id: `EXP-REC-${String(Date.now()).slice(-4)}`,
      timestamp: new Date().toISOString(),
      category: bill.category,
      amount: bill.amount,
      paymentSource: bill.paymentSource,
      vendor: 'Recurring Monthly Bill',
      note: `${bill.name} (${currentMonth})`
    };
    R.state.expenses.unshift(exp);
    await R.saveDoc('expenses', exp.id, exp);
    R.renderCurrentContext();
    R.showToast(`Posted ${bill.name} (${R.formatIQD(bill.amount)})!`);
  };

  // =========================================================================
  // SUB-TAB 3: STAFF PAYROLL, ADVANCES & TIPS POOL
  // =========================================================================
  function renderPayrollTab() {
    const list = R.state.payroll || [];
    const totalMonthlyBase = list.reduce((s, p) => s + (p.baseSalary || 0), 0);
    const totalTips = list.reduce((s, p) => s + (p.tipsShare || 0), 0);
    const totalPending = list.filter((p) => p.status !== 'paid').reduce((s, p) => s + calcNetPayroll(p), 0);
    const totalPaid = list.filter((p) => p.status === 'paid').reduce((s, p) => s + calcNetPayroll(p), 0);

    document.getElementById('pay-kpi-base').textContent = R.formatIQD(totalMonthlyBase);
    document.getElementById('pay-kpi-tips').textContent = R.formatIQD(totalTips);
    document.getElementById('pay-kpi-pending').textContent = R.formatIQD(totalPending);
    document.getElementById('pay-kpi-paid').textContent = R.formatIQD(totalPaid);

    document.getElementById('fin-payroll-tbody').innerHTML = list
      .map((p) => {
        const net = calcNetPayroll(p);
        const isPaid = p.status === 'paid';
        return `
          <tr class="hover:bg-cream/60">
            <td class="px-3.5 py-3">
              <div class="font-bold text-charcoal">${p.staffName}</div>
              <div class="text-[11px] text-[#6E5A4F]">${p.role}</div>
            </td>
            <td class="px-3.5 py-3 text-end font-semibold">${R.formatIQD(p.baseSalary)}</td>
            <td class="px-3.5 py-3 text-end text-sage-700 font-semibold">+${R.formatIQD(p.overtimeBonus)}</td>
            <td class="px-3.5 py-3 text-end text-gold-700 font-semibold">+${R.formatIQD(p.tipsShare)}</td>
            <td class="px-3.5 py-3 text-end text-brick-700 font-semibold">-${R.formatIQD(p.advances)}</td>
            <td class="px-3.5 py-3 text-end font-extrabold text-charcoal">${R.formatIQD(net)}</td>
            <td class="px-3.5 py-3 text-center">
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                isPaid ? 'bg-sage-100 text-sage-800 border border-sage-200' : 'bg-gold-100 text-gold-700 border border-gold-400/60'
              }">${isPaid ? `${R.tr('Paid')} (${p.paidDate})` : R.tr('Pending')}</span>
            </td>
            <td class="px-3.5 py-3 text-center">
              <div class="flex items-center justify-center gap-1">
                ${!isPaid ? `<button onclick="payStaffSalary('${p.id}')" class="px-2.5 py-1 rounded-lg bg-sage-700 hover:bg-sage-800 text-white text-[11px] font-bold">Pay</button>` : ''}
                <button onclick="openEditPayrollModal('${p.id}')" class="px-2 py-1 rounded-lg bg-oak-50 hover:bg-oak-200 border border-[#D6C7B8] text-charcoal text-[11px] font-bold">Edit</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  window.payStaffSalary = async function (payId) {
    const p = (R.state.payroll || []).find((x) => x.id === payId);
    if (!p || p.status === 'paid') return;
    const net = calcNetPayroll(p);
    p.status = 'paid';
    p.paidDate = R.TODAY_STR;

    const exp = {
      id: `EXP-PAY-${String(Date.now()).slice(-4)}`,
      timestamp: new Date().toISOString(),
      category: 'Staff Salaries',
      amount: net,
      paymentSource: 'Cash Drawer',
      vendor: p.staffName,
      note: `Monthly Salary Disbursement — ${p.staffName} (${p.role})`
    };
    R.state.expenses.unshift(exp);
    await R.saveDoc('expenses', exp.id, exp);
    R.renderCurrentContext();
    R.showToast(`Paid ${R.formatIQD(net)} salary to ${p.staffName} and logged to Expenses!`);
  };

  window.openEditPayrollModal = function (payId) {
    const p = (R.state.payroll || []).find((x) => x.id === payId);
    if (!p) return;
    document.getElementById('pr-modal-title').textContent = `Edit Payroll — ${p.staffName}`;
    document.getElementById('pr-edit-id').value = p.id;
    document.getElementById('pr-name').value = p.staffName;
    document.getElementById('pr-role').value = p.role;
    document.getElementById('pr-base').value = p.baseSalary;
    document.getElementById('pr-bonus').value = p.overtimeBonus;
    document.getElementById('pr-tips').value = p.tipsShare;
    document.getElementById('pr-advances').value = p.advances;
    openModal('payroll-modal');
  };

  // =========================================================================
  // SUB-TAB 4: CASH DRAWER (IQD BILL COUNTER), DIGITAL SETTLEMENTS & Z-REPORT
  // =========================================================================
  function computeTodayZMetrics() {
    const todayOrders = (R.state.orders || []).filter((o) => o.status === 'completed' && !o.excluded && R.isToday(o.timestamp));
    const todayCashExp = (R.state.expenses || [])
      .filter((e) => R.isToday(e.timestamp) && (e.paymentSource || 'Cash Drawer') === 'Cash Drawer')
      .reduce((s, e) => s + e.amount, 0);
    const todayCashInc = (R.state.otherIncome || [])
      .filter((i) => R.isToday(i.timestamp) && (i.paymentSource || 'Cash Drawer') === 'Cash Drawer')
      .reduce((s, i) => s + i.amount, 0);

    const grossSales = todayOrders.reduce((s, o) => s + o.total, 0);
    const cogs = todayOrders.reduce((s, o) => s + (o.cogs || 0), 0);
    const cashSales = todayOrders.filter((o) => o.paymentMethod === 'Cash IQD').reduce((s, o) => s + o.total, 0);
    const digitalSales = grossSales - cashSales;
    const floatVal = Number(document.getElementById('z-float')?.value) || 0;
    const safeDropVal = Number(document.getElementById('z-safedrop')?.value) || 0;
    const countedVal = Number(document.getElementById('z-counted')?.value) || 0;

    const expected = floatVal + cashSales + todayCashInc - todayCashExp - safeDropVal;
    const variance = countedVal - expected;

    return { todayOrders, grossSales, cogs, cashSales, digitalSales, todayCashExp, todayCashInc, floatVal, safeDropVal, countedVal, expected, variance };
  }

  function renderZReportTab() {
    const m = computeTodayZMetrics();

    document.getElementById('z-cash-sales-lbl').textContent = R.formatIQD(m.cashSales);
    document.getElementById('z-digital-sales-lbl').textContent = R.formatIQD(m.digitalSales);
    document.getElementById('z-cash-exp-lbl').textContent = `-${R.formatIQD(m.todayCashExp)}`;
    document.getElementById('z-expected').textContent = R.formatIQD(m.expected);

    const varEl = document.getElementById('z-variance');
    varEl.textContent = `${m.variance > 0 ? '+' : ''}${R.formatIQD(m.variance)}`;
    varEl.className = `font-extrabold ${m.variance === 0 ? 'text-sage-700' : m.variance > 0 ? 'text-gold-700' : 'text-brick-700'}`;

    // Digital & Delivery Platform Settlements
    document.getElementById('fin-settlements-tbody').innerHTML = (R.state.settlements || [])
      .map((s) => {
        const fee = Math.round(s.grossAmount * ((s.commissionPct || 0) / 100));
        const net = s.grossAmount - fee;
        return `
          <tr class="hover:bg-cream/60">
            <td class="px-3 py-2.5">
              <div class="font-bold text-charcoal">${s.platform}</div>
              <div class="text-[10px] text-[#6E5A4F]">${s.type} • Ref: ${s.ref}</div>
            </td>
            <td class="px-3 py-2.5 text-end font-semibold">${R.formatIQD(s.grossAmount)}</td>
            <td class="px-3 py-2.5 text-center font-mono text-xs text-brick-700">${s.commissionPct}% (-${R.formatIQD(fee)})</td>
            <td class="px-3 py-2.5 text-end font-extrabold text-sage-700">${R.formatIQD(net)}</td>
            <td class="px-3 py-2.5 text-center">
              <button onclick="toggleSettlementStatus('${s.id}')" class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase transition ${
                s.settled ? 'bg-sage-100 text-sage-800 border border-sage-200' : 'bg-gold-100 text-gold-700 border border-gold-400/60 hover:bg-sage-700 hover:text-white'
              }">${s.settled ? `Settled (${s.settledDate})` : 'Mark Settled'}</button>
            </td>
          </tr>
        `;
      })
      .join('');

    // Historical Z-Report Closings
    document.getElementById('fin-zhistory-tbody').innerHTML = (R.state.zReports || [])
      .map(
        (z) => `
        <tr class="hover:bg-cream/60">
          <td class="px-3 py-2 font-mono text-xs font-bold text-maroon-700">${z.id}</td>
          <td class="px-3 py-2 font-mono text-[11px] text-[#6E5A4F]">${(z.closedAt || '').slice(0, 16).replace('T', ' ')}</td>
          <td class="px-3 py-2 font-semibold">${z.closedBy}</td>
          <td class="px-3 py-2 text-end font-bold text-sage-700">${R.formatIQD(z.grossSales)}</td>
          <td class="px-3 py-2 text-end font-semibold">${R.formatIQD(z.expectedCash)}</td>
          <td class="px-3 py-2 text-end font-bold">${R.formatIQD(z.countedCash)}</td>
          <td class="px-3 py-2 text-end font-extrabold ${z.variance === 0 ? 'text-sage-700' : 'text-brick-700'}">${z.variance >= 0 ? '+' : ''}${R.formatIQD(z.variance)}</td>
        </tr>
      `
      )
      .join('');
  }

  window.toggleSettlementStatus = async function (setId) {
    const s = (R.state.settlements || []).find((x) => x.id === setId);
    if (!s) return;
    s.settled = !s.settled;
    s.settledDate = s.settled ? R.TODAY_STR : '';
    await R.saveDoc('settlements', s.id, s);
    renderZReportTab();
    R.showToast(`${s.platform} marked as ${s.settled ? 'Settled' : 'Pending'}.`);
  };

  window.recalcIqdCounter = function () {
    const denoms = [25000, 10000, 5000, 1000, 500, 250];
    let total = 0;
    denoms.forEach((val) => {
      const cnt = Number(document.getElementById(`iqd-bill-${val}`)?.value) || 0;
      total += cnt * val;
    });
    document.getElementById('z-counted').value = total;
    renderZReportTab();
  };

  // =========================================================================
  // SUB-TAB 5: SUPPLIER PAYABLES & TAX / FEE SUMMARY
  // =========================================================================
  function renderPayablesTab(d) {
    const suppliers = R.state.suppliers || [];
    document.getElementById('fin-payables-tbody').innerHTML = suppliers
      .map((s) => {
        const due = s.balanceDue || 0;
        return `
          <tr class="hover:bg-cream/60">
            <td class="px-3.5 py-3">
              <div class="font-bold text-charcoal">${s.name}</div>
              <div class="text-[11px] text-[#6E5A4F]">${s.contact} • ${s.phone}</div>
            </td>
            <td class="px-3.5 py-3 text-xs font-semibold text-[#5C473B]">${s.category}</td>
            <td class="px-3.5 py-3 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-oak-50 border border-[#D6C7B8]">${s.paymentTerms}</span></td>
            <td class="px-3.5 py-3 text-end font-semibold">${R.formatIQD(s.totalSpend || 0)}</td>
            <td class="px-3.5 py-3 text-end font-extrabold ${due > 0 ? 'text-brick-700' : 'text-sage-700'}">${R.formatIQD(due)}</td>
            <td class="px-3.5 py-3 text-center">
              ${due > 0
                ? `<button onclick="openSupplierPayModal('${s.id}')" class="px-3 py-1 rounded-lg bg-sage-700 hover:bg-sage-800 text-white text-xs font-bold">Make Payment</button>`
                : `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sage-100 text-sage-800">${R.tr('Cleared')}</span>`
              }
            </td>
          </tr>
        `;
      })
      .join('');

    const totalTipsPool = (R.state.payroll || []).reduce((s, p) => s + (p.tipsShare || 0), 0);
    const totalDeliveryFees = (R.state.otherIncome || [])
      .filter((i) => i.category.toLowerCase().includes('delivery'))
      .reduce((s, i) => s + i.amount, 0);
    const totalPlatformComm = (R.state.settlements || []).reduce((s, st) => s + Math.round(st.grossAmount * ((st.commissionPct || 0) / 100)), 0);

    document.getElementById('fin-tax-sales').textContent = R.formatIQD(d.netSales);
    document.getElementById('fin-tax-tips').textContent = R.formatIQD(totalTipsPool);
    document.getElementById('fin-tax-delfee').textContent = R.formatIQD(totalDeliveryFees);
    document.getElementById('fin-tax-comm').textContent = `-${R.formatIQD(totalPlatformComm)}`;
  }

  window.openSupplierPayModal = function (supId) {
    const s = (R.state.suppliers || []).find((x) => x.id === supId);
    if (!s) return;
    document.getElementById('sp-sup-id').value = s.id;
    document.getElementById('sp-sup-info').textContent = `${s.name} (${s.code}) — Current Balance Due: ${R.formatIQD(s.balanceDue || 0)}`;
    document.getElementById('sp-amount').max = s.balanceDue || 0;
    document.getElementById('sp-amount').value = s.balanceDue || 0;
    openModal('supplier-pay-modal');
  };

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  R.initFinanceEvents = function () {
    // Date Range Listeners
    document.getElementById('fin-date-from').addEventListener('change', R.renderAccountingView);
    document.getElementById('fin-date-to').addEventListener('change', R.renderAccountingView);
    document.querySelectorAll('[data-fin-preset]').forEach((btn) => {
      btn.addEventListener('click', () => window.setFinPreset(btn.getAttribute('data-fin-preset')));
    });

    // Ledger Search & Category Filter
    document.getElementById('fin-led-search').addEventListener('input', (e) => {
      finUi.ledgerSearch = e.target.value;
      renderLedgerTab();
    });
    document.getElementById('fin-led-cat-filter').addEventListener('change', (e) => {
      finUi.ledgerCat = e.target.value;
      renderLedgerTab();
    });

    // Quick Action Buttons
    document.getElementById('fin-open-expense-btn').addEventListener('click', () => openModal('expense-modal'));
    document.getElementById('fin-open-income-btn').addEventListener('click', () => openModal('income-modal'));
    document.getElementById('fin-add-payroll-btn').addEventListener('click', () => {
      document.getElementById('pr-modal-title').textContent = 'Add Staff to Payroll';
      document.getElementById('pr-edit-id').value = '';
      document.getElementById('payroll-form').reset();
      openModal('payroll-modal');
    });

    document.getElementById('fin-pay-all-btn').addEventListener('click', async () => {
      const pending = (R.state.payroll || []).filter((p) => p.status !== 'paid');
      if (!pending.length) return R.showToast('All staff salaries are already paid!');
      let grand = 0;
      for (const p of pending) {
        const net = calcNetPayroll(p);
        p.status = 'paid';
        p.paidDate = R.TODAY_STR;
        grand += net;
        const exp = {
          id: `EXP-PAY-${String(Date.now()).slice(-4)}-${p.id.slice(-2)}`,
          timestamp: new Date().toISOString(),
          category: 'Staff Salaries',
          amount: net,
          paymentSource: 'Cash Drawer',
          vendor: p.staffName,
          note: `Batch Payroll Disbursement — ${p.staffName}`
        };
        R.state.expenses.unshift(exp);
        await R.saveDoc('expenses', exp.id, exp);
      }
      R.renderCurrentContext();
      R.showToast(`Disbursed ${pending.length} pending salaries (${R.formatIQD(grand)})!`);
    });

    // Expense Modal Form
    document.getElementById('acc-expense-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const exp = {
        id: `EXP-${String(Date.now()).slice(-5)}`,
        timestamp: new Date().toISOString(),
        category: document.getElementById('acc-exp-cat').value,
        amount: Number(document.getElementById('acc-exp-amt').value) || 0,
        paymentSource: document.getElementById('acc-exp-source').value,
        vendor: document.getElementById('acc-exp-vendor').value.trim() || 'Direct Vendor',
        note: document.getElementById('acc-exp-note').value.trim()
      };
      R.state.expenses.unshift(exp);
      await R.saveDoc('expenses', exp.id, exp);
      document.getElementById('acc-expense-form').reset();
      closeModal('expense-modal');
      R.renderCurrentContext();
      R.showToast(`Expense voucher ${exp.id} recorded (${R.formatIQD(exp.amount)})!`);
    });

    // Other Income Modal Form
    document.getElementById('income-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inc = {
        id: `INC-${String(Date.now()).slice(-5)}`,
        timestamp: new Date().toISOString(),
        category: document.getElementById('inc-cat').value,
        amount: Number(document.getElementById('inc-amt').value) || 0,
        paymentSource: document.getElementById('inc-source').value,
        note: document.getElementById('inc-note').value.trim()
      };
      R.state.otherIncome.unshift(inc);
      await R.saveDoc('other_income', inc.id, inc);
      document.getElementById('income-form').reset();
      closeModal('income-modal');
      R.renderCurrentContext();
      R.showToast(`Income recorded (+${R.formatIQD(inc.amount)})!`);
    });

    // Add / Edit Payroll Form
    document.getElementById('payroll-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('pr-edit-id').value;
      const existing = (R.state.payroll || []).find((x) => x.id === editId);
      const record = {
        id: editId || `PAY-${String(Date.now()).slice(-4)}`,
        staffName: document.getElementById('pr-name').value.trim(),
        role: document.getElementById('pr-role').value,
        baseSalary: Number(document.getElementById('pr-base').value) || 0,
        overtimeBonus: Number(document.getElementById('pr-bonus').value) || 0,
        tipsShare: Number(document.getElementById('pr-tips').value) || 0,
        advances: Number(document.getElementById('pr-advances').value) || 0,
        status: existing ? existing.status : 'pending',
        paidDate: existing ? existing.paidDate : ''
      };
      if (existing) Object.assign(existing, record);
      else R.state.payroll.push(record);
      await R.saveDoc('payroll', record.id, record);
      closeModal('payroll-modal');
      R.renderCurrentContext();
      R.showToast(`Payroll updated for ${record.staffName}!`);
    });

    // Supplier Partial / Full Payment Form
    document.getElementById('supplier-pay-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const supId = document.getElementById('sp-sup-id').value;
      const amt = Number(document.getElementById('sp-amount').value) || 0;
      const source = document.getElementById('sp-source').value;
      const sup = (R.state.suppliers || []).find((s) => s.id === supId);
      if (!sup || amt <= 0) return;

      const actualPaid = Math.min(sup.balanceDue || 0, amt);
      sup.balanceDue = Math.max(0, (sup.balanceDue || 0) - actualPaid);

      const exp = {
        id: `EXP-SUP-${String(Date.now()).slice(-4)}`,
        timestamp: new Date().toISOString(),
        category: sup.category.startsWith('Non-Food') ? 'Charcoal & Gas' : 'Meat & Groceries',
        amount: actualPaid,
        paymentSource: source,
        vendor: sup.name,
        note: `Supplier Payment (${sup.code}) — Remaining Bal: ${R.formatIQD(sup.balanceDue)}`
      };
      R.state.expenses.unshift(exp);
      await R.saveDoc('suppliers', sup.id, sup);
      await R.saveDoc('expenses', exp.id, exp);
      closeModal('supplier-pay-modal');
      R.renderCurrentContext();
      R.showToast(`Paid ${R.formatIQD(actualPaid)} to ${sup.name}!`);
    });

    // Z-Report Live Inputs
    document.getElementById('z-float').addEventListener('input', renderZReportTab);
    document.getElementById('z-safedrop').addEventListener('input', renderZReportTab);
    document.getElementById('z-counted').addEventListener('input', renderZReportTab);

    // Save Shift Closing & Print 80mm Z-Report
    const printZHandler = async (saveHistory) => {
      const m = computeTodayZMetrics();
      if (saveHistory) {
        const zDoc = {
          id: `Z-${R.TODAY_STR.replace(/-/g, '')}-${String(Date.now()).slice(-3)}`,
          closedAt: new Date().toISOString(),
          closedBy: R.state.currentUser ? R.state.currentUser.name : 'Manager',
          ordersCount: m.todayOrders.length,
          grossSales: m.grossSales,
          cashSales: m.cashSales,
          digitalSales: m.digitalSales,
          cashExpenses: m.todayCashExp,
          openingFloat: m.floatVal,
          expectedCash: m.expected,
          countedCash: m.countedVal,
          variance: m.variance
        };
        R.state.zReports.unshift(zDoc);
        await R.saveDoc('z_reports', zDoc.id, zDoc);
        renderZReportTab();
        R.showToast(`Shift closed & saved as ${zDoc.id}!`);
      }

      document.getElementById('print-modal-title').textContent = '80mm Daily Z-Report';
      document.getElementById('print-area').innerHTML = `
        <div style="text-align:center;border-bottom:2px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-weight:bold;font-size:14px;">DAILY Z-REPORT / جەردی ڕۆژانە</div>
          <div style="font-weight:bold;">Rebwar Restaurant &amp; Kebab</div>
          <div style="font-size:10px;">${new Date().toLocaleString()}</div>
          <div style="font-size:10px;">Closed By: ${R.state.currentUser ? R.state.currentUser.name : 'Cashier'}</div>
        </div>
        <div style="font-size:11px;line-height:1.65;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="display:flex;justify-content:space-between;"><span>Orders Settled:</span><span>${m.todayOrders.length}</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:bold;"><span>Total Sales:</span><span>${m.grossSales.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Cash Sales:</span><span>${m.cashSales.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Digital (FIB/FastPay):</span><span>${m.digitalSales.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Recipe COGS:</span><span>${m.cogs.toLocaleString('en-US')} IQD</span></div>
        </div>
        <div style="font-size:11px;line-height:1.65;">
          <div style="display:flex;justify-content:space-between;"><span>Opening Float:</span><span>${m.floatVal.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Cash Paid Out:</span><span>-${m.todayCashExp.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Safe Drops:</span><span>-${m.safeDropVal.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:bold;"><span>Expected Drawer:</span><span>${m.expected.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:bold;"><span>Counted Cash:</span><span>${m.countedVal.toLocaleString('en-US')} IQD</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:bold;border-top:1px solid #000;padding-top:4px;margin-top:4px;">
            <span>VARIANCE:</span><span>${m.variance >= 0 ? '+' : ''}${m.variance.toLocaleString('en-US')} IQD</span>
          </div>
        </div>
      `;
      openModal('print-modal');
    };

    document.getElementById('acc-print-z-btn').addEventListener('click', () => printZHandler(false));
    document.getElementById('fin-close-shift-btn').addEventListener('click', () => printZHandler(true));

    // CSV & JSON Exports
    document.getElementById('acc-export-csv-btn').addEventListener('click', () => {
      const rows = [['Date', 'Type', 'Ref', 'Category_Or_Method', 'Payment_Source', 'Amount_IQD', 'COGS_IQD', 'Note']];
      R.state.orders.forEach((o) => rows.push([o.timestamp, 'SALE', o.id, o.paymentMethod, o.paymentMethod, o.total, o.cogs || 0, `"${o.channel}"`]));
      R.state.otherIncome.forEach((i) => rows.push([i.timestamp, 'OTHER_INCOME', i.id, `"${i.category}"`, i.paymentSource, i.amount, 0, `"${i.note}"`]));
      R.state.expenses.forEach((e) => rows.push([e.timestamp, 'EXPENSE', e.id, `"${e.category}"`, e.paymentSource || 'Cash Drawer', -e.amount, 0, `"${e.note}"`]));
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Finance_Ledger_${R.TODAY_STR}.csv`;
      a.click();
      R.showToast('Full Finance Ledger CSV exported!');
    });

    document.getElementById('acc-export-json-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(R.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Full_Backup_${R.TODAY_STR}.json`;
      a.click();
      R.showToast('Full System JSON Backup downloaded!');
    });
  };
})(window.Rebwar);
