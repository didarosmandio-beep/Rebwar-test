/* =========================================================================
   js/app.js — Application Bootstrapper
   ========================================================================= */

(function (R) {
  'use strict';

  function boot() {
    // Initialize default date inputs
    const dashFrom = document.getElementById('dash-date-from');
    const dashTo = document.getElementById('dash-date-to');
    const repFrom = document.getElementById('rep-date-from');
    const repTo = document.getElementById('rep-date-to');
    const finFrom = document.getElementById('fin-date-from');
    const finTo = document.getElementById('fin-date-to');
    const attFrom = document.getElementById('att-date-from');
    const attTo = document.getElementById('att-date-to');
    const hrsFrom = document.getElementById('hrs-date-from');
    const hrsTo = document.getElementById('hrs-date-to');
    const resDate = document.getElementById('res-date');

    if (dashFrom) dashFrom.value = R.TODAY_STR;
    if (dashTo) dashTo.value = R.TODAY_STR;
    if (repFrom) repFrom.value = R.offsetDateStr(-30);
    if (repTo) repTo.value = R.TODAY_STR;
    if (finFrom) finFrom.value = R.offsetDateStr(-30);
    if (finTo) finTo.value = R.TODAY_STR;
    if (attFrom) attFrom.value = R.offsetDateStr(-14);
    if (attTo) attTo.value = R.TODAY_STR;
    if (hrsFrom) hrsFrom.value = R.offsetDateStr(-14);
    if (hrsTo) hrsTo.value = R.TODAY_STR;
    if (resDate) resDate.value = R.TODAY_STR;

    // Bind all modular event listeners
    R.initCoreEvents();
    R.initDashboardEvents();
    R.initReportsEvents();
    R.initPosKdsEvents();
    R.initInventoryEvents();
    R.initFinanceEvents();
    R.initAdminEvents();
    if (R.initShiftsEvents) R.initShiftsEvents();

    // Update sync badge for instant local persistence
    const dot = document.getElementById('login-sync-dot');
    const txt = document.getElementById('login-sync-text');
    const hdr = document.getElementById('header-sync-status');
    if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-sage-600';
    if (txt) txt.textContent = 'Ready • Local Persistence & Multi-Module Mode';
    if (hdr) hdr.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-sage-400"></span><span>Live Local Sync</span>';

    // Apply language and render initial Login Screen
    R.applyLanguage();
    R.renderLoginScreen();
    if (window.lucide) lucide.createIcons();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.Rebwar);
