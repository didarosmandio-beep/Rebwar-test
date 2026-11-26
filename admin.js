/* =========================================================================
   js/admin.js — Step 5: Full Restaurant Admin Control Center
   (Staff & RBAC, Restaurant Profile & Receipts, Floor & Tables, POS Policies,
    Security Audit Log, Backup/Restore & Printer Routing)
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  const adminUi = {
    activeTab: 'staff', // 'staff' | 'profile' | 'tables' | 'policies' | 'security'
    staffRoleFilter: 'all',
    staffSearch: '',
    tableZoneFilter: 'all',
    auditCatFilter: 'all',
    auditSearch: ''
  };

  window.setAdminTab = function (tab) {
    adminUi.activeTab = tab;
    R.renderUsersView();
  };

  window.setAdminStaffRole = function (role) {
    adminUi.staffRoleFilter = role;
    renderStaffTab();
  };

  window.setAdminTableZone = function (z) {
    adminUi.tableZoneFilter = z;
    renderTablesTab();
  };

  // =========================================================================
  // VIEW 7: PRINTER & STATION ROUTING (Preserved & Connected to Audit Log)
  // =========================================================================
  R.renderPrintersView = function () {
    document.getElementById('printers-config-grid').innerHTML = R.state.printers
      .map(
        (p) => `
      <div class="bg-white p-5 rounded-2xl shadow-sm border border-[#E4D9CD] space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="font-extrabold text-sm text-charcoal">${p.nameEn}</h3>
            <p class="text-xs text-[#6E5A4F]">${p.nameKu} • Station: <strong>${p.station}</strong></p>
          </div>
          <label class="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input type="checkbox" ${p.enabled ? 'checked' : ''} onchange="updatePrinterField('${p.id}', 'enabled', this.checked)" class="w-4 h-4 accent-sage-700" />
            <span>${R.tr('Enabled')}</span>
          </label>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div class="col-span-2">
            <label class="text-[10px] font-bold text-[#6E5A4F]">${R.tr('Static LAN IP')}</label>
            <input type="text" value="${p.ip}" onchange="updatePrinterField('${p.id}', 'ip', this.value)" class="w-full mt-0.5 bg-cream border border-[#D6C7B8] rounded-lg px-2.5 py-1.5 font-mono font-bold" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-[#6E5A4F]">${R.tr('Port')}</label>
            <input type="number" value="${p.port}" onchange="updatePrinterField('${p.id}', 'port', Number(this.value))" class="w-full mt-0.5 bg-cream border border-[#D6C7B8] rounded-lg px-2.5 py-1.5 font-mono font-bold" />
          </div>
          <div>
            <label class="text-[10px] font-bold text-[#6E5A4F]">${R.tr('Copies')}</label>
            <input type="number" min="1" max="3" value="${p.copies}" onchange="updatePrinterField('${p.id}', 'copies', Number(this.value))" class="w-full mt-0.5 bg-cream border border-[#D6C7B8] rounded-lg px-2.5 py-1.5 font-bold" />
          </div>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-[#F0E6DC] text-xs">
          <label class="flex items-center gap-1.5 font-semibold text-[#5C473B]">
            <input type="checkbox" ${p.autoCut ? 'checked' : ''} onchange="updatePrinterField('${p.id}', 'autoCut', this.checked)" class="accent-maroon-600" />
            <span>${R.tr('80mm • Auto-Cut')}</span>
          </label>
          <button onclick="testPrinter('${p.id}')" class="px-3 py-1.5 rounded-lg bg-maroon-600 hover:bg-maroon-700 text-white font-bold flex items-center gap-1.5">
            <i data-lucide="printer" class="w-3.5 h-3.5"></i> ${R.tr('Test Print')}
          </button>
        </div>
      </div>
    `
      )
      .join('');
    if (window.lucide) lucide.createIcons();
  };

  window.updatePrinterField = async (id, field, val) => {
    const p = R.state.printers.find((x) => x.id === id);
    if (!p) return;
    p[field] = val;
    await R.saveDoc('printers', p.id, p);
    R.logAudit('PRINTER', `Updated ${p.nameEn} (${field} = ${val})`);
    R.showToast(`Saved printer config for ${p.nameEn}`);
  };

  window.testPrinter = (id) => {
    const p = R.state.printers.find((x) => x.id === id);
    if (!p) return;
    R.previewAndPrintKOT(
      {
        id: 'TEST-PRINT',
        station: p.station === 'cashier' ? 'grill' : p.station,
        printerName: p.nameEn,
        printerIp: p.ip,
        printerPort: p.port,
        tableLabel: 'TEST TICKET / تاقیکردنەوە',
        waiterName: R.state.currentUser.name,
        createdAt: new Date().toISOString(),
        items: [{ qty: 1, nameEn: 'Thermal Printer Connection OK', nameKu: 'پەیوەندی پرینتەر سەرکەوتووە', modifiers: [`IP: ${p.ip}:${p.port}`, '80mm Auto-Cut'] }]
      },
      false
    );
  };

  // =========================================================================
  // VIEW 8: ADMIN CONTROL CENTER MAIN RENDERER
  // =========================================================================
  R.renderUsersView = function () {
    const users = R.state.users || [];
    const tables = R.state.tables || [];
    const printers = R.state.printers || [];
    const s = R.state.settings || R.DEFAULT_SETTINGS;
    const logs = R.state.auditLogs || [];

    const activeUsers = users.filter((u) => u.active !== false).length;
    const totalSeats = tables.reduce((sum, tb) => sum + (Number(tb.seats) || (tb.isVip ? 8 : 4)), 0);
    const vipCount = tables.filter((tb) => tb.isVip).length;
    const enabledPrinters = printers.filter((p) => p.enabled).length;

    // Update 5 Admin KPIs
    document.getElementById('adm-kpi-staff').textContent = `${activeUsers} / ${users.length}`;
    document.getElementById('adm-kpi-staff-sub').textContent = `${users.length - activeUsers} suspended • 6-digit PINs`;

    document.getElementById('adm-kpi-tables').textContent = `${tables.length} Tables`;
    document.getElementById('adm-kpi-tables-sub').textContent = `${vipCount} VIP Majlis • ${totalSeats} Total Seats`;

    document.getElementById('adm-kpi-printers').textContent = `${enabledPrinters} / ${printers.length}`;
    document.getElementById('adm-kpi-printers-sub').textContent = '80mm LAN Thermal Routing';

    document.getElementById('adm-kpi-policy').textContent = `${s.taxRatePct}% Tax • ${s.maxCashierDiscountPct}% Max`;
    document.getElementById('adm-kpi-policy-sub').textContent = `Delivery: ${R.formatIQD(s.deliveryFeeIqd)}`;

    document.getElementById('adm-kpi-audits').textContent = logs.length;
    document.getElementById('adm-kpi-audits-sub').textContent = logs[0] ? `Last: ${(logs[0].timestamp || '').slice(11, 16)}` : 'No events';

    // Toggle Sub-Tabs & Panels
    ['staff', 'profile', 'tables', 'policies', 'security'].forEach((t) => {
      const btn = document.getElementById(`adm-tab-btn-${t}`);
      const panel = document.getElementById(`adm-panel-${t}`);
      if (btn) {
        btn.className = adminUi.activeTab === t
          ? 'px-3.5 py-2 rounded-xl text-xs font-extrabold bg-maroon-600 text-white shadow-sm flex items-center gap-1.5 transition whitespace-nowrap'
          : 'px-3.5 py-2 rounded-xl text-xs font-bold text-[#5C473B] hover:bg-oak-100 flex items-center gap-1.5 transition whitespace-nowrap';
      }
      if (panel) panel.classList.toggle('hidden', adminUi.activeTab !== t);
    });

    if (adminUi.activeTab === 'staff') renderStaffTab();
    if (adminUi.activeTab === 'profile') renderProfileTab();
    if (adminUi.activeTab === 'tables') renderTablesTab();
    if (adminUi.activeTab === 'policies') renderPoliciesTab();
    if (adminUi.activeTab === 'security') renderSecurityTab();

    if (window.lucide) lucide.createIcons();
  };

  // =========================================================================
  // SUB-TAB 1: STAFF ACCOUNTS & GRANULAR PERMISSIONS
  // =========================================================================
  function renderStaffTab() {
    ['all', 'owner', 'manager', 'cashier', 'waiter', 'kitchen'].forEach((r) => {
      const btn = document.getElementById(`adm-role-pill-${r}`);
      if (!btn) return;
      btn.className = adminUi.staffRoleFilter === r
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-charcoal text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const q = adminUi.staffSearch.trim().toLowerCase();
    const filtered = (R.state.users || []).filter((u) => {
      if (adminUi.staffRoleFilter !== 'all' && u.role !== adminUi.staffRoleFilter) return false;
      if (q && !`${u.name} ${u.role} ${u.phone || ''} ${u.pin}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const permKeys = ['can_void', 'can_discount', 'can_checkout', 'can_edit_inventory', 'can_view_accounting', 'can_manage_printers', 'can_manage_users'];
    const tbody = document.getElementById('users-table-body');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="11" class="px-4 py-8 text-center text-[#8C7568] font-semibold">No staff accounts match the filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((u) => {
        const isActive = u.active !== false;
        return `
          <tr class="${isActive ? 'hover:bg-cream/60' : 'bg-brick-100/25 opacity-80'} transition">
            <td class="px-3 py-3">
              <div class="font-bold text-charcoal">${u.name}</div>
              <div class="text-[10px] uppercase font-extrabold text-maroon-700">${u.role} ${u.phone ? `• <span class="font-mono text-[#6E5A4F]">${u.phone}</span>` : ''}</div>
            </td>
            <td class="px-3 py-3 text-center">
              <span class="font-mono font-extrabold text-xs px-2 py-1 rounded-lg bg-oak-50 border border-[#D6C7B8] text-charcoal">${u.pin}</span>
            </td>
            <td class="px-2 py-3 text-center">
              <button onclick="toggleUserActive('${u.id}')" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase transition ${
                isActive ? 'bg-sage-100 text-sage-800 border border-sage-200' : 'bg-brick-100 text-brick-700 border border-brick-200'
              }">${isActive ? R.tr('Active') : R.tr('Suspended')}</button>
            </td>
            ${permKeys
              .map(
                (pk) => `
              <td class="px-2 py-3 text-center">
                <input type="checkbox" ${u.perms?.[pk] ? 'checked' : ''} onchange="toggleUserPerm('${u.id}', '${pk}', this.checked)" class="w-4 h-4 accent-maroon-600 cursor-pointer" />
              </td>
            `
              )
              .join('')}
            <td class="px-3 py-3 text-center">
              <div class="flex items-center justify-center gap-1">
                <button onclick="openEditUserModal('${u.id}')" class="text-[11px] px-2 py-1 rounded-lg bg-oak-50 hover:bg-oak-200 border border-[#D6C7B8] text-charcoal font-bold">${R.tr('Edit')}</button>
                <button onclick="deleteUser('${u.id}')" class="text-[11px] px-2 py-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700 font-bold">Del</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  window.openEditUserModal = function (uid) {
    const u = R.state.users.find((x) => x.id === uid);
    if (!u) return;
    document.getElementById('user-modal-title').textContent = `Edit Staff — ${u.name}`;
    document.getElementById('u-edit-id').value = u.id;
    document.getElementById('u-name').value = u.name;
    document.getElementById('u-pin').value = u.pin;
    document.getElementById('u-phone').value = u.phone || '';
    document.getElementById('u-role').value = u.role;
    document.getElementById('u-active').checked = u.active !== false;
    openModal('user-modal');
  };

  window.toggleUserActive = async function (uid) {
    const u = R.state.users.find((x) => x.id === uid);
    if (!u) return;
    if (R.state.currentUser && R.state.currentUser.id === u.id) {
      return R.showToast('You cannot suspend your own currently logged-in account.', 'error');
    }
    u.active = u.active === false ? true : false;
    await R.saveDoc('users', u.id, u);
    R.logAudit('SECURITY', `${u.active ? 'Reactivated' : 'Suspended'} staff account: ${u.name}`);
    R.renderUsersView();
    R.showToast(`${u.name} is now ${u.active ? 'Active' : 'Suspended'}.`, u.active ? 'success' : 'warning');
  };

  window.toggleUserPerm = async (uid, key, val) => {
    const u = R.state.users.find((x) => x.id === uid);
    if (!u) return;
    u.perms = u.perms || {};
    u.perms[key] = val;
    await R.saveDoc('users', u.id, u);
    R.logAudit('PERMISSION', `Set ${key}=${val} for ${u.name}`);
    R.showToast(`Updated ${key} for ${u.name}`);
  };

  window.deleteUser = async (uid) => {
    if (R.state.users.length <= 1) return R.showToast('Cannot delete last user.', 'error');
    if (R.state.currentUser && R.state.currentUser.id === uid) return R.showToast('Cannot delete your own active session account.', 'error');
    const target = R.state.users.find((x) => x.id === uid);
    R.state.users = R.state.users.filter((x) => x.id !== uid);
    await R.removeDoc('users', uid);
    R.logAudit('SECURITY', `Deleted staff account: ${target ? target.name : uid}`);
    R.renderUsersView();
    R.showToast('Staff account deleted.', 'warning');
  };

  // =========================================================================
  // SUB-TAB 2: RESTAURANT PROFILE, OPERATING HOURS & RECEIPT BRANDING
  // =========================================================================
  function renderProfileTab() {
    const s = R.state.settings || R.DEFAULT_SETTINGS;
    document.getElementById('set-name-en').value = s.restaurantNameEn || '';
    document.getElementById('set-name-ku').value = s.restaurantNameKu || '';
    document.getElementById('set-branch').value = s.branchName || '';
    document.getElementById('set-phone').value = s.phone || '';
    document.getElementById('set-address').value = s.address || '';
    document.getElementById('set-social').value = s.socialHandle || '';
    document.getElementById('set-license').value = s.licenseNo || '';

    document.getElementById('set-open-time').value = s.openTime || '08:00';
    document.getElementById('set-close-time').value = s.closeTime || '23:30';
    document.getElementById('set-morning-cutoff').value = s.morningCutoff || '16:00';
    document.getElementById('set-rollover').value = s.businessDayRollover || '04:00';

    document.getElementById('set-rcpt-header').value = s.receiptHeaderNote || '';
    document.getElementById('set-rcpt-footer-ku').value = s.receiptFooterKu || '';
    document.getElementById('set-rcpt-footer-en').value = s.receiptFooterEn || '';
    document.getElementById('set-show-ku').checked = s.showKurdishReceipt !== false;
    document.getElementById('set-show-wifi').checked = Boolean(s.showWifiOnReceipt);
    document.getElementById('set-wifi-ssid').value = s.wifiSsid || '';
    document.getElementById('set-wifi-pass').value = s.wifiPass || '';
  }

  // =========================================================================
  // SUB-TAB 3: FLOOR PLAN, TABLES & VIP MAJLIS MANAGER
  // =========================================================================
  function renderTablesTab() {
    ['all', 'vip', 'main', 'outdoor'].forEach((z) => {
      const btn = document.getElementById(`adm-zone-pill-${z}`);
      if (!btn) return;
      btn.className = adminUi.tableZoneFilter === z
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-charcoal text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const tables = [...(R.state.tables || [])]
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
      .filter((tb) => {
        if (adminUi.tableZoneFilter === 'vip') return tb.isVip;
        if (adminUi.tableZoneFilter === 'main') return !tb.isVip && (tb.zone || 'Main Dining Hall') !== 'Outdoor / Terrace';
        if (adminUi.tableZoneFilter === 'outdoor') return (tb.zone || '') === 'Outdoor / Terrace';
        return true;
      });

    const statusBadge = {
      available: 'bg-sage-100 text-sage-800 border border-sage-200',
      occupied: 'bg-gold-100 text-gold-700 border border-gold-400/60',
      food_ready: 'bg-blue-100 text-blue-800 border border-blue-200',
      bill_requested: 'bg-brick-100 text-brick-700 border border-brick-200'
    };

    document.getElementById('adm-tables-tbody').innerHTML = tables
      .map(
        (tb) => `
        <tr class="hover:bg-cream/60">
          <td class="px-3.5 py-2.5 font-mono text-xs font-bold text-maroon-700">${tb.id.toUpperCase()}</td>
          <td class="px-3.5 py-2.5">
            <div class="font-bold text-charcoal">${tb.nameEn}</div>
            <div class="text-[11px] text-[#6E5A4F]">${tb.nameKu}</div>
          </td>
          <td class="px-3.5 py-2.5">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              tb.isVip ? 'bg-gold-100 text-gold-700 border border-gold-400/60' : 'bg-oak-50 text-[#5C473B] border border-[#D6C7B8]'
            }">${tb.zone || (tb.isVip ? 'VIP Family Majlis' : 'Main Dining Hall')}</span>
          </td>
          <td class="px-3.5 py-2.5 text-center font-extrabold text-charcoal">${tb.seats || (tb.isVip ? 8 : 4)} Seats</td>
          <td class="px-3.5 py-2.5 text-center">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${statusBadge[tb.status] || statusBadge.available}">${tb.status.replace('_', ' ')}</span>
          </td>
          <td class="px-3.5 py-2.5 text-center">
            <div class="flex items-center justify-center gap-1">
              <button onclick="openEditTableModal('${tb.id}')" class="px-2 py-1 rounded-lg bg-oak-50 hover:bg-oak-200 border border-[#D6C7B8] text-[11px] font-bold text-charcoal">${R.tr('Edit')}</button>
              <button onclick="deleteAdminTable('${tb.id}')" class="px-2 py-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700 text-[11px] font-bold">Del</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');
  }

  window.openEditTableModal = function (tid) {
    const tb = R.state.tables.find((x) => x.id === tid);
    if (!tb) return;
    document.getElementById('tbl-modal-title').textContent = `Edit ${tb.nameEn}`;
    document.getElementById('tbl-edit-id').value = tb.id;
    document.getElementById('tbl-name-en').value = tb.nameEn;
    document.getElementById('tbl-name-ku').value = tb.nameKu;
    document.getElementById('tbl-zone').value = tb.zone || (tb.isVip ? 'VIP Family Majlis' : 'Main Dining Hall');
    document.getElementById('tbl-seats').value = tb.seats || (tb.isVip ? 8 : 4);
    openModal('table-modal');
  };

  window.deleteAdminTable = async function (tid) {
    const tb = R.state.tables.find((x) => x.id === tid);
    if (!tb) return;
    if (tb.status !== 'available') {
      return R.showToast(`Cannot delete ${tb.nameEn} while it has an active order!`, 'error');
    }
    R.state.tables = R.state.tables.filter((x) => x.id !== tid);
    await R.removeDoc('tables', tid);
    R.logAudit('FLOOR', `Removed dining table: ${tb.nameEn}`);
    R.renderUsersView();
    R.showToast(`Removed ${tb.nameEn}.`, 'warning');
  };

  // =========================================================================
  // SUB-TAB 4: POS RULES, DISCOUNTS, TAX & DELIVERY POLICIES
  // =========================================================================
  function renderPoliciesTab() {
    const s = R.state.settings || R.DEFAULT_SETTINGS;
    document.getElementById('pol-max-disc').value = s.maxCashierDiscountPct ?? 10;
    document.getElementById('pol-pin-void').checked = s.requirePinForVoid !== false;
    document.getElementById('pol-pin-drawer').checked = s.requirePinForDrawer !== false;
    document.getElementById('pol-autolock').value = s.autoLockMinutes ?? 15;

    document.getElementById('pol-tax-rate').value = s.taxRatePct ?? 0;
    document.getElementById('pol-vip-service').value = s.vipServiceChargePct ?? 0;
    document.getElementById('pol-del-fee').value = s.deliveryFeeIqd ?? 3000;
    document.getElementById('pol-free-del').value = s.freeDeliveryAboveIqd ?? 50000;
    document.getElementById('pol-rounding').value = s.currencyRounding ?? 250;

    document.getElementById('pol-pay-cash').checked = s.enableCash !== false;
    document.getElementById('pol-pay-fib').checked = s.enableFib !== false;
    document.getElementById('pol-pay-fastpay').checked = s.enableFastPay !== false;
    document.getElementById('pol-pay-split').checked = s.enableSplit !== false;
    document.getElementById('pol-comm-talabat').value = s.talabatCommissionPct ?? 18;
    document.getElementById('pol-comm-toters').value = s.totersCommissionPct ?? 16;
  }

  // =========================================================================
  // SUB-TAB 5: SECURITY AUDIT LOG & BACKUP / RESTORE / RESET
  // =========================================================================
  function renderSecurityTab() {
    const logs = R.state.auditLogs || [];
    const q = adminUi.auditSearch.trim().toLowerCase();
    const filtered = logs.filter((l) => {
      if (adminUi.auditCatFilter !== 'all' && l.category !== adminUi.auditCatFilter) return false;
      if (q && !`${l.id} ${l.user} ${l.category} ${l.message}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const catBadge = {
      LOGIN: 'bg-sage-100 text-sage-800',
      SECURITY: 'bg-brick-100 text-brick-700',
      PERMISSION: 'bg-gold-100 text-gold-700',
      SETTINGS: 'bg-maroon-100 text-maroon-800',
      PRINTER: 'bg-oak-100 text-charcoal',
      FLOOR: 'bg-sage-50 text-sage-700',
      SYSTEM: 'bg-oak-100 text-[#5C473B]'
    };

    const tbody = document.getElementById('adm-audit-tbody');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-8 text-center text-[#8C7568]">No audit events match your filter.</td></tr>`;
    } else {
      tbody.innerHTML = filtered
        .slice(0, 60)
        .map(
          (l) => `
          <tr class="hover:bg-cream/60">
            <td class="px-3 py-2 font-mono text-[11px] text-[#6E5A4F]">${(l.timestamp || '').slice(0, 19).replace('T', ' ')}</td>
            <td class="px-3 py-2 font-bold text-charcoal text-xs">${l.user}</td>
            <td class="px-3 py-2"><span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${catBadge[l.category] || 'bg-oak-50'}">${l.category}</span></td>
            <td class="px-3 py-2 text-xs text-[#5C473B]">${l.message}</td>
          </tr>
        `
        )
        .join('');
    }
  }

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  R.initAdminEvents = function () {
    // Staff Search & Add User
    document.getElementById('adm-staff-search').addEventListener('input', (e) => {
      adminUi.staffSearch = e.target.value;
      renderStaffTab();
    });

    document.getElementById('open-add-user-btn').addEventListener('click', () => {
      document.getElementById('user-modal-title').textContent = 'Add Staff Account (6-Digit PIN)';
      document.getElementById('u-edit-id').value = '';
      document.getElementById('user-form').reset();
      document.getElementById('u-active').checked = true;
      openModal('user-modal');
    });

    document.getElementById('user-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('u-edit-id').value;
      const role = document.getElementById('u-role').value;
      const pinVal = document.getElementById('u-pin').value.trim();
      const nameVal = document.getElementById('u-name').value.trim();
      const phoneVal = document.getElementById('u-phone').value.trim();
      const activeVal = document.getElementById('u-active').checked;

      if (!/^\d{6}$/.test(pinVal)) return R.showToast('PIN must be exactly 6 digits.', 'error');
      const dupPin = R.state.users.find((u) => u.pin === pinVal && u.id !== editId);
      if (dupPin) return R.showToast(`PIN ${pinVal} is already used by ${dupPin.name}. Choose a unique 6-digit PIN.`, 'error');

      const defaultPerms = {
        owner: { can_void: true, can_discount: true, can_view_accounting: true, can_edit_inventory: true, can_manage_printers: true, can_checkout: true, can_manage_users: true },
        manager: { can_void: true, can_discount: true, can_view_accounting: true, can_edit_inventory: true, can_manage_printers: false, can_checkout: true, can_manage_users: false },
        cashier: { can_void: false, can_discount: false, can_view_accounting: true, can_edit_inventory: false, can_manage_printers: false, can_checkout: true, can_manage_users: false },
        waiter: { can_void: false, can_discount: false, can_view_accounting: false, can_edit_inventory: false, can_manage_printers: false, can_checkout: false, can_manage_users: false },
        kitchen: { can_void: false, can_discount: false, can_view_accounting: false, can_edit_inventory: false, can_manage_printers: false, can_checkout: false, can_manage_users: false }
      };

      const existing = R.state.users.find((x) => x.id === editId);
      if (existing) {
        const roleChanged = existing.role !== role;
        existing.name = nameVal;
        existing.pin = pinVal;
        existing.phone = phoneVal;
        existing.role = role;
        existing.active = activeVal;
        if (roleChanged) existing.perms = defaultPerms[role];
        await R.saveDoc('users', existing.id, existing);
        R.logAudit('SECURITY', `Updated staff profile & PIN for ${existing.name} (${role})`);
        R.showToast(`Updated account for ${existing.name}!`);
      } else {
        const newUser = {
          id: `usr-${Date.now()}`,
          name: nameVal,
          pin: pinVal,
          phone: phoneVal,
          role,
          active: activeVal,
          perms: defaultPerms[role]
        };
        R.state.users.push(newUser);
        await R.saveDoc('users', newUser.id, newUser);
        R.logAudit('SECURITY', `Created new staff account: ${newUser.name} (${role})`);
        R.showToast(`Created account for ${newUser.name} (6-digit PIN: ${newUser.pin})`);
      }

      closeModal('user-modal');
      R.renderUsersView();
    });

    // Save Restaurant Profile & Receipt Branding
    document.getElementById('adm-profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const s = R.state.settings || (R.state.settings = structuredClone(R.DEFAULT_SETTINGS));
      s.restaurantNameEn = document.getElementById('set-name-en').value.trim();
      s.restaurantNameKu = document.getElementById('set-name-ku').value.trim();
      s.branchName = document.getElementById('set-branch').value.trim();
      s.phone = document.getElementById('set-phone').value.trim();
      s.address = document.getElementById('set-address').value.trim();
      s.socialHandle = document.getElementById('set-social').value.trim();
      s.licenseNo = document.getElementById('set-license').value.trim();
      s.openTime = document.getElementById('set-open-time').value;
      s.closeTime = document.getElementById('set-close-time').value;
      s.morningCutoff = document.getElementById('set-morning-cutoff').value;
      s.businessDayRollover = document.getElementById('set-rollover').value;
      s.receiptHeaderNote = document.getElementById('set-rcpt-header').value.trim();
      s.receiptFooterKu = document.getElementById('set-rcpt-footer-ku').value.trim();
      s.receiptFooterEn = document.getElementById('set-rcpt-footer-en').value.trim();
      s.showKurdishReceipt = document.getElementById('set-show-ku').checked;
      s.showWifiOnReceipt = document.getElementById('set-show-wifi').checked;
      s.wifiSsid = document.getElementById('set-wifi-ssid').value.trim();
      s.wifiPass = document.getElementById('set-wifi-pass').value.trim();

      await R.saveDoc('settings', 'main', s);
      R.logAudit('SETTINGS', `Updated restaurant profile & 80mm receipt branding (${s.restaurantNameEn})`);
      R.showToast('Restaurant Profile & Receipt Branding saved!');
    });

    // Preview Sample 80mm Receipt using Live Profile Settings
    document.getElementById('adm-preview-receipt-btn').addEventListener('click', () => {
      const s = R.state.settings || R.DEFAULT_SETTINGS;
      document.getElementById('print-modal-title').textContent = 'Sample Branded 80mm Receipt';
      document.getElementById('print-area').innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          ${s.showKurdishReceipt !== false ? `<div style="font-size:14px;font-weight:bold;">${s.restaurantNameKu}</div>` : ''}
          <div style="font-size:12px;font-weight:bold;">${s.restaurantNameEn}</div>
          <div style="font-size:10px;">${s.branchName} • ${s.phone}</div>
          ${s.receiptHeaderNote ? `<div style="font-size:9px;margin-top:2px;">${s.receiptHeaderNote}</div>` : ''}
        </div>
        <div style="font-size:10px;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div><strong>Receipt:</strong> SAMPLE-80MM</div>
          <div><strong>Hours:</strong> ${s.openTime} – ${s.closeTime}</div>
          <div><strong>License:</strong> ${s.licenseNo || '—'}</div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:6px;">
          <span>2x Rebwar Special Kebab</span><strong>20,000</strong>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:bold;border-top:1px solid #000;padding-top:4px;">
          <span>TOTAL:</span><span>20,000 IQD</span>
        </div>
        <div style="text-align:center;margin-top:10px;font-size:10px;border-top:1px dashed #000;padding-top:6px;">
          ${s.showKurdishReceipt !== false ? `<div>${s.receiptFooterKu}</div>` : ''}
          <div>${s.receiptFooterEn}</div>
          ${s.showWifiOnReceipt && s.wifiSsid ? `<div style="margin-top:4px;font-size:9px;">Wi-Fi: <strong>${s.wifiSsid}</strong> | Pass: <strong>${s.wifiPass}</strong></div>` : ''}
        </div>
      `;
      openModal('print-modal');
    });

    // Floor Plan Table Add / Edit
    document.getElementById('adm-add-table-btn').addEventListener('click', () => {
      document.getElementById('tbl-modal-title').textContent = 'Add New Dining Table / VIP Majlis';
      document.getElementById('tbl-edit-id').value = '';
      document.getElementById('table-form').reset();
      document.getElementById('tbl-seats').value = 4;
      openModal('table-modal');
    });

    document.getElementById('table-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('tbl-edit-id').value;
      const nameEn = document.getElementById('tbl-name-en').value.trim();
      const nameKu = document.getElementById('tbl-name-ku').value.trim() || nameEn;
      const zone = document.getElementById('tbl-zone').value;
      const seats = Number(document.getElementById('tbl-seats').value) || 4;
      const isVip = zone === 'VIP Family Majlis';

      const existing = R.state.tables.find((x) => x.id === editId);
      if (existing) {
        existing.nameEn = nameEn;
        existing.nameKu = nameKu;
        existing.zone = zone;
        existing.seats = seats;
        existing.isVip = isVip;
        await R.saveDoc('tables', existing.id, existing);
        R.logAudit('FLOOR', `Updated table ${existing.nameEn} (${zone}, ${seats} seats)`);
      } else {
        const prefix = isVip ? 'vip' : 'tbl';
        const newTbl = {
          id: `${prefix}-${Date.now().toString().slice(-3)}`,
          nameEn,
          nameKu,
          isVip,
          zone,
          seats,
          status: 'available',
          waiterName: '',
          items: [],
          discountPct: 0,
          updatedAt: ''
        };
        R.state.tables.push(newTbl);
        await R.saveDoc('tables', newTbl.id, newTbl);
        R.logAudit('FLOOR', `Added new table: ${newTbl.nameEn} (${zone}, ${seats} seats)`);
      }
      closeModal('table-modal');
      R.renderUsersView();
      R.showToast(`Floor plan updated (${nameEn})!`);
    });

    // Save POS Policies, Tax & Delivery Rules
    document.getElementById('adm-policies-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const s = R.state.settings || (R.state.settings = structuredClone(R.DEFAULT_SETTINGS));
      s.maxCashierDiscountPct = Number(document.getElementById('pol-max-disc').value) || 0;
      s.requirePinForVoid = document.getElementById('pol-pin-void').checked;
      s.requirePinForDrawer = document.getElementById('pol-pin-drawer').checked;
      s.autoLockMinutes = Number(document.getElementById('pol-autolock').value) || 15;

      s.taxRatePct = Number(document.getElementById('pol-tax-rate').value) || 0;
      s.vipServiceChargePct = Number(document.getElementById('pol-vip-service').value) || 0;
      s.deliveryFeeIqd = Number(document.getElementById('pol-del-fee').value) || 0;
      s.freeDeliveryAboveIqd = Number(document.getElementById('pol-free-del').value) || 0;
      s.currencyRounding = Number(document.getElementById('pol-rounding').value) || 250;

      s.enableCash = document.getElementById('pol-pay-cash').checked;
      s.enableFib = document.getElementById('pol-pay-fib').checked;
      s.enableFastPay = document.getElementById('pol-pay-fastpay').checked;
      s.enableSplit = document.getElementById('pol-pay-split').checked;
      s.talabatCommissionPct = Number(document.getElementById('pol-comm-talabat').value) || 0;
      s.totersCommissionPct = Number(document.getElementById('pol-comm-toters').value) || 0;

      await R.saveDoc('settings', 'main', s);
      R.logAudit('SETTINGS', `Saved POS policies (Max Disc ${s.maxCashierDiscountPct}%, Tax ${s.taxRatePct}%, Delivery ${s.deliveryFeeIqd} IQD)`);
      R.renderUsersView();
      R.showToast('POS Rules, Tax & Delivery Policies saved!');
    });

    // Security Audit Log Filters & CSV Export
    document.getElementById('adm-audit-cat').addEventListener('change', (e) => {
      adminUi.auditCatFilter = e.target.value;
      renderSecurityTab();
    });
    document.getElementById('adm-audit-search').addEventListener('input', (e) => {
      adminUi.auditSearch = e.target.value;
      renderSecurityTab();
    });
    document.getElementById('adm-export-audit-btn').addEventListener('click', () => {
      const rows = [['ID', 'Timestamp', 'User', 'Category', 'Message']];
      (R.state.auditLogs || []).forEach((l) => rows.push([l.id, l.timestamp, `"${l.user}"`, l.category, `"${String(l.message).replace(/"/g, '""')}"`]));
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Security_Audit_${R.TODAY_STR}.csv`;
      a.click();
      R.showToast('Security Audit Log CSV exported!');
    });

    // Full JSON Backup, Import / Restore, and PIN-Protected Factory Reset
    document.getElementById('adm-backup-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(R.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Admin_Backup_${R.TODAY_STR}.json`;
      a.click();
      R.logAudit('SYSTEM', 'Exported full system JSON backup');
      R.showToast('Full system backup downloaded!');
    });

    document.getElementById('adm-restore-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.menu)) {
            return R.showToast('Invalid Rebwar backup JSON file.', 'error');
          }
          const keepUser = R.state.currentUser;
          Object.assign(R.state, parsed, { currentUser: keepUser });
          R.persistState();
          R.logAudit('SYSTEM', `Restored system state from backup file: ${file.name}`);
          R.renderCurrentContext();
          R.showToast('Backup restored successfully!');
        } catch (err) {
          R.showToast('Could not read JSON backup file.', 'error');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    document.getElementById('adm-factory-reset-btn').addEventListener('click', async () => {
      const ok = await R.requireManagerPin('Factory Reset will restore default seed data. Enter 6-digit Owner/Manager PIN to confirm.');
      if (!ok) return;
      const keepUser = R.state.currentUser;
      localStorage.removeItem(R.STORAGE_KEY);
      const fresh = R.createFreshState();
      Object.assign(R.state, fresh, { currentUser: keepUser, currentView: 'users' });
      R.logAudit('SECURITY', 'Performed PIN-authorized Factory Reset to default demo data');
      R.persistState();
      R.renderCurrentContext();
      R.showToast('System reset to clean default seed data!', 'warning');
    });
  };
})(window.Rebwar);
