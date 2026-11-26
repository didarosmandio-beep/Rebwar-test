/* =========================================================================
   js/shifts.js — Step 6: Staff Shift Scheduling, Live Clock-In/Out Attendance,
   Overtime Tracking, Leave Requests & Approval Balances
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  const shiftUi = {
    activeTab: 'roster', // 'roster' | 'attendance' | 'leaves' | 'hours' | 'balances'
    weekStart: R.getWeekStartSun(R.TODAY_STR),
    attStatusFilter: 'all',
    attStaffFilter: 'all',
    leaveStatusFilter: 'all',
    leaveSearch: '',
    hrsRoleFilter: 'all',
    hrsSearch: ''
  };

  // Unified restaurant staff roster (Users + Payroll members without duplicates)
  function getAllStaffRoster() {
    const map = new Map();
    (R.state.users || []).forEach((u) => {
      if (u.role === 'owner') return; // Owner can still manage; include below if desired or keep staff focused
      map.set(u.name.toLowerCase(), {
        id: u.id,
        name: u.name,
        role: u.role.charAt(0).toUpperCase() + u.role.slice(1),
        phone: u.phone || '',
        pin: u.pin || '',
        defaultStation: u.role === 'kitchen' ? 'Skewer & Glass Grill' : u.role === 'waiter' ? 'VIP Majlis 1–4' : u.role === 'cashier' ? 'Main Hall POS' : 'Floor & Operations'
      });
    });
    (R.state.payroll || []).forEach((p) => {
      const key = p.staffName.toLowerCase();
      if (!map.has(key)) {
        const cleanId = `ext-${p.staffName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)}`;
        const existingShift = (R.state.shifts || []).find((s) => s.staffName.toLowerCase() === key);
        map.set(key, {
          id: existingShift ? existingShift.staffId : cleanId,
          name: p.staffName,
          role: p.role || 'Staff',
          phone: '',
          pin: '',
          defaultStation: p.role === 'Rider' ? 'Sulaymaniyah Delivery' : p.role === 'Waiter' ? 'Main Dining Hall' : 'Main Kitchen'
        });
      }
    });
    return Array.from(map.values());
  }

  function timeToMins(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return null;
    const [h, m] = hhmm.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  function calcDaysInclusive(fromStr, toStr) {
    if (!fromStr || !toStr) return 1;
    const d1 = new Date(fromStr + 'T12:00:00');
    const d2 = new Date(toStr + 'T12:00:00');
    const diff = Math.round((d2 - d1) / 86400000) + 1;
    return Math.max(1, diff);
  }

  function getApprovedLeaveForDate(staffId, staffName, dateStr) {
    return (R.state.leaves || []).find(
      (lv) =>
        lv.status === 'approved' &&
        (lv.staffId === staffId || lv.staffName.toLowerCase() === staffName.toLowerCase()) &&
        dateStr >= lv.fromDate &&
        dateStr <= lv.toDate
    );
  }

  function getShiftFor(staffId, staffName, dateStr) {
    return (R.state.shifts || []).find(
      (s) => s.date === dateStr && (s.staffId === staffId || s.staffName.toLowerCase() === staffName.toLowerCase())
    );
  }

  function calcShiftScheduledHours(sh) {
    if (!sh || sh.template === 'off') return 0;
    const tpl = R.SHIFT_TEMPLATES[sh.template] || R.SHIFT_TEMPLATES.morning;
    const sMins = timeToMins(sh.startTime || tpl.start);
    const eMins = timeToMins(sh.endTime || tpl.end);
    if (sMins !== null && eMins !== null && eMins > sMins) {
      return +((eMins - sMins) / 60).toFixed(2);
    }
    return tpl.hours || 8;
  }

  R.computeStaffWorkingHours = function (fromDate, toDate) {
    const roster = getAllStaffRoster();
    const shifts = (R.state.shifts || []).filter((s) => R.inDateRange(s.date, fromDate, toDate));
    const attendance = (R.state.attendance || []).filter((a) => R.inDateRange(a.date, fromDate, toDate));
    const hoursLogs = (R.state.hoursLogs || []).filter((h) => R.inDateRange(h.date, fromDate, toDate));

    return roster.map((st) => {
      const matchStaff = (obj) => obj.staffId === st.id || (obj.staffName || '').toLowerCase() === st.name.toLowerCase();

      const staffShifts = shifts.filter((s) => matchStaff(s) && s.template !== 'off' && !getApprovedLeaveForDate(st.id, st.name, s.date));
      const staffAtt = attendance.filter(matchStaff);
      const staffLogs = hoursLogs.filter(matchStaff);

      // Scheduled hours from roster (or fallback to attendance scheduledHours on dates not in roster)
      const rosterDates = new Set(staffShifts.map((s) => s.date));
      let scheduledHours = staffShifts.reduce((sum, s) => sum + calcShiftScheduledHours(s), 0);
      staffAtt.forEach((a) => {
        if (!rosterDates.has(a.date)) {
          scheduledHours += Number(a.scheduledHours) || 8;
        }
      });

      const actualWorked = staffAtt.reduce((sum, a) => sum + (Number(a.workedHours) || 0), 0);
      const attOvertime = staffAtt.reduce((sum, a) => sum + (Number(a.overtimeHours) || 0), 0);
      const attMissing = staffAtt.reduce((sum, a) => sum + (Number(a.missingHours) || 0), 0);
      const attCovered = staffAtt.reduce((sum, a) => sum + (Number(a.coveredHours) || 0), 0);
      const lateMins = staffAtt.reduce((sum, a) => sum + (Number(a.lateMins) || 0), 0);
      const lateCount = staffAtt.filter((a) => (Number(a.lateMins) || 0) > 0).length;

      const logContribution = staffLogs.filter((l) => l.type === 'contribution').reduce((sum, l) => sum + (Number(l.hours) || 0), 0);
      const logCovered = staffLogs.filter((l) => l.type === 'covered').reduce((sum, l) => sum + (Number(l.hours) || 0), 0);
      const logMissing = staffLogs.filter((l) => l.type === 'missing').reduce((sum, l) => sum + (Number(l.hours) || 0), 0);

      const coveredForSet = new Set();
      staffAtt.forEach((a) => { if (a.coveredFor) coveredForSet.add(a.coveredFor); });
      staffLogs.filter((l) => l.type === 'covered' && l.coveredFor).forEach((l) => coveredForSet.add(l.coveredFor));

      const extraContributionHours = +(attOvertime + logContribution).toFixed(2);
      const coveredHours = +(attCovered + logCovered).toFixed(2);
      const missingHours = +(attMissing + logMissing).toFixed(2);
      const totalWorkedHours = +(actualWorked + logContribution + logCovered).toFixed(2);
      const netBalanceHours = +(extraContributionHours + coveredHours - missingHours).toFixed(2);
      const attendancePct = scheduledHours > 0 ? Math.min(150, Math.round((totalWorkedHours / scheduledHours) * 100)) : (totalWorkedHours > 0 ? 100 : 0);

      return {
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        station: st.defaultStation,
        shiftsCount: staffAtt.length,
        scheduledHours: +scheduledHours.toFixed(2),
        actualWorkedHours: +actualWorked.toFixed(2),
        totalWorkedHours,
        extraContributionHours,
        coveredHours,
        coveredForList: Array.from(coveredForSet),
        missingHours,
        netBalanceHours,
        lateMins,
        lateCount,
        attendancePct
      };
    });
  };

  window.setShiftsTab = function (tab) {
    shiftUi.activeTab = tab;
    R.renderShiftsView();
  };

  window.changeRosterWeek = function (deltaDays) {
    if (deltaDays === 0) shiftUi.weekStart = R.getWeekStartSun(R.TODAY_STR);
    else shiftUi.weekStart = R.addDaysStr(shiftUi.weekStart, deltaDays);
    renderRosterTab();
  };

  window.setLeaveStatusFilter = function (st) {
    shiftUi.leaveStatusFilter = st;
    renderLeavesTab();
  };

  window.setAttStatusFilter = function (st) {
    shiftUi.attStatusFilter = st;
    renderAttendanceTab();
  };

  // =========================================================================
  // MAIN SHIFTS & LEAVES RENDERER
  // =========================================================================
  R.renderShiftsView = function () {
    const attendance = R.state.attendance || [];
    const leaves = R.state.leaves || [];
    const shifts = R.state.shifts || [];

    const onDutyNow = attendance.filter((a) => a.status === 'on_duty' && a.date === R.TODAY_STR);
    const scheduledToday = shifts.filter((s) => s.date === R.TODAY_STR && s.template !== 'off');
    const pendingLeaves = leaves.filter((l) => l.status === 'pending');
    const onLeaveToday = leaves.filter((l) => l.status === 'approved' && R.TODAY_STR >= l.fromDate && R.TODAY_STR <= l.toDate);
    const totalOvertime = attendance.reduce((s, a) => s + (Number(a.overtimeHours) || 0), 0);
    const totalLateMins = attendance.reduce((s, a) => s + (Number(a.lateMins) || 0), 0);

    // 5 KPI Cards
    document.getElementById('shf-kpi-onduty').textContent = `${onDutyNow.length} Staff`;
    document.getElementById('shf-kpi-onduty-sub').textContent = onDutyNow.length
      ? onDutyNow.slice(0, 2).map((a) => a.staffName.split(' ')[0]).join(', ') + (onDutyNow.length > 2 ? ` +${onDutyNow.length - 2}` : '')
      : 'No one clocked in yet';

    const amCnt = scheduledToday.filter((s) => s.template === 'morning').length;
    const pmCnt = scheduledToday.filter((s) => s.template === 'evening' || s.template === 'full').length;
    document.getElementById('shf-kpi-scheduled').textContent = `${scheduledToday.length} Shifts`;
    document.getElementById('shf-kpi-scheduled-sub').textContent = `AM: ${amCnt} • PM/Full: ${pmCnt}`;

    document.getElementById('shf-kpi-pending-leaves').textContent = pendingLeaves.length;
    document.getElementById('shf-kpi-onleave').textContent = `${onLeaveToday.length} Staff`;
    document.getElementById('shf-kpi-onleave-sub').textContent = onLeaveToday.length
      ? onLeaveToday.map((l) => l.staffName.split(' ')[0]).join(', ')
      : 'Full team available';

    document.getElementById('shf-kpi-overtime').textContent = `${totalOvertime.toFixed(1)} hrs`;
    document.getElementById('shf-kpi-late').textContent = `Late Total: ${totalLateMins} mins`;

    // Toggle Sub-Tabs & Panels
    ['roster', 'attendance', 'leaves', 'hours', 'balances'].forEach((t) => {
      const btn = document.getElementById(`shf-tab-btn-${t}`);
      const panel = document.getElementById(`shf-panel-${t}`);
      if (btn) {
        btn.className = shiftUi.activeTab === t
          ? 'px-3.5 py-2 rounded-xl text-xs font-extrabold bg-maroon-600 text-white shadow-sm flex items-center gap-1.5 transition whitespace-nowrap'
          : 'px-3.5 py-2 rounded-xl text-xs font-bold text-[#5C473B] hover:bg-oak-100 flex items-center gap-1.5 transition whitespace-nowrap';
      }
      if (panel) panel.classList.toggle('hidden', shiftUi.activeTab !== t);
    });

    const lvBadge = document.getElementById('shf-tab-leaves-badge');
    if (lvBadge) {
      lvBadge.textContent = pendingLeaves.length;
      lvBadge.classList.toggle('hidden', pendingLeaves.length === 0);
    }

    if (shiftUi.activeTab === 'roster') renderRosterTab();
    if (shiftUi.activeTab === 'attendance') renderAttendanceTab();
    if (shiftUi.activeTab === 'leaves') renderLeavesTab();
    if (shiftUi.activeTab === 'hours') renderHoursReportTab();
    if (shiftUi.activeTab === 'balances') renderBalancesTab();

    if (window.lucide) lucide.createIcons();
  };

  // =========================================================================
  // SUB-TAB 1: WEEKLY SHIFT ROSTER (SUN – SAT GRID)
  // =========================================================================
  function renderRosterTab() {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekDates = [];
    for (let i = 0; i < 7; i++) {
      weekDates.push(R.addDaysStr(shiftUi.weekStart, i));
    }

    document.getElementById('shf-week-range-lbl').textContent = `${weekDates[0]}  →  ${weekDates[6]}`;

    const thead = document.getElementById('shf-roster-thead');
    thead.innerHTML = `
      <tr>
        <th class="px-3.5 py-3 text-start min-w-[175px]">Staff &amp; Role</th>
        ${weekDates
          .map((dt, idx) => {
            const isToday = dt === R.TODAY_STR;
            return `
              <th class="px-2 py-3 text-center min-w-[110px] ${isToday ? 'bg-maroon-600 text-white' : ''}">
                <div class="text-[11px] font-extrabold">${R.tr(dayNames[idx])}</div>
                <div class="text-[10px] font-mono opacity-85">${dt.slice(5)}</div>
              </th>
            `;
          })
          .join('')}
        <th class="px-3 py-3 text-center w-20">Hrs</th>
      </tr>
    `;

    const roster = getAllStaffRoster();
    const tbody = document.getElementById('shf-roster-tbody');
    tbody.innerHTML = roster
      .map((st) => {
        let weekHours = 0;
        const cells = weekDates
          .map((dt) => {
            const approvedLeave = getApprovedLeaveForDate(st.id, st.name, dt);
            const sh = getShiftFor(st.id, st.name, dt);

            if (approvedLeave) {
              return `
                <td class="p-1.5 text-center align-middle">
                  <button type="button" onclick="openShiftAssignModal('${st.id}', '${dt}')" class="w-full p-2 rounded-xl bg-brick-100 text-brick-700 border border-brick-200 text-[10px] font-extrabold leading-tight hover:opacity-90 transition">
                    <div>${R.tr("On Leave")}</div>
                    <div class="font-semibold opacity-80 truncate">${approvedLeave.type.split(' ')[0]}</div>
                  </button>
                </td>
              `;
            }

            const tplId = sh ? sh.template : 'off';
            const tpl = R.SHIFT_TEMPLATES[tplId] || R.SHIFT_TEMPLATES.off;
            if (tplId !== 'off') {
              const sMins = timeToMins(sh?.startTime || tpl.start);
              const eMins = timeToMins(sh?.endTime || tpl.end);
              if (sMins !== null && eMins !== null && eMins > sMins) {
                weekHours += (eMins - sMins) / 60;
              } else {
                weekHours += tpl.hours;
              }
            }

            return `
              <td class="p-1.5 text-center align-middle">
                <button type="button" onclick="openShiftAssignModal('${st.id}', '${dt}')" class="w-full p-2 rounded-xl ${tpl.cls} text-[10px] font-extrabold leading-tight hover:ring-2 hover:ring-maroon-600/40 transition">
                  <div>${R.tr(tpl.label)}</div>
                  <div class="font-mono font-semibold text-[9px] mt-0.5">${tplId === 'off' ? '—' : `${sh?.startTime || tpl.start}–${sh?.endTime || tpl.end}`}</div>
                </button>
              </td>
            `;
          })
          .join('');

        return `
          <tr class="hover:bg-cream/50 transition">
            <td class="px-3.5 py-2.5">
              <div class="font-bold text-xs text-charcoal">${st.name}</div>
              <div class="text-[10px] text-[#6E5A4F]">${st.role} • ${st.defaultStation}</div>
            </td>
            ${cells}
            <td class="px-3 py-2.5 text-center font-mono font-extrabold text-xs ${weekHours > 48 ? 'text-maroon-700' : 'text-sage-700'}">${weekHours.toFixed(1)}h</td>
          </tr>
        `;
      })
      .join('');
  }

  window.openShiftAssignModal = function (staffId, dateStr) {
    const roster = getAllStaffRoster();
    const st = roster.find((x) => x.id === staffId) || roster[0];
    if (!st) return;

    const existing = getShiftFor(st.id, st.name, dateStr);
    const tplId = existing ? existing.template : 'morning';
    const tpl = R.SHIFT_TEMPLATES[tplId] || R.SHIFT_TEMPLATES.morning;

    document.getElementById('sa-staff-id').value = st.id;
    document.getElementById('sa-staff-name').value = st.name;
    document.getElementById('sa-staff-role').value = st.role;
    document.getElementById('sa-date').value = dateStr;
    document.getElementById('sa-header-info').textContent = `${st.name} (${st.role}) • Date: ${dateStr}`;
    document.getElementById('sa-template').value = tplId;
    document.getElementById('sa-start').value = existing?.startTime || tpl.start;
    document.getElementById('sa-end').value = existing?.endTime || tpl.end;
    document.getElementById('sa-station').value = existing?.station || st.defaultStation;
    document.getElementById('sa-notes').value = existing?.notes || '';
    toggleShiftTimeFields(tplId);
    openModal('shift-assign-modal');
  };

  function toggleShiftTimeFields(tplId) {
    const isOff = tplId === 'off';
    document.getElementById('sa-times-wrap').classList.toggle('opacity-40', isOff);
    document.getElementById('sa-start').disabled = isOff;
    document.getElementById('sa-end').disabled = isOff;
  }

  // =========================================================================
  // SUB-TAB 2: LIVE ATTENDANCE & CLOCK-IN / CLOCK-OUT KIOSK
  // =========================================================================
  function renderAttendanceTab() {
    const roster = getAllStaffRoster();

    // Populate Kiosk Staff Dropdown & Filter Dropdown
    const kioskSel = document.getElementById('att-kiosk-staff');
    const prevKiosk = kioskSel.value;
    kioskSel.innerHTML = roster
      .map((st) => {
        const activeRec = (R.state.attendance || []).find((a) => a.date === R.TODAY_STR && a.status === 'on_duty' && (a.staffId === st.id || a.staffName === st.name));
        return `<option value="${st.id}">${st.name} (${st.role})${activeRec ? ' — ON DUTY' : ''}</option>`;
      })
      .join('');
    if (prevKiosk && roster.some((x) => x.id === prevKiosk)) kioskSel.value = prevKiosk;
    updateKioskStatusPreview();

    const filterSel = document.getElementById('att-staff-filter');
    filterSel.innerHTML = `<option value="all">All Staff</option>` +
      roster.map((st) => `<option value="${st.name}" ${shiftUi.attStaffFilter === st.name ? 'selected' : ''}>${st.name}</option>`).join('');

    ['all', 'on_duty', 'completed', 'late'].forEach((st) => {
      const btn = document.getElementById(`att-pill-${st}`);
      if (!btn) return;
      btn.className = shiftUi.attStatusFilter === st
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-charcoal text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const from = document.getElementById('att-date-from')?.value || '';
    const to = document.getElementById('att-date-to')?.value || '';

    const filtered = [...(R.state.attendance || [])]
      .sort((a, b) => `${b.date} ${b.clockIn}`.localeCompare(`${a.date} ${a.clockIn}`))
      .filter((a) => {
        if (!R.inDateRange(a.date, from, to)) return false;
        if (shiftUi.attStaffFilter !== 'all' && a.staffName !== shiftUi.attStaffFilter) return false;
        if (shiftUi.attStatusFilter === 'on_duty' && a.status !== 'on_duty') return false;
        if (shiftUi.attStatusFilter === 'completed' && a.status !== 'completed') return false;
        if (shiftUi.attStatusFilter === 'late' && !(a.lateMins > 0)) return false;
        return true;
      });

    const tbody = document.getElementById('att-table-body');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-8 text-center text-[#8C7568] font-semibold">No attendance records found for this range.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((a) => {
        const isLive = a.status === 'on_duty';
        const statusPill = isLive
          ? (a.onBreak ? 'bg-gold-100 text-gold-700 border border-gold-400/60' : 'bg-sage-100 text-sage-800 border border-sage-200')
          : 'bg-oak-50 text-[#5C473B] border border-[#D6C7B8]';
        const statusTxt = isLive ? (a.onBreak ? R.tr('On Break') : R.tr('On Duty')) : R.tr('Completed');

        return `
          <tr class="hover:bg-cream/60">
            <td class="px-3 py-2.5 font-mono text-xs text-[#6E5A4F]">${a.date}</td>
            <td class="px-3 py-2.5">
              <div class="font-bold text-charcoal text-xs">${a.staffName}</div>
              <div class="text-[10px] text-[#6E5A4F]">${a.role} • ${a.station}</div>
            </td>
            <td class="px-3 py-2.5 text-center font-mono text-xs font-bold text-charcoal">
              ${a.clockIn || '—'}
              ${a.lateMins > 0 ? `<div class="text-[10px] text-brick-700 font-extrabold">Late +${a.lateMins}m</div>` : `<div class="text-[10px] text-sage-700">On Time</div>`}
            </td>
            <td class="px-3 py-2.5 text-center font-mono text-xs font-bold">${a.clockOut || '<span class="text-sage-700">Active</span>'}</td>
            <td class="px-3 py-2.5 text-center text-xs text-[#5C473B]">${a.breakMins || 0}m</td>
            <td class="px-3 py-2.5 text-end font-mono font-extrabold text-xs text-charcoal">${a.workedHours ? `${Number(a.workedHours).toFixed(2)}h` : '—'}</td>
            <td class="px-3 py-2.5 text-end font-mono font-extrabold text-xs ${a.overtimeHours > 0 ? 'text-maroon-700' : 'text-[#8C7568]'}">${a.overtimeHours > 0 ? `+${Number(a.overtimeHours).toFixed(2)}h` : '—'}</td>
            <td class="px-3 py-2.5 text-center">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${statusPill}">${statusTxt}</span>
            </td>
            <td class="px-3 py-2.5 text-center">
              <div class="flex items-center justify-center gap-1">
                ${isLive ? `<button onclick="quickClockOutRecord('${a.id}')" class="px-2 py-1 rounded-lg bg-maroon-600 hover:bg-maroon-700 text-white text-[10px] font-bold">Clock Out</button>` : ''}
                <button onclick="deleteAttendanceRecord('${a.id}')" class="p-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
    if (window.lucide) lucide.createIcons();
  }

  function updateKioskStatusPreview() {
    const staffId = document.getElementById('att-kiosk-staff')?.value;
    const roster = getAllStaffRoster();
    const st = roster.find((x) => x.id === staffId);
    if (!st) return;

    const active = (R.state.attendance || []).find((a) => a.date === R.TODAY_STR && a.status === 'on_duty' && (a.staffId === st.id || a.staffName === st.name));
    const sched = getShiftFor(st.id, st.name, R.TODAY_STR);

    const pill = document.getElementById('att-kiosk-status');
    const inBtn = document.getElementById('att-clock-in-btn');
    const brkBtn = document.getElementById('att-break-btn');
    const outBtn = document.getElementById('att-clock-out-btn');

    if (active) {
      pill.textContent = active.onBreak
        ? `ON BREAK (In: ${active.clockIn} • Break: ${active.breakMins}m)`
        : `CLOCKED IN at ${active.clockIn} • ${active.station}`;
      pill.className = 'text-xs font-extrabold px-3 py-1.5 rounded-xl bg-sage-100 text-sage-800 border border-sage-200';
      inBtn.disabled = true;
      inBtn.classList.add('opacity-40', 'cursor-not-allowed');
      brkBtn.disabled = false;
      brkBtn.classList.remove('opacity-40', 'cursor-not-allowed');
      brkBtn.textContent = active.onBreak ? R.tr('End Break') + ' (+15m)' : R.tr('Start Break');
      outBtn.disabled = false;
      outBtn.classList.remove('opacity-40', 'cursor-not-allowed');
    } else {
      const schTxt = sched && sched.template !== 'off' ? `Scheduled: ${sched.startTime}–${sched.endTime}` : 'No shift scheduled today';
      pill.textContent = `NOT CLOCKED IN • ${schTxt}`;
      pill.className = 'text-xs font-bold px-3 py-1.5 rounded-xl bg-oak-50 text-[#5C473B] border border-[#D6C7B8]';
      inBtn.disabled = false;
      inBtn.classList.remove('opacity-40', 'cursor-not-allowed');
      brkBtn.disabled = true;
      brkBtn.classList.add('opacity-40', 'cursor-not-allowed');
      brkBtn.textContent = R.tr('Start Break');
      outBtn.disabled = true;
      outBtn.classList.add('opacity-40', 'cursor-not-allowed');
    }
  }

  function finishAttendanceRecord(rec) {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    rec.clockOut = hhmm;
    rec.onBreak = false;
    rec.status = 'completed';

    const inM = timeToMins(rec.clockIn);
    const outM = timeToMins(hhmm);
    if (inM !== null && outM !== null) {
      let span = outM - inM;
      if (span < 0) span += 24 * 60;
      const netMins = Math.max(0, span - (Number(rec.breakMins) || 0));
      const hrs = +(netMins / 60).toFixed(2);
      const schedHrs = Number(rec.scheduledHours) || 8;
      rec.workedHours = hrs;
      rec.overtimeHours = hrs > schedHrs ? +(hrs - schedHrs).toFixed(2) : 0;
      rec.missingHours = hrs < schedHrs ? +(schedHrs - hrs).toFixed(2) : 0;
    }
    return rec;
  }

  window.quickClockOutRecord = async function (attId) {
    const rec = (R.state.attendance || []).find((a) => a.id === attId);
    if (!rec || rec.status !== 'on_duty') return;
    finishAttendanceRecord(rec);
    await R.saveDoc('attendance', rec.id, rec);
    R.logAudit('SHIFTS', `${rec.staffName} clocked out at ${rec.clockOut} (${rec.workedHours}h worked)`);
    R.renderShiftsView();
    R.showToast(`${rec.staffName} clocked out (${rec.workedHours} hrs worked)!`);
  };

  window.deleteAttendanceRecord = async function (attId) {
    R.state.attendance = (R.state.attendance || []).filter((a) => a.id !== attId);
    await R.removeDoc('attendance', attId);
    R.renderShiftsView();
    R.showToast('Attendance log deleted.', 'warning');
  };

  // =========================================================================
  // SUB-TAB 3: LEAVE REQUESTS & APPROVALS
  // =========================================================================
  function renderLeavesTab() {
    ['all', 'pending', 'approved', 'rejected'].forEach((st) => {
      const btn = document.getElementById(`lv-pill-${st}`);
      if (!btn) return;
      btn.className = shiftUi.leaveStatusFilter === st
        ? 'px-3 py-1.5 rounded-lg text-xs font-extrabold bg-charcoal text-white transition'
        : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-cream text-[#5C473B] border border-[#D6C7B8] hover:bg-oak-100 transition';
    });

    const q = shiftUi.leaveSearch.trim().toLowerCase();
    const filtered = [...(R.state.leaves || [])]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .filter((lv) => {
        if (shiftUi.leaveStatusFilter !== 'all' && lv.status !== shiftUi.leaveStatusFilter) return false;
        if (q && !`${lv.id} ${lv.staffName} ${lv.type} ${lv.reason} ${lv.coverBy || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });

    const badgeMap = {
      pending: 'bg-gold-100 text-gold-700 border border-gold-400/60',
      approved: 'bg-sage-100 text-sage-800 border border-sage-200',
      rejected: 'bg-brick-100 text-brick-700 border border-brick-200'
    };
    const statusLabelMap = { pending: R.tr('Pending'), approved: R.tr('Approved'), rejected: R.tr('Rejected') };

    const tbody = document.getElementById('lv-table-body');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-8 text-center text-[#8C7568] font-semibold">No leave requests match this filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (lv) => `
        <tr class="hover:bg-cream/60">
          <td class="px-3.5 py-2.5 font-mono text-xs font-bold text-maroon-700">${lv.id}</td>
          <td class="px-3.5 py-2.5">
            <div class="font-bold text-charcoal text-xs">${lv.staffName}</div>
            <div class="text-[10px] text-[#6E5A4F]">${lv.role}</div>
          </td>
          <td class="px-3.5 py-2.5">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-oak-50 border border-[#D6C7B8] text-[#5C473B]">${R.tr(lv.type)}</span>
          </td>
          <td class="px-3.5 py-2.5 font-mono text-xs">
            <div class="font-bold text-charcoal">${lv.fromDate} → ${lv.toDate}</div>
            <div class="text-[10px] text-maroon-700 font-extrabold">${lv.days} Day${lv.days === 1 ? '' : 's'}</div>
          </td>
          <td class="px-3.5 py-2.5 text-xs text-[#5C473B]">
            <div>${lv.reason}</div>
            ${lv.coverBy ? `<div class="text-[10px] text-sage-700 font-bold mt-0.5">Coverage: ${lv.coverBy}</div>` : ''}
          </td>
          <td class="px-3.5 py-2.5 text-center">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${badgeMap[lv.status] || badgeMap.pending}">${statusLabelMap[lv.status] || R.tr(lv.status)}</span>
            ${lv.approvedBy ? `<div class="text-[9px] text-[#6E5A4F] mt-0.5">By ${lv.approvedBy}</div>` : ''}
          </td>
          <td class="px-3.5 py-2.5 text-center">
            <div class="flex items-center justify-center gap-1">
              ${lv.status === 'pending' ? `
                <button onclick="decideLeaveRequest('${lv.id}', 'approved')" class="px-2 py-1 rounded-lg bg-sage-700 hover:bg-sage-800 text-white text-[10px] font-bold">${R.tr('Approve')}</button>
                <button onclick="decideLeaveRequest('${lv.id}', 'rejected')" class="px-2 py-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700 text-[10px] font-bold">${R.tr('Reject')}</button>
              ` : `
                <button onclick="deleteLeaveRequest('${lv.id}')" class="p-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
              `}
            </div>
          </td>
        </tr>
      `
      )
      .join('');
    if (window.lucide) lucide.createIcons();
  }

  window.decideLeaveRequest = async function (lvId, decision) {
    const u = R.state.currentUser;
    if (!u || (u.role !== 'owner' && u.role !== 'manager')) {
      const ok = await R.requireManagerPin(`Only Owner or Manager can ${decision === 'approved' ? 'approve' : 'reject'} staff leave requests.`);
      if (!ok) return;
    }
    const lv = (R.state.leaves || []).find((x) => x.id === lvId);
    if (!lv) return;
    lv.status = decision;
    lv.approvedBy = u ? u.name : 'Manager';
    await R.saveDoc('leaves', lv.id, lv);
    R.logAudit('SHIFTS', `${decision.toUpperCase()} leave ${lv.id} for ${lv.staffName} (${lv.fromDate} to ${lv.toDate})`);
    R.renderShiftsView();
    R.showToast(`Leave ${lv.id} for ${lv.staffName} ${decision}!`, decision === 'approved' ? 'success' : 'warning');
  };

  window.deleteLeaveRequest = async function (lvId) {
    R.state.leaves = (R.state.leaves || []).filter((x) => x.id !== lvId);
    await R.removeDoc('leaves', lvId);
    R.renderShiftsView();
    R.showToast('Leave record deleted.', 'warning');
  };

  // =========================================================================
  // SUB-TAB 4: TOTAL WORKING HOURS, CONTRIBUTION, COVERED & MISSING REPORT
  // =========================================================================
  window.setHoursPreset = function (preset) {
    const fromEl = document.getElementById('hrs-date-from');
    const toEl = document.getElementById('hrs-date-to');
    if (!fromEl || !toEl) return;
    toEl.value = R.TODAY_STR;
    if (preset === 'today') fromEl.value = R.TODAY_STR;
    else if (preset === 'week') fromEl.value = R.offsetDateStr(-6);
    else if (preset === 'month') fromEl.value = R.offsetDateStr(-29);
    else fromEl.value = '';
    renderHoursReportTab();
  };

  function renderHoursReportTab() {
    const from = document.getElementById('hrs-date-from')?.value || '';
    const to = document.getElementById('hrs-date-to')?.value || '';
    const q = shiftUi.hrsSearch.trim().toLowerCase();

    const summary = R.computeStaffWorkingHours(from, to).filter((row) => {
      if (shiftUi.hrsRoleFilter !== 'all' && !row.role.toLowerCase().includes(shiftUi.hrsRoleFilter.toLowerCase())) return false;
      if (q && !`${row.staffName} ${row.role} ${row.station} ${row.coveredForList.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const totSched = summary.reduce((s, r) => s + r.scheduledHours, 0);
    const totWorked = summary.reduce((s, r) => s + r.totalWorkedHours, 0);
    const totExtra = summary.reduce((s, r) => s + r.extraContributionHours, 0);
    const totCovered = summary.reduce((s, r) => s + r.coveredHours, 0);
    const totMissing = summary.reduce((s, r) => s + r.missingHours, 0);
    const totNet = +(totExtra + totCovered - totMissing).toFixed(2);

    // 5 Report KPIs
    document.getElementById('hrs-kpi-sched').textContent = `${totSched.toFixed(1)}h`;
    document.getElementById('hrs-kpi-worked').textContent = `${totWorked.toFixed(1)}h`;
    document.getElementById('hrs-kpi-extra').textContent = `+${totExtra.toFixed(1)}h`;
    document.getElementById('hrs-kpi-covered').textContent = `+${totCovered.toFixed(1)}h`;
    document.getElementById('hrs-kpi-missing').textContent = `-${totMissing.toFixed(1)}h`;

    const tbody = document.getElementById('hrs-summary-tbody');
    if (!summary.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-8 text-center text-[#8C7568] font-semibold">No staff working hour records match this filter.</td></tr>`;
    } else {
      tbody.innerHTML = summary
        .map((r) => {
          const netCls = r.netBalanceHours > 0
            ? 'bg-sage-100 text-sage-800 border border-sage-200'
            : r.netBalanceHours < 0
            ? 'bg-brick-100 text-brick-700 border border-brick-200'
            : 'bg-oak-50 text-[#5C473B] border border-[#D6C7B8]';

          return `
            <tr class="hover:bg-cream/60 transition">
              <td class="px-3.5 py-3">
                <div class="font-bold text-charcoal text-xs">${r.staffName}</div>
                <div class="text-[10px] text-[#6E5A4F]">${r.role} • ${r.shiftsCount} shifts logged</div>
              </td>
              <td class="px-3 py-3 text-end font-mono text-xs font-semibold text-[#5C473B]">${r.scheduledHours.toFixed(1)}h</td>
              <td class="px-3 py-3 text-end">
                <div class="font-mono text-xs font-extrabold text-charcoal">${r.totalWorkedHours.toFixed(1)}h</div>
                <div class="text-[10px] text-[#6E5A4F]">${r.attendancePct}% of sched</div>
              </td>
              <td class="px-3 py-3 text-end font-mono text-xs font-extrabold ${r.extraContributionHours > 0 ? 'text-sage-700' : 'text-[#8C7568]'}">
                ${r.extraContributionHours > 0 ? `+${r.extraContributionHours.toFixed(2)}h` : '0.0h'}
              </td>
              <td class="px-3 py-3 text-end">
                <div class="font-mono text-xs font-extrabold ${r.coveredHours > 0 ? 'text-gold-700' : 'text-[#8C7568]'}">${r.coveredHours > 0 ? `+${r.coveredHours.toFixed(2)}h` : '0.0h'}</div>
                ${r.coveredForList.length ? `<div class="text-[10px] text-gold-700 truncate max-w-[140px] ms-auto" title="${r.coveredForList.join(', ')}">For: ${r.coveredForList.join(', ')}</div>` : ''}
              </td>
              <td class="px-3 py-3 text-end">
                <div class="font-mono text-xs font-extrabold ${r.missingHours > 0 ? 'text-brick-700' : 'text-[#8C7568]'}">${r.missingHours > 0 ? `-${r.missingHours.toFixed(2)}h` : '0.0h'}</div>
                ${r.lateMins > 0 ? `<div class="text-[10px] text-brick-700">${r.lateCount}x late (${r.lateMins}m)</div>` : ''}
              </td>
              <td class="px-3 py-3 text-center">
                <span class="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-extrabold ${netCls}">
                  ${r.netBalanceHours > 0 ? '+' : ''}${r.netBalanceHours.toFixed(2)}h
                </span>
              </td>
              <td class="px-3 py-3 text-center">
                <button type="button" onclick="openHoursLogModal('${r.staffId}')" class="px-2.5 py-1 rounded-lg bg-oak-50 hover:bg-maroon-600 hover:text-white border border-[#D6C7B8] text-[11px] font-bold text-charcoal transition">+ Log</button>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    document.getElementById('hrs-summary-tfoot').innerHTML = `
      <tr>
        <td class="px-3.5 py-2.5 text-xs uppercase text-[#5C473B]">Restaurant Totals (${summary.length} Staff):</td>
        <td class="px-3 py-2.5 text-end font-mono text-xs">${totSched.toFixed(1)}h</td>
        <td class="px-3 py-2.5 text-end font-mono text-xs text-charcoal">${totWorked.toFixed(1)}h</td>
        <td class="px-3 py-2.5 text-end font-mono text-xs text-sage-700">+${totExtra.toFixed(2)}h</td>
        <td class="px-3 py-2.5 text-end font-mono text-xs text-gold-700">+${totCovered.toFixed(2)}h</td>
        <td class="px-3 py-2.5 text-end font-mono text-xs text-brick-700">-${totMissing.toFixed(2)}h</td>
        <td class="px-3 py-2.5 text-center font-mono text-xs ${totNet >= 0 ? 'text-sage-700' : 'text-brick-700'}">${totNet >= 0 ? '+' : ''}${totNet.toFixed(2)}h</td>
        <td></td>
      </tr>
    `;

    // Detailed Contribution, Coverage & Missing Hours Log
    const logs = [...(R.state.hoursLogs || [])]
      .filter((l) => R.inDateRange(l.date, from, to))
      .sort((a, b) => `${b.date} ${b.createdAt || ''}`.localeCompare(`${a.date} ${a.createdAt || ''}`));

    const typeMeta = {
      contribution: { label: 'Extra Contribution', cls: 'bg-sage-100 text-sage-800 border border-sage-200', sign: '+' },
      covered: { label: 'Covered Shift', cls: 'bg-gold-100 text-gold-700 border border-gold-400/60', sign: '+' },
      missing: { label: 'Missing / Deficit', cls: 'bg-brick-100 text-brick-700 border border-brick-200', sign: '-' }
    };

    document.getElementById('hrs-logs-tbody').innerHTML = logs.length
      ? logs
          .map((l) => {
            const m = typeMeta[l.type] || typeMeta.contribution;
            return `
              <tr class="hover:bg-cream/60">
                <td class="px-3 py-2 font-mono text-[11px] text-[#6E5A4F]">${l.date}</td>
                <td class="px-3 py-2 font-bold text-charcoal text-xs">${l.staffName} <span class="text-[10px] font-normal text-[#6E5A4F]">(${l.role})</span></td>
                <td class="px-3 py-2"><span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${m.cls}">${m.label}</span></td>
                <td class="px-3 py-2 text-end font-mono font-extrabold text-xs ${l.type === 'missing' ? 'text-brick-700' : l.type === 'covered' ? 'text-gold-700' : 'text-sage-700'}">${m.sign}${Number(l.hours).toFixed(2)}h</td>
                <td class="px-3 py-2 text-xs text-[#5C473B]">${l.coveredFor ? `<strong class="text-charcoal">For ${l.coveredFor}:</strong> ` : ''}${l.reason}</td>
                <td class="px-3 py-2 text-center">
                  <button type="button" onclick="deleteHoursLog('${l.id}')" class="p-1 rounded-lg bg-brick-100 hover:bg-brick-200 text-brick-700"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                </td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="6" class="px-3 py-6 text-center text-[#8C7568]">No manual extra contribution, coverage, or missing hour entries in this range.</td></tr>`;

    if (window.lucide) lucide.createIcons();
  }

  window.openHoursLogModal = function (preStaffId) {
    const roster = getAllStaffRoster();
    const staffSel = document.getElementById('hl-staff');
    const coverSel = document.getElementById('hl-covered-for');
    staffSel.innerHTML = roster.map((st) => `<option value="${st.id}">${st.name} (${st.role})</option>`).join('');
    coverSel.innerHTML = `<option value="">— Select Colleague Covered —</option>` +
      roster.map((st) => `<option value="${st.name}">${st.name} (${st.role})</option>`).join('');
    if (preStaffId && roster.some((x) => x.id === preStaffId)) staffSel.value = preStaffId;
    document.getElementById('hl-date').value = R.TODAY_STR;
    document.getElementById('hl-type').value = 'covered';
    document.getElementById('hl-hours').value = '2';
    document.getElementById('hl-reason').value = '';
    document.getElementById('hl-cover-wrap').classList.remove('hidden');
    openModal('hours-log-modal');
  };

  window.deleteHoursLog = async function (logId) {
    R.state.hoursLogs = (R.state.hoursLogs || []).filter((x) => x.id !== logId);
    await R.removeDoc('hours_logs', logId);
    R.renderShiftsView();
    R.showToast('Hours adjustment entry deleted.', 'warning');
  };

  // =========================================================================
  // SUB-TAB 4: LEAVE BALANCES & MONTHLY HOURS SUMMARY
  // =========================================================================
  function renderBalancesTab() {
    const quotas = R.state.leaveQuotas || R.DEFAULT_LEAVE_QUOTAS;
    const roster = getAllStaffRoster();
    const leaves = R.state.leaves || [];
    const attendance = R.state.attendance || [];

    document.getElementById('bal-annual-quota').value = quotas.annualDays ?? 14;
    document.getElementById('bal-sick-quota').value = quotas.sickDays ?? 7;

    document.getElementById('shf-balances-tbody').innerHTML = roster
      .map((st) => {
        const approved = leaves.filter((l) => l.status === 'approved' && (l.staffId === st.id || l.staffName.toLowerCase() === st.name.toLowerCase()));
        const annualUsed = approved.filter((l) => l.type === 'Annual Leave').reduce((s, l) => s + (l.days || 0), 0);
        const sickUsed = approved.filter((l) => l.type === 'Sick Leave').reduce((s, l) => s + (l.days || 0), 0);
        const unpaidUsed = approved.filter((l) => l.type === 'Unpaid Leave').reduce((s, l) => s + (l.days || 0), 0);
        const annualRem = Math.max(0, (quotas.annualDays || 14) - annualUsed);
        const sickRem = Math.max(0, (quotas.sickDays || 7) - sickUsed);

        const attRecs = attendance.filter((a) => a.staffId === st.id || a.staffName.toLowerCase() === st.name.toLowerCase());
        const totalHrs = attRecs.reduce((s, a) => s + (Number(a.workedHours) || 0), 0);
        const totalOt = attRecs.reduce((s, a) => s + (Number(a.overtimeHours) || 0), 0);

        const pctRem = Math.min(100, Math.round((annualRem / Math.max(1, quotas.annualDays || 14)) * 100));

        return `
          <tr class="hover:bg-cream/60">
            <td class="px-3.5 py-3">
              <div class="font-bold text-charcoal text-xs">${st.name}</div>
              <div class="text-[10px] text-[#6E5A4F]">${st.role}</div>
            </td>
            <td class="px-3.5 py-3">
              <div class="flex justify-between text-[11px] font-bold">
                <span class="text-sage-700">${annualRem}d left</span>
                <span class="text-[#6E5A4F]">${annualUsed}/${quotas.annualDays} used</span>
              </div>
              <div class="w-full h-1.5 bg-oak-100 rounded-full overflow-hidden mt-1">
                <div class="h-full bg-sage-600" style="width:${pctRem}%"></div>
              </div>
            </td>
            <td class="px-3.5 py-3 text-center text-xs font-bold">
              <span class="text-charcoal">${sickRem}d left</span>
              <div class="text-[10px] text-[#6E5A4F]">${sickUsed}/${quotas.sickDays} used</div>
            </td>
            <td class="px-3.5 py-3 text-center text-xs font-bold ${unpaidUsed > 0 ? 'text-brick-700' : 'text-[#8C7568]'}">${unpaidUsed}d</td>
            <td class="px-3.5 py-3 text-end font-mono font-bold text-xs text-charcoal">${attRecs.length} shifts • ${totalHrs.toFixed(1)}h</td>
            <td class="px-3.5 py-3 text-end font-mono font-extrabold text-xs ${totalOt > 0 ? 'text-maroon-700' : 'text-[#8C7568]'}">+${totalOt.toFixed(1)}h</td>
          </tr>
        `;
      })
      .join('');
  }

  // =========================================================================
  // EVENT BINDINGS
  // =========================================================================
  R.initShiftsEvents = function () {
    // Shift Template auto-fill times in modal
    document.getElementById('sa-template').addEventListener('change', (e) => {
      const tpl = R.SHIFT_TEMPLATES[e.target.value];
      toggleShiftTimeFields(e.target.value);
      if (tpl && e.target.value !== 'off') {
        document.getElementById('sa-start').value = tpl.start;
        document.getElementById('sa-end').value = tpl.end;
      }
    });

    // Save Shift Assignment
    document.getElementById('shift-assign-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const staffId = document.getElementById('sa-staff-id').value;
      const staffName = document.getElementById('sa-staff-name').value;
      const role = document.getElementById('sa-staff-role').value;
      const date = document.getElementById('sa-date').value;
      const template = document.getElementById('sa-template').value;
      const startTime = template === 'off' ? '' : document.getElementById('sa-start').value;
      const endTime = template === 'off' ? '' : document.getElementById('sa-end').value;
      const station = document.getElementById('sa-station').value;
      const notes = document.getElementById('sa-notes').value.trim();

      const existing = getShiftFor(staffId, staffName, date);
      const record = {
        id: existing ? existing.id : `SHF-${staffId}-${date}`,
        staffId,
        staffName,
        role,
        date,
        template,
        startTime,
        endTime,
        station,
        notes
      };
      if (existing) Object.assign(existing, record);
      else R.state.shifts.push(record);

      await R.saveDoc('shifts', record.id, record);
      R.logAudit('SHIFTS', `Assigned ${template.toUpperCase()} shift to ${staffName} on ${date}`);
      closeModal('shift-assign-modal');
      R.renderShiftsView();
      R.showToast(`Shift updated for ${staffName} (${date})!`);
    });

    // Copy Previous Week Roster to Current Week
    document.getElementById('shf-copy-week-btn').addEventListener('click', async () => {
      const prevStart = R.addDaysStr(shiftUi.weekStart, -7);
      const roster = getAllStaffRoster();
      let copied = 0;
      for (let i = 0; i < 7; i++) {
        const srcDate = R.addDaysStr(prevStart, i);
        const dstDate = R.addDaysStr(shiftUi.weekStart, i);
        roster.forEach((st) => {
          const prevSh = getShiftFor(st.id, st.name, srcDate);
          if (!prevSh) return;
          const existing = getShiftFor(st.id, st.name, dstDate);
          const rec = { ...prevSh, id: `SHF-${st.id}-${dstDate}`, date: dstDate };
          if (existing) Object.assign(existing, rec);
          else R.state.shifts.push(rec);
          copied++;
        });
      }
      if (!copied) return R.showToast('No shifts found in the previous week to copy.', 'warning');
      R.persistState();
      R.renderShiftsView();
      R.showToast(`Copied ${copied} shift assignments from previous week!`);
    });

    // Print Weekly Roster
    document.getElementById('shf-print-roster-btn').addEventListener('click', () => {
      const weekDates = Array.from({ length: 7 }, (_, i) => R.addDaysStr(shiftUi.weekStart, i));
      const roster = getAllStaffRoster();
      document.getElementById('print-modal-title').textContent = `Weekly Shift Roster (${weekDates[0]} to ${weekDates[6]})`;
      document.getElementById('print-area').innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-weight:bold;font-size:13px;">Rebwar Staff Shift Roster</div>
          <div style="font-size:10px;">${weekDates[0]} to ${weekDates[6]}</div>
        </div>
        <div style="font-size:10px;">
          ${roster
            .map((st) => {
              const days = weekDates
                .map((dt) => {
                  const lv = getApprovedLeaveForDate(st.id, st.name, dt);
                  if (lv) return `${dt.slice(8)}:LV`;
                  const sh = getShiftFor(st.id, st.name, dt);
                  const tpl = R.SHIFT_TEMPLATES[sh?.template || 'off'];
                  return `${dt.slice(8)}:${tpl.short}`;
                })
                .join(' ');
              return `<div style="margin-bottom:6px;border-bottom:1px dotted #999;padding-bottom:4px;"><strong>${st.name}</strong><br/>${days}</div>`;
            })
            .join('')}
        </div>
      `;
      openModal('print-modal');
    });

    // Export Shifts & Leaves CSV
    document.getElementById('shf-export-csv-btn').addEventListener('click', () => {
      const rows = [['Record_Type', 'Date_Or_Range', 'Staff', 'Role', 'Details', 'Hours_Or_Days', 'Overtime_Hrs', 'Status']];
      (R.state.attendance || []).forEach((a) => {
        rows.push(['ATTENDANCE', a.date, `"${a.staffName}"`, a.role, `"In:${a.clockIn} Out:${a.clockOut || 'Active'} (${a.station})"`, a.workedHours || 0, a.overtimeHours || 0, a.status]);
      });
      (R.state.leaves || []).forEach((l) => {
        rows.push(['LEAVE', `${l.fromDate} to ${l.toDate}`, `"${l.staffName}"`, l.role, `"${l.type}: ${l.reason}"`, l.days, 0, l.status]);
      });
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Shifts_Leaves_${R.TODAY_STR}.csv`;
      a.click();
      R.showToast('Shifts, Attendance & Leaves CSV exported!');
    });

    // Kiosk Dropdown & Clock-In / Break / Clock-Out
    document.getElementById('att-kiosk-staff').addEventListener('change', updateKioskStatusPreview);

    document.getElementById('att-clock-in-btn').addEventListener('click', async () => {
      const staffId = document.getElementById('att-kiosk-staff').value;
      const station = document.getElementById('att-kiosk-station').value;
      const roster = getAllStaffRoster();
      const st = roster.find((x) => x.id === staffId);
      if (!st) return;

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const sched = getShiftFor(st.id, st.name, R.TODAY_STR);
      const schedStart = sched && sched.startTime ? sched.startTime : '08:00';
      const lateMins = Math.max(0, (timeToMins(hhmm) || 0) - (timeToMins(schedStart) || 0));

      const rec = {
        id: `ATT-${String(Date.now()).slice(-5)}`,
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        date: R.TODAY_STR,
        station: station || st.defaultStation,
        scheduledStart: schedStart,
        scheduledHours: sched && sched.template !== 'off' ? calcShiftScheduledHours(sched) : 8,
        clockIn: hhmm,
        clockOut: '',
        breakMins: 0,
        onBreak: false,
        breakStartedAt: '',
        lateMins: sched && sched.template !== 'off' ? lateMins : 0,
        workedHours: 0,
        overtimeHours: 0,
        missingHours: sched && sched.template !== 'off' && lateMins > 0 ? +(lateMins / 60).toFixed(2) : 0,
        coveredHours: 0,
        coveredFor: '',
        status: 'on_duty',
        note: 'Clocked in via POS terminal'
      };
      R.state.attendance.unshift(rec);
      await R.saveDoc('attendance', rec.id, rec);
      R.logAudit('SHIFTS', `${st.name} clocked IN at ${hhmm} (${rec.station})`);
      R.renderShiftsView();
      R.showToast(`${st.name} clocked IN at ${hhmm}!`);
    });

    document.getElementById('att-break-btn').addEventListener('click', async () => {
      const staffId = document.getElementById('att-kiosk-staff').value;
      const roster = getAllStaffRoster();
      const st = roster.find((x) => x.id === staffId);
      if (!st) return;
      const active = (R.state.attendance || []).find((a) => a.date === R.TODAY_STR && a.status === 'on_duty' && (a.staffId === st.id || a.staffName === st.name));
      if (!active) return;

      if (active.onBreak) {
        active.onBreak = false;
        active.breakMins = (Number(active.breakMins) || 0) + 15;
        R.showToast(`${st.name} returned from break (+15m logged).`);
      } else {
        active.onBreak = true;
        R.showToast(`${st.name} started break.`, 'warning');
      }
      await R.saveDoc('attendance', active.id, active);
      R.renderShiftsView();
    });

    document.getElementById('att-clock-out-btn').addEventListener('click', async () => {
      const staffId = document.getElementById('att-kiosk-staff').value;
      const roster = getAllStaffRoster();
      const st = roster.find((x) => x.id === staffId);
      if (!st) return;
      const active = (R.state.attendance || []).find((a) => a.date === R.TODAY_STR && a.status === 'on_duty' && (a.staffId === st.id || a.staffName === st.name));
      if (!active) return;
      await window.quickClockOutRecord(active.id);
    });

    // Attendance filters
    document.getElementById('att-date-from').addEventListener('change', renderAttendanceTab);
    document.getElementById('att-date-to').addEventListener('change', renderAttendanceTab);
    document.getElementById('att-staff-filter').addEventListener('change', (e) => {
      shiftUi.attStaffFilter = e.target.value;
      renderAttendanceTab();
    });

    // Manual Attendance Punch Modal
    document.getElementById('att-manual-btn').addEventListener('click', () => {
      const roster = getAllStaffRoster();
      document.getElementById('mp-staff').innerHTML = roster.map((st) => `<option value="${st.id}">${st.name} (${st.role})</option>`).join('');
      document.getElementById('mp-date').value = R.TODAY_STR;
      document.getElementById('mp-in').value = '08:00';
      document.getElementById('mp-out').value = '16:00';
      document.getElementById('mp-break').value = 30;
      document.getElementById('mp-note').value = '';
      openModal('manual-punch-modal');
    });

    document.getElementById('manual-punch-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const staffId = document.getElementById('mp-staff').value;
      const st = getAllStaffRoster().find((x) => x.id === staffId);
      if (!st) return;
      const date = document.getElementById('mp-date').value;
      const clockIn = document.getElementById('mp-in').value;
      const clockOut = document.getElementById('mp-out').value;
      const breakMins = Number(document.getElementById('mp-break').value) || 0;
      const station = document.getElementById('mp-station').value;
      const note = document.getElementById('mp-note').value.trim() || 'Manual manager entry';

      const sched = getShiftFor(st.id, st.name, date);
      const scheduledHours = sched && sched.template !== 'off' ? calcShiftScheduledHours(sched) : 8;
      let workedHours = 0;
      let overtimeHours = 0;
      let missingHours = 0;
      if (clockIn && clockOut) {
        let span = (timeToMins(clockOut) || 0) - (timeToMins(clockIn) || 0);
        if (span < 0) span += 24 * 60;
        workedHours = +(Math.max(0, span - breakMins) / 60).toFixed(2);
        overtimeHours = workedHours > scheduledHours ? +(workedHours - scheduledHours).toFixed(2) : 0;
        missingHours = workedHours < scheduledHours ? +(scheduledHours - workedHours).toFixed(2) : 0;
      }

      const rec = {
        id: `ATT-${String(Date.now()).slice(-5)}`,
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        date,
        station,
        scheduledStart: clockIn,
        scheduledHours,
        clockIn,
        clockOut,
        breakMins,
        onBreak: false,
        breakStartedAt: '',
        lateMins: 0,
        workedHours,
        overtimeHours,
        missingHours,
        coveredHours: 0,
        coveredFor: '',
        status: clockOut ? 'completed' : 'on_duty',
        note
      };
      R.state.attendance.unshift(rec);
      await R.saveDoc('attendance', rec.id, rec);
      R.logAudit('SHIFTS', `Added manual attendance punch for ${st.name} on ${date} (${workedHours}h)`);
      closeModal('manual-punch-modal');
      R.renderShiftsView();
      R.showToast(`Manual attendance logged for ${st.name}!`);
    });

    // Leave Request Modal & Search
    document.getElementById('lv-search-input').addEventListener('input', (e) => {
      shiftUi.leaveSearch = e.target.value;
      renderLeavesTab();
    });

    const openLeaveReq = () => {
      const roster = getAllStaffRoster();
      document.getElementById('lr-staff').innerHTML = roster.map((st) => `<option value="${st.id}">${st.name} (${st.role})</option>`).join('');
      document.getElementById('lr-cover').innerHTML = `<option value="Manager Assigned">Manager Assigned</option>` +
        roster.map((st) => `<option value="${st.name}">${st.name}</option>`).join('');
      document.getElementById('lr-from').value = R.offsetDateStr(1);
      document.getElementById('lr-to').value = R.offsetDateStr(1);
      document.getElementById('lr-reason').value = '';
      openModal('leave-request-modal');
    };
    document.getElementById('shf-request-leave-btn').addEventListener('click', openLeaveReq);
    document.getElementById('lv-new-btn').addEventListener('click', openLeaveReq);

    document.getElementById('leave-request-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const staffId = document.getElementById('lr-staff').value;
      const st = getAllStaffRoster().find((x) => x.id === staffId);
      if (!st) return;
      const fromDate = document.getElementById('lr-from').value;
      const toDate = document.getElementById('lr-to').value;
      if (toDate < fromDate) return R.showToast('End date cannot be earlier than start date.', 'error');

      const days = calcDaysInclusive(fromDate, toDate);
      const isAutoApprove = document.getElementById('lr-auto-approve').checked &&
        (R.state.currentUser?.role === 'owner' || R.state.currentUser?.role === 'manager');

      const lv = {
        id: `LV-${String(Date.now()).slice(-4)}`,
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        type: document.getElementById('lr-type').value,
        fromDate,
        toDate,
        days,
        reason: document.getElementById('lr-reason').value.trim(),
        coverBy: document.getElementById('lr-cover').value,
        status: isAutoApprove ? 'approved' : 'pending',
        approvedBy: isAutoApprove ? R.state.currentUser.name : '',
        createdAt: new Date().toISOString()
      };
      R.state.leaves.unshift(lv);
      await R.saveDoc('leaves', lv.id, lv);
      R.logAudit('SHIFTS', `Submitted ${lv.type} (${days}d) for ${st.name} [${lv.status.toUpperCase()}]`);
      closeModal('leave-request-modal');
      R.renderShiftsView();
      R.showToast(`Leave request ${lv.id} submitted (${days} day${days === 1 ? '' : 's'})!`);
    });

    // Save Leave Entitlement Quotas
    document.getElementById('shf-save-quotas-btn').addEventListener('click', async () => {
      R.state.leaveQuotas = {
        annualDays: Number(document.getElementById('bal-annual-quota').value) || 14,
        sickDays: Number(document.getElementById('bal-sick-quota').value) || 7
      };
      await R.saveDoc('leave_quotas', 'main', R.state.leaveQuotas);
      R.logAudit('SETTINGS', `Updated leave quotas (Annual: ${R.state.leaveQuotas.annualDays}d, Sick: ${R.state.leaveQuotas.sickDays}d)`);
      renderBalancesTab();
      R.showToast('Annual & Sick leave quotas updated!');
    });

    // Working Hours Report Listeners
    document.getElementById('hrs-date-from').addEventListener('change', renderHoursReportTab);
    document.getElementById('hrs-date-to').addEventListener('change', renderHoursReportTab);
    document.getElementById('hrs-role-filter').addEventListener('change', (e) => {
      shiftUi.hrsRoleFilter = e.target.value;
      renderHoursReportTab();
    });
    document.getElementById('hrs-search').addEventListener('input', (e) => {
      shiftUi.hrsSearch = e.target.value;
      renderHoursReportTab();
    });
    document.querySelectorAll('[data-hrs-preset]').forEach((btn) => {
      btn.addEventListener('click', () => window.setHoursPreset(btn.getAttribute('data-hrs-preset')));
    });

    document.getElementById('hrs-log-btn').addEventListener('click', () => window.openHoursLogModal());
    document.getElementById('hl-type').addEventListener('change', (e) => {
      document.getElementById('hl-cover-wrap').classList.toggle('hidden', e.target.value !== 'covered');
    });

    document.getElementById('hours-log-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const staffId = document.getElementById('hl-staff').value;
      const st = getAllStaffRoster().find((x) => x.id === staffId);
      if (!st) return;
      const type = document.getElementById('hl-type').value;
      const hours = Number(document.getElementById('hl-hours').value) || 0;
      const date = document.getElementById('hl-date').value || R.TODAY_STR;
      const coveredFor = type === 'covered' ? document.getElementById('hl-covered-for').value : '';
      const reason = document.getElementById('hl-reason').value.trim();

      if (hours <= 0) return R.showToast('Please enter hours greater than 0.', 'error');

      const entry = {
        id: `HRL-${String(Date.now()).slice(-4)}`,
        date,
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        type,
        hours: +hours.toFixed(2),
        coveredFor,
        reason,
        loggedBy: R.state.currentUser ? R.state.currentUser.name : 'Manager',
        createdAt: new Date().toISOString()
      };
      R.state.hoursLogs = R.state.hoursLogs || [];
      R.state.hoursLogs.unshift(entry);
      await R.saveDoc('hours_logs', entry.id, entry);
      R.logAudit('SHIFTS', `Logged ${hours}h (${type}) for ${st.name}${coveredFor ? ` covering ${coveredFor}` : ''}`);
      closeModal('hours-log-modal');
      R.renderShiftsView();
      R.showToast(`Logged ${hours}h (${type}) for ${st.name}!`);
    });

    document.getElementById('hrs-export-csv-btn').addEventListener('click', () => {
      const from = document.getElementById('hrs-date-from').value;
      const to = document.getElementById('hrs-date-to').value;
      const rows = [['Staff', 'Role', 'Shifts_Logged', 'Scheduled_Hrs', 'Actual_Worked_Hrs', 'Extra_Contribution_Hrs', 'Covered_Hrs', 'Covered_For', 'Missing_Hrs', 'Late_Mins', 'Net_Balance_Hrs', 'Attendance_Pct']];
      R.computeStaffWorkingHours(from, to).forEach((r) => {
        rows.push([
          `"${r.staffName}"`, r.role, r.shiftsCount, r.scheduledHours, r.totalWorkedHours,
          r.extraContributionHours, r.coveredHours, `"${r.coveredForList.join('; ')}"`,
          r.missingHours, r.lateMins, r.netBalanceHours, `${r.attendancePct}%`
        ]);
      });
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_Staff_Working_Hours_${R.TODAY_STR}.csv`;
      a.click();
      R.showToast('Staff Working Hours Report CSV exported!');
    });

    document.getElementById('hrs-print-btn').addEventListener('click', () => {
      const from = document.getElementById('hrs-date-from').value || 'Start';
      const to = document.getElementById('hrs-date-to').value || R.TODAY_STR;
      const data = R.computeStaffWorkingHours(document.getElementById('hrs-date-from').value, document.getElementById('hrs-date-to').value);
      document.getElementById('print-modal-title').textContent = `Staff Working Hours Report (${from} to ${to})`;
      document.getElementById('print-area').innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-weight:bold;font-size:13px;">STAFF WORKING HOURS REPORT</div>
          <div>Rebwar Restaurant &amp; Kebab</div>
          <div style="font-size:10px;">${from} to ${to}</div>
        </div>
        <div style="font-size:10px;">
          ${data
            .map(
              (r) => `
            <div style="margin-bottom:6px;border-bottom:1px dotted #999;padding-bottom:4px;">
              <strong>${r.staffName}</strong> (${r.role})<br/>
              Sched: ${r.scheduledHours}h | Worked: ${r.totalWorkedHours}h<br/>
              Extra: +${r.extraContributionHours}h | Cover: +${r.coveredHours}h | Miss: -${r.missingHours}h<br/>
              <strong>Net Balance: ${r.netBalanceHours >= 0 ? '+' : ''}${r.netBalanceHours}h</strong>
            </div>
          `
            )
            .join('')}
        </div>
      `;
      openModal('print-modal');
    });
  };
})(window.Rebwar);
