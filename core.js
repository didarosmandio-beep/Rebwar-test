/* =========================================================================
   js/core.js — Core Helpers, 6-Digit Dropdown Login, RBAC Sidebar & KOT Engine
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  R.knownPrintJobIds = new Set();

  // ---- Core Helpers ----
  R.t = function (key) {
    const lang = R.state.lang;
    return (R.I18N[lang] && R.I18N[lang][key]) || R.I18N.en[key] || key;
  };

  R.tr = function (text) {
    if (!text) return text;
    if (R.state.lang !== 'ckb') {
      return (R.I18N.en && R.I18N.en[text]) || text;
    }
    if (R.I18N.ckb && R.I18N.ckb[text]) return R.I18N.ckb[text];
    const norm = String(text).replace(/\s+/g, ' ').trim();
    if (R.EN_TO_KU_MAP && R.EN_TO_KU_MAP[norm]) return R.EN_TO_KU_MAP[norm];
    return text;
  };

  R.formatIQD = function (val) {
    const n = Math.round(Number(val) || 0).toLocaleString('en-US');
    return R.state.lang === 'ckb' ? `${n} د.ع` : `${n} IQD`;
  };

  R.itemName = function (obj) {
    return R.state.lang === 'ckb' ? (obj.nameKu || obj.nameEn) : obj.nameEn;
  };

  R.stationLabel = function (st) {
    const m = R.STATION_META[st];
    if (!m) return st;
    return R.state.lang === 'ckb' ? m.ku : m.en;
  };

  R.calcRecipeCost = function (recipe) {
    return (recipe || []).reduce((sum, r) => {
      const inv = R.state.inventory.find((i) => i.id === r.invId);
      return sum + (inv ? inv.unitCost * r.qty : 0);
    }, 0);
  };

  R.isToday = function (iso) {
    if (!iso) return false;
    return iso.slice(0, 10) === R.TODAY_STR;
  };

  R.inDateRange = function (dateStr, fromStr, toStr) {
    if (!dateStr) return true;
    const d = dateStr.slice(0, 10);
    if (fromStr && d < fromStr) return false;
    if (toStr && d > toStr) return false;
    return true;
  };

  R.getStockFifoBadge = function (inv) {
    const isLow = inv.qty <= inv.min;
    if (inv.expiryDate) {
      const today = new Date(R.TODAY_STR);
      const exp = new Date(inv.expiryDate);
      const diffDays = Math.ceil((exp - today) / 86400000);
      if (diffDays < 0) {
        return { label: 'Expired (FIFO)', cls: 'bg-brick-100 text-brick-700 border border-brick-200', expiring: true, low: isLow };
      }
      if (diffDays <= 2) {
        return { label: `Exp in ${diffDays}d (FIFO)`, cls: 'bg-gold-100 text-gold-700 border border-gold-400/50', expiring: true, low: isLow };
      }
    }
    if (isLow) {
      return { label: 'Low Stock', cls: 'bg-brick-100 text-brick-700 border border-brick-200', expiring: false, low: true };
    }
    return { label: 'Healthy', cls: 'bg-sage-100 text-sage-800 border border-sage-200', expiring: false, low: false };
  };

  R.showToast = function (msg, type = 'success') {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const el = document.createElement('div');
    const bg = type === 'error' ? 'bg-brick-700' : type === 'warning' ? 'bg-gold-600' : 'bg-sage-700';
    el.className = `${bg} text-white px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-bold pointer-events-auto transition`;
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 300);
    }, 3000);
  };

  R.logAudit = function (category, message) {
    R.state.auditLogs = R.state.auditLogs || [];
    R.state.auditLogs.unshift({
      id: `AUD-${String(Date.now()).slice(-5)}`,
      timestamp: new Date().toISOString(),
      user: R.state.currentUser ? R.state.currentUser.name : 'System / Login',
      category: category || 'ADMIN',
      message
    });
    if (R.state.auditLogs.length > 200) R.state.auditLogs.length = 200;
    R.persistState();
  };

  window.openModal = function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  };

  window.closeModal = function (id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  };

  R.playKdsChime = function () {
    try {
      if (typeof Tone !== 'undefined') {
        Tone.start();
        const synth = new Tone.Synth().toDestination();
        synth.triggerAttackRelease('C5', '8n', Tone.now());
        synth.triggerAttackRelease('G5', '8n', Tone.now() + 0.16);
      }
    } catch (e) {
      console.warn('Audio chime skipped:', e);
    }
  };

  // ---- 6-Digit Manager PIN Override ----
  let mgrPinResolve = null;
  R.requireManagerPin = function (reasonText) {
    return new Promise((resolve) => {
      document.getElementById('mgr-pin-reason').textContent = reasonText;
      document.getElementById('mgr-pin-input').value = '';
      document.getElementById('mgr-pin-err').textContent = '';
      mgrPinResolve = resolve;
      openModal('mgr-pin-modal');
      setTimeout(() => document.getElementById('mgr-pin-input').focus(), 100);
    });
  };

  // ---- Bilingual LTR/RTL Switcher ----
  R.applyLanguage = function () {
    const isKu = R.state.lang === 'ckb';
    document.documentElement.lang = isKu ? 'ckb' : 'en';
    document.documentElement.dir = isKu ? 'rtl' : 'ltr';
    document.querySelectorAll('.lang-btn-text').forEach((el) => {
      el.textContent = isKu ? 'English' : 'کوردی (سۆرانی)';
    });
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = R.t(el.getAttribute('data-i18n'));
    });

    // Translate all input/textarea placeholders across index.html
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (!el.hasAttribute('data-en-ph')) {
        el.setAttribute('data-en-ph', el.getAttribute('placeholder'));
      }
      const origPh = el.getAttribute('data-en-ph');
      el.setAttribute('placeholder', isKu ? R.tr(origPh) : origPh);
    });

    // Translate all static leaf text nodes & <option> labels across index.html
    const walkText = (root) => {
      if (!root) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || ['SCRIPT', 'STYLE', 'CODE'].includes(parent.tagName)) continue;
        if (parent.closest('[data-i18n]') || parent.classList.contains('lang-btn-text')) continue;
        if (parent.closest('tbody') || parent.id === 'sidebar-nav-list' || parent.id === 'reports-sidebar-tree') continue;

        const raw = node.nodeValue;
        const trimmed = raw.replace(/\s+/g, ' ').trim();
        if (!trimmed) continue;

        if (!parent.hasAttribute('data-en-leaf') && parent.childNodes.length === 1) {
          parent.setAttribute('data-en-leaf', trimmed);
        }
        const baseEn = parent.getAttribute('data-en-leaf') || trimmed;
        if (isKu) {
          const translated = R.tr(baseEn);
          if (translated && translated !== baseEn) {
            node.nodeValue = raw.replace(node.nodeValue.trim(), translated);
          }
        } else if (parent.hasAttribute('data-en-leaf')) {
          node.nodeValue = raw.replace(node.nodeValue.trim(), baseEn);
        }
      }
    };
    walkText(document.body);

    R.renderCurrentContext();
  };

  // ---- Requirement #1: Staff Dropdown + 6-Digit Password Login ----
  let pinBuffer = '';

  R.renderLoginScreen = function () {
    const sel = document.getElementById('login-user-select');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = R.state.users
      .map((u) => `<option value="${u.id}">${u.name} — ${u.role.toUpperCase()}${u.active === false ? ' (SUSPENDED)' : ''}</option>`)
      .join('');
    if (prev && R.state.users.some((u) => u.id === prev)) {
      sel.value = prev;
    }
    updatePinDisplay();
    if (window.lucide) lucide.createIcons();
  };

  function updatePinDisplay() {
    const inp = document.getElementById('login-password-input');
    if (inp && inp.value !== pinBuffer) {
      inp.value = pinBuffer;
    }
    const dots = document.querySelectorAll('#pin-dots > div');
    dots.forEach((d, idx) => {
      d.className = idx < pinBuffer.length
        ? 'w-3.5 h-3.5 rounded-full bg-maroon-600 border-2 border-maroon-600 scale-110 transition'
        : 'w-3.5 h-3.5 rounded-full border-2 border-[#C85A32]/50 transition';
    });
  }

  function attemptPinLogin() {
    const selId = document.getElementById('login-user-select')?.value;
    const chosenUser = R.state.users.find((u) => u.id === selId);
    const errEl = document.getElementById('pin-error-msg');

    if (!chosenUser) {
      errEl.textContent = 'Please select a staff account.';
      return;
    }
    if (chosenUser.active === false) {
      errEl.textContent = `Account "${chosenUser.name}" is currently suspended by Admin.`;
      pinBuffer = '';
      updatePinDisplay();
      return;
    }
    if (pinBuffer.length !== 6) {
      errEl.textContent = 'Please enter a full 6-digit password code.';
      return;
    }
    if (chosenUser.pin !== pinBuffer) {
      errEl.textContent = `Incorrect 6-digit code for ${chosenUser.name}.`;
      pinBuffer = '';
      updatePinDisplay();
      return;
    }

    errEl.textContent = '';
    R.state.currentUser = chosenUser;
    R.logAudit('LOGIN', `Signed in as ${chosenUser.name} (${chosenUser.role.toUpperCase()})`);
    pinBuffer = '';
    updatePinDisplay();
    enterAppShell();
  }

  function enterAppShell() {
    const u = R.state.currentUser;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    document.getElementById('header-user-badge').textContent = `${u.name} (${u.role.toUpperCase()})`;

    const isLockedDevice = u.role === 'waiter' || u.role === 'kitchen';
    document.getElementById('main-sidebar').classList.toggle('hidden', isLockedDevice);
    document.getElementById('sidebar-toggle-btn').classList.toggle('hidden', isLockedDevice);
    document.getElementById('header-print-queue-btn').classList.toggle('hidden', u.role === 'waiter');

    R.buildRoleSidebar();

    if (u.role === 'waiter') window.switchView('waiter');
    else if (u.role === 'kitchen') window.switchView('kds');
    else window.switchView('dashboard');
  }

  R.buildRoleSidebar = function () {
    const u = R.state.currentUser;
    if (!u) return;
    const p = u.perms || {};
    const navItems = [
      { id: 'dashboard', icon: 'layout-dashboard', label: R.t('nav_dashboard'), show: u.role === 'owner' || u.role === 'manager' || u.role === 'cashier' },
      { id: 'reports', icon: 'file-spreadsheet', label: R.t('nav_reports'), show: p.can_view_accounting || u.role === 'owner' || u.role === 'manager' || u.role === 'cashier' },
      { id: 'pos', icon: 'monitor-smartphone', label: R.t('nav_pos'), show: p.can_checkout || u.role === 'owner' || u.role === 'manager' },
      { id: 'waiter', icon: 'tablet', label: R.t('nav_waiter'), show: u.role === 'owner' || u.role === 'manager' || u.role === 'waiter' },
      { id: 'kds', icon: 'chef-hat', label: R.t('nav_kds'), show: u.role === 'owner' || u.role === 'manager' || u.role === 'kitchen' },
      { id: 'menu', icon: 'utensils-crossed', label: R.t('nav_menu'), show: p.can_edit_inventory || u.role === 'owner' || u.role === 'manager' },
      { id: 'inventory', icon: 'package-check', label: R.t('nav_inventory'), show: p.can_edit_inventory || u.role === 'owner' || u.role === 'manager' },
      { id: 'accounting', icon: 'bar-chart-3', label: R.t('nav_accounting'), show: p.can_view_accounting || u.role === 'owner' || u.role === 'manager' },
      { id: 'shifts', icon: 'calendar-clock', label: R.t('nav_shifts'), show: u.role === 'owner' || u.role === 'manager' || u.role === 'cashier' || p.can_manage_users },
      { id: 'printers', icon: 'printer', label: R.t('nav_printers'), show: p.can_manage_printers || u.role === 'owner' },
      { id: 'users', icon: 'users', label: R.t('nav_users'), show: p.can_manage_users || u.role === 'owner' }
    ];

    const listEl = document.getElementById('sidebar-nav-list');
    if (!listEl) return;
    listEl.innerHTML = navItems
      .filter((n) => n.show)
      .map((n) => {
        const active = R.state.currentView === n.id;
        return `
          <button data-nav-id="${n.id}" onclick="switchView('${n.id}')" class="sb-nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold ${
            active ? 'sb-nav-btn-active' : 'sb-nav-btn-idle'
          }">
            <i data-lucide="${n.icon}" class="w-4 h-4 ${active ? 'text-white' : 'text-maroon-700'}"></i>
            <span>${n.label}</span>
          </button>
        `;
      })
      .join('');
    if (window.lucide) lucide.createIcons();
  };

  window.switchView = function (viewId) {
    R.state.currentView = viewId;
    document.querySelectorAll('.app-view').forEach((v) => v.classList.add('hidden'));
    const target = document.getElementById(`view-${viewId}`);
    if (target) target.classList.remove('hidden');
    R.buildRoleSidebar();
    document.getElementById('main-sidebar').classList.add('-translate-x-full', 'rtl:translate-x-full');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
    R.renderCurrentContext();
  };

  R.updateGlobalCounters = function () {
    const openTablesCount = R.state.tables.filter((tb) => tb.status !== 'available').length;
    const todaySales = R.state.orders
      .filter((o) => o.status === 'completed' && !o.excluded && R.isToday(o.timestamp))
      .reduce((s, o) => s + o.total, 0);
    const pendingPrintJobs = R.state.printQueue.filter((j) => j.status === 'pending').length;

    const elTables = document.getElementById('sb-open-tables');
    const elSales = document.getElementById('sb-today-sales');
    const elQueue = document.getElementById('header-queue-count');
    if (elTables) elTables.textContent = openTablesCount;
    if (elSales) elSales.textContent = R.formatIQD(todaySales);
    if (elQueue) elQueue.textContent = pendingPrintJobs;
  };

  R.renderCurrentContext = function () {
    if (!R.state.currentUser) {
      R.renderLoginScreen();
      return;
    }
    R.updateGlobalCounters();
    const v = R.state.currentView;
    if (v === 'dashboard' && R.renderDashboardView) R.renderDashboardView();
    if (v === 'reports' && R.renderReportsView) R.renderReportsView();
    if (v === 'waiter' && R.renderWaiterView) R.renderWaiterView();
    if (v === 'pos' && R.renderPosView) R.renderPosView();
    if (v === 'kds' && R.renderKdsView) R.renderKdsView();
    if (v === 'menu' && R.renderMenuManager) R.renderMenuManager();
    if (v === 'inventory' && R.renderInventoryView) R.renderInventoryView();
    if (v === 'accounting' && R.renderAccountingView) R.renderAccountingView();
    if (v === 'shifts' && R.renderShiftsView) R.renderShiftsView();
    if (v === 'printers' && R.renderPrintersView) R.renderPrintersView();
    if (v === 'users' && R.renderUsersView) R.renderUsersView();
    if (window.lucide) lucide.createIcons();
  };

  // ---- FIFO Batch Synchronization & Deduction Engine ----
  R.syncItemFifoExpiry = function (inv) {
    if (!inv || inv.type !== 'food') return;
    const activeBatches = (R.state.batches || [])
      .filter((b) => b.invId === inv.id && b.remainingQty > 0)
      .sort((a, b) => (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31'));
    if (activeBatches.length > 0) {
      inv.expiryDate = activeBatches[0].expiryDate;
    }
  };

  R.deductInventoryFIFO = function (invId, qtyToDeduct, movementType, ref, note) {
    const inv = R.state.inventory.find((i) => i.id === invId);
    if (!inv || qtyToDeduct <= 0) return null;

    let remaining = qtyToDeduct;
    const usedLots = [];
    if (inv.type === 'food' && Array.isArray(R.state.batches)) {
      const sortedBatches = R.state.batches
        .filter((b) => b.invId === inv.id && b.remainingQty > 0)
        .sort((a, b) => {
          const expCmp = (a.expiryDate || '9999-12-31').localeCompare(b.expiryDate || '9999-12-31');
          return expCmp !== 0 ? expCmp : (a.receivedDate || '').localeCompare(b.receivedDate || '');
        });

      for (const b of sortedBatches) {
        if (remaining <= 0) break;
        const take = Math.min(b.remainingQty, remaining);
        b.remainingQty = Math.max(0, Math.round(b.remainingQty - take));
        remaining -= take;
        usedLots.push(`${b.lotCode} (-${take}${inv.unit})`);
      }
    }

    inv.qty = Math.max(0, Math.round(inv.qty - qtyToDeduct));
    R.syncItemFifoExpiry(inv);

    const mov = {
      id: `MOV-${Date.now()}-${Math.floor(Math.random() * 90 + 10)}`,
      timestamp: new Date().toISOString(),
      invId: inv.id,
      itemName: inv.nameEn,
      type: movementType || 'pos_out',
      qty: -Math.abs(qtyToDeduct),
      unit: inv.unit,
      totalCost: Math.round(qtyToDeduct * inv.unitCost),
      supplier: inv.supplier || 'Direct',
      ref: ref || 'POS',
      note: note || (usedLots.length ? `FIFO: ${usedLots.join(', ')}` : 'Stock deduction')
    };
    R.state.stockMovements = R.state.stockMovements || [];
    R.state.stockMovements.unshift(mov);
    return inv;
  };

  // ---- KOT Splitting & Recipe BOM Stock Deduction (FIFO-Aware) ----
  R.dispatchOrderToStations = async function (items, tableLabel, waiterName, orderRef) {
    const touchedInv = new Set();
    items.forEach((item) => {
      const dish = R.state.menu.find((m) => m.id === item.menuId);
      if (dish && dish.recipe) {
        dish.recipe.forEach((r) => {
          const inv = R.deductInventoryFIFO(
            r.invId,
            r.qty * item.qty,
            'pos_out',
            orderRef || tableLabel,
            `POS: ${item.qty}x ${item.nameEn}`
          );
          if (inv) touchedInv.add(inv);
        });
      }
    });
    for (const inv of touchedInv) {
      await R.saveDoc('inventory', inv.id, inv);
    }

    const grouped = {};
    items.forEach((item) => {
      const st = item.station || 'kitchen';
      if (!grouped[st]) grouped[st] = [];
      grouped[st].push(item);
    });

    const createdJobs = [];
    for (const [station, stItems] of Object.entries(grouped)) {
      const printer = R.state.printers.find((p) => p.station === station) || {
        nameEn: station,
        ip: '192.168.1.200',
        port: 9100,
        enabled: true
      };
      const job = {
        id: `KOT-${Date.now()}-${station}`,
        type: 'KOT',
        orderRef,
        station,
        printerName: printer.nameEn,
        printerIp: printer.ip,
        printerPort: printer.port,
        tableLabel,
        waiterName,
        items: stItems,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      createdJobs.push(job);
      R.state.printQueue.unshift(job);
      R.knownPrintJobIds.add(job.id);
      await R.saveDoc('print_queue', job.id, job);
    }
    return createdJobs;
  };

  R.previewAndPrintKOT = function (job, autoTriggerPrint = false) {
    document.getElementById('print-modal-title').textContent = `KOT Ticket — ${job.printerName} (${job.printerIp})`;
    document.getElementById('print-area').innerHTML = `
      <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:6px;">
        <div style="font-size:15px;font-weight:bold;">*** KITCHEN ORDER (KOT) ***</div>
        <div style="font-size:13px;font-weight:bold;margin-top:2px;">${R.stationLabel(job.station)}</div>
        <div style="font-size:10px;">Printer: ${job.printerName} (${job.printerIp}:${job.printerPort})</div>
      </div>
      <div style="font-size:12px;font-weight:bold;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:8px;">
        <div>TABLE: ${job.tableLabel}</div>
        <div style="font-size:10px;font-weight:normal;">Waiter: ${job.waiterName} • ${new Date(job.createdAt).toLocaleTimeString()}</div>
      </div>
      <div style="font-size:13px;">
        ${(job.items || [])
          .map(
            (it) => `
          <div style="margin-bottom:8px;border-bottom:1px dotted #999;padding-bottom:4px;">
            <div style="font-weight:bold;">[ ${it.qty} ] ${it.nameEn}</div>
            <div style="font-weight:bold;">${it.nameKu || ''}</div>
            ${it.modifiers?.length ? `<div style="font-size:11px;font-weight:bold;">&gt;&gt; ${it.modifiers.join(' | ')}</div>` : ''}
            ${it.note ? `<div style="font-size:11px;">NOTE: ${it.note}</div>` : ''}
          </div>
        `
          )
          .join('')}
      </div>
      <div style="text-align:center;font-size:10px;margin-top:8px;">Job ID: ${job.id}</div>
    `;
    openModal('print-modal');
    if (autoTriggerPrint) setTimeout(() => window.print(), 350);
  };

  // ---- Core Event Bindings ----
  R.initCoreEvents = function () {
    // Manager PIN modal
    document.getElementById('mgr-pin-cancel').addEventListener('click', () => {
      closeModal('mgr-pin-modal');
      if (mgrPinResolve) mgrPinResolve(false);
    });
    document.getElementById('mgr-pin-submit').addEventListener('click', () => {
      const entered = document.getElementById('mgr-pin-input').value.trim();
      const approver = R.state.users.find((u) => u.pin === entered && (u.role === 'owner' || u.role === 'manager'));
      if (approver) {
        closeModal('mgr-pin-modal');
        R.showToast(`Approved by ${approver.name}`);
        if (mgrPinResolve) mgrPinResolve(true);
      } else {
        document.getElementById('mgr-pin-err').textContent = 'Invalid 6-digit Manager/Owner PIN (try 111111 or 222222)';
      }
    });

    // Staff dropdown & 6-digit password input
    const pwdInput = document.getElementById('login-password-input');
    document.getElementById('login-user-select').addEventListener('change', () => {
      pinBuffer = '';
      document.getElementById('pin-error-msg').textContent = '';
      updatePinDisplay();
    });
    pwdInput.addEventListener('input', (e) => {
      pinBuffer = e.target.value.replace(/\D/g, '').slice(0, 6);
      updatePinDisplay();
      if (pinBuffer.length === 6) setTimeout(attemptPinLogin, 120);
    });
    pwdInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') attemptPinLogin();
    });
    document.getElementById('login-submit-btn').addEventListener('click', attemptPinLogin);

    document.querySelectorAll('.pin-key').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (pinBuffer.length >= 6) return;
        pinBuffer += btn.getAttribute('data-pin-key');
        updatePinDisplay();
        if (pinBuffer.length === 6) setTimeout(attemptPinLogin, 120);
      });
    });

    document.getElementById('pin-clear-btn').addEventListener('click', () => {
      pinBuffer = '';
      document.getElementById('pin-error-msg').textContent = '';
      updatePinDisplay();
    });

    document.getElementById('pin-back-btn').addEventListener('click', () => {
      pinBuffer = pinBuffer.slice(0, -1);
      updatePinDisplay();
    });

    // Language switchers
    const toggleLang = () => {
      R.state.lang = R.state.lang === 'en' ? 'ckb' : 'en';
      R.applyLanguage();
    };
    document.getElementById('login-lang-btn').addEventListener('click', toggleLang);
    document.getElementById('header-lang-btn').addEventListener('click', toggleLang);

    // Logout
    document.getElementById('logout-btn').addEventListener('click', () => {
      R.state.currentUser = null;
      pinBuffer = '';
      updatePinDisplay();
      document.getElementById('app-shell').classList.add('hidden');
      document.getElementById('login-screen').classList.remove('hidden');
      R.renderLoginScreen();
    });

    // Mobile sidebar toggle
    document.getElementById('sidebar-toggle-btn').addEventListener('click', () => {
      document.getElementById('main-sidebar').classList.toggle('-translate-x-full');
      document.getElementById('main-sidebar').classList.toggle('rtl:translate-x-full');
      document.getElementById('sidebar-backdrop').classList.toggle('hidden');
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', () => {
      document.getElementById('main-sidebar').classList.add('-translate-x-full', 'rtl:translate-x-full');
      document.getElementById('sidebar-backdrop').classList.add('hidden');
    });

    // Live clock
    setInterval(() => {
      const el = document.getElementById('sb-clock');
      if (el) el.textContent = new Date().toLocaleTimeString();
      if (R.state.currentView === 'kds' && R.renderKdsView) R.renderKdsView();
    }, 1000);
  };
})(window.Rebwar);
