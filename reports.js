/* =========================================================================
   js/reports.js — Complete Reports Module (7 Subsections / 32 Reports)
   ========================================================================= */

window.Rebwar = window.Rebwar || {};

(function (R) {
  'use strict';

  const REPORT_TREE = [
    {
      id: 'sales_overview',
      label: 'Sales Overview',
      icon: 'trending-up',
      ctx1Label: 'Category',
      ctx1Options: ['All', 'Grill / Kebab', 'Chîsht / Stews', 'Samovar Tea & Drinks', 'Appetizers', 'Overall'],
      ctx2Label: 'Channel',
      ctx2Options: ['All', 'Dine-In', 'Takeaway', 'Delivery', 'All Channels'],
      parts: [
        { id: 'monthly_summary', label: 'Monthly Summary' },
        { id: 'business_day_summary', label: 'Business Day Summary' },
        { id: 'monthly_sales_summary', label: 'Monthly Sales Summary' },
        { id: 'daily_sales_summary', label: 'Daily Sales Summary' },
        { id: 'category_sales_summary', label: 'Category Sales Summary' }
      ]
    },
    {
      id: 'orders_operations',
      label: 'Orders & Operations',
      icon: 'clipboard-list',
      ctx1Label: 'Staff / Rider',
      ctx1Options: ['All', 'Diyar (Waiter)', 'Hemin (Waiter)', 'Usta Aram (Grill/KDS)', 'Aram (Delivery Rider)', 'Aram (Rider)', 'Karzan (Rider)', 'Soran (Cashier)', 'Karwan (Manager)'],
      ctx2Label: 'Order Status',
      ctx2Options: ['All', 'Completed', 'Cancelled', 'Delivered', 'Closed Shift'],
      parts: [
        { id: 'orders_history', label: 'Orders History' },
        { id: 'shift_history', label: 'Shift History' },
        { id: 'staff_working_hours', label: 'Staff Working Hours & Contribution' },
        { id: 'rider_performance', label: 'Rider Performance Report' },
        { id: 'waiter_performance', label: 'Waiter Performance Report' },
        { id: 'operations_details', label: 'Operations Details' }
      ]
    },
    {
      id: 'items_products',
      label: 'Items & Products Reports',
      icon: 'utensils',
      ctx1Label: 'Prep Station',
      ctx1Options: ['All', 'Skewer & Glass Grill', 'Main Cooking Kitchen', 'Samovar & Tea Station'],
      ctx2Label: 'Category',
      ctx2Options: ['All', 'Grill / Kebab', 'Chîsht / Stews', 'Samovar Tea & Drinks', 'Toppings & Modifiers'],
      parts: [
        { id: 'items_sales_summary', label: 'Items Sales Summary' },
        { id: 'items_sales_details', label: 'Items Sales Details' },
        { id: 'toppings_sales_summary', label: 'Toppings Sales & Summary' }
      ]
    },
    {
      id: 'returns_gifts',
      label: 'Returns & Gifts',
      icon: 'rotate-ccw',
      ctx1Label: 'Reason',
      ctx1Options: ['All', 'Customer Changed Mind', 'Kitchen Delay', 'Complimentary / VIP Gift', 'Wrong Skewer Count'],
      ctx2Label: 'Approval',
      ctx2Options: ['All', 'Manager Approved', 'Owner Approved'],
      parts: [
        { id: 'daily_return_summary', label: 'Daily Return Summary' },
        { id: 'daily_cancellation_summary', label: 'Daily Cancellation Summary' }
      ]
    },
    {
      id: 'payments_financials',
      label: 'Payments & Financials',
      icon: 'wallet',
      ctx1Label: 'Payment Method',
      ctx1Options: ['All', 'Cash IQD', 'FIB', 'FastPay', 'Split Payment'],
      ctx2Label: 'Type',
      ctx2Options: ['All', 'Sales Tender', 'Tax', 'Extra Fee', 'Tip', 'Expense', 'Discount'],
      parts: [
        { id: 'payment_summary', label: 'Payment Summary' },
        { id: 'payment_details', label: 'Payment Details' },
        { id: 'tax_details', label: 'Tax Details' },
        { id: 'extra_fee_details', label: 'Extra Fee Details' },
        { id: 'tip_details', label: 'Tip Details' },
        { id: 'other_income_expenses', label: 'Other Income/Expenses Summary' },
        { id: 'online_payment_details', label: 'Online Payment Details' },
        { id: 'special_discount_details', label: 'Special Discount Details' }
      ]
    },
    {
      id: 'customer_loyalty',
      label: 'Customer & Loyalty',
      icon: 'award',
      ctx1Label: 'Loyalty Tier',
      ctx1Options: ['All', 'VIP Majlis Gold', 'Silver Family', 'Regular'],
      ctx2Label: 'Activity',
      ctx2Options: ['All', 'Top-Up', 'Consumption', 'Points Earned', 'Points Redeemed'],
      parts: [
        { id: 'top_up_history', label: 'Top Up History' },
        { id: 'card_consumption_details', label: 'Card Consumption Details' },
        { id: 'points_details', label: 'Points Details' }
      ]
    },
    {
      id: 'inventory_ingredients',
      label: 'Inventory & Ingredients',
      icon: 'boxes',
      ctx1Label: 'Supplier',
      ctx1Options: ['All', 'Hawler Butcher Co.', 'Kurdistan Spice & Rice', 'Bakrajo Tannour Bakery', 'Suli Charcoal & Pack'],
      ctx2Label: 'Storage Category',
      ctx2Options: ['All', 'Food — Meat', 'Food — Poultry', 'Food — Dry Goods', 'Food — Bakery', 'Food — Beverages', 'Non-Food'],
      parts: [
        { id: 'pos_ing_consumption_summary', label: 'POS Sales Ingredient Consumption Summary' },
        { id: 'pos_ing_consumption_detail', label: 'POS Sales Ingredient Consumption Detail' },
        { id: 'ingredients_stock_summary', label: 'Ingredients Stock Summary' },
        { id: 'supplier_summary', label: 'Supplier Summary' },
        { id: 'inventory_movement_summary', label: 'Inventory Movement Summary' },
        { id: 'item_movement_history', label: 'Item Movement History' }
      ]
    }
  ];

  const repState = {
    activeSectionId: 'sales_overview',
    activePartId: 'business_day_summary',
    openSections: new Set(['sales_overview']),
    ctx1: 'All',
    ctx2: 'All',
    lastFilteredRows: []
  };

  function getActiveReportMeta() {
    const sec = REPORT_TREE.find((s) => s.id === repState.activeSectionId) || REPORT_TREE[0];
    const part = sec.parts.find((p) => p.id === repState.activePartId) || sec.parts[0];
    return { sec, part };
  }

  function buildReportRows(partId) {
    const st = R.state;
    const completedOrders = st.orders.filter((o) => o.status === 'completed' && !o.excluded);
    const cancelledOrders = st.orders.filter((o) => o.status === 'cancelled');
    const liveSalesSum = completedOrders.reduce((s, o) => s + o.total, 0);
    const liveCogsSum = completedOrders.reduce((s, o) => s + (o.cogs || 0), 0);
    const liveExpSum = st.expenses.reduce((s, e) => s + e.amount, 0);

    switch (partId) {
      // 1. SALES OVERVIEW
      case 'monthly_summary':
        return [
          { date: R.TODAY_STR, code: 'MTH-2026-11', name: 'November 2026 Gross Sales', category: 'Overall', unit: 'Orders', qty: completedOrders.length + 148, amount: liveSalesSum + 6420000, details: 'All Channels • Live + MTD', ctx1: 'Overall', ctx2: 'All Channels' },
          { date: R.offsetDateStr(-1), code: 'MTH-2026-11C', name: 'November 2026 Cost of Sales (COGS)', category: 'Overall', unit: 'Recipes', qty: completedOrders.length + 148, amount: liveCogsSum + 2580000, details: '40.2% Food Cost', ctx1: 'Overall', ctx2: 'All Channels' },
          { date: R.offsetDateStr(-2), code: 'MTH-2026-11E', name: 'November 2026 Operating Expenses', category: 'Overall', unit: 'Vouchers', qty: st.expenses.length + 18, amount: liveExpSum + 890000, details: 'Meat, Charcoal, Utilities', ctx1: 'Overall', ctx2: 'All Channels' },
          { date: R.offsetDateStr(-3), code: 'MTH-2026-11P', name: 'November 2026 Estimated Net Profit', category: 'Overall', unit: 'Summary', qty: 1, amount: (liveSalesSum + 6420000) - (liveCogsSum + 2580000) - (liveExpSum + 890000), details: 'Net Margin ~46%', ctx1: 'Overall', ctx2: 'All Channels' }
        ];

      case 'business_day_summary':
        return [
          { date: R.TODAY_STR, code: 'BDAY-GRILL', name: 'Skewer & Glass Grill Revenue', category: 'Grill / Kebab', unit: 'Portions', qty: 26, amount: 284000, details: 'Dine-In & Delivery', ctx1: 'Grill / Kebab', ctx2: 'Dine-In' },
          { date: R.TODAY_STR, code: 'BDAY-CHISHT', name: 'Main Kitchen (Quzi, Fasolia, Maqluba)', category: 'Chîsht / Stews', unit: 'Plates', qty: 14, amount: 112000, details: 'Lunch & Dinner Rush', ctx1: 'Chîsht / Stews', ctx2: 'Dine-In' },
          { date: R.TODAY_STR, code: 'BDAY-TEA', name: 'Samovar Tea, Mastaw & Drinks', category: 'Samovar Tea & Drinks', unit: 'Cups/Pots', qty: 42, amount: 46500, details: 'Includes Complimentary Tea', ctx1: 'Samovar Tea & Drinks', ctx2: 'Takeaway' },
          { date: R.TODAY_STR, code: 'BDAY-LIVE', name: 'Live Settled Business Day Total', category: 'Overall', unit: 'Receipts', qty: completedOrders.length, amount: liveSalesSum, details: `COGS: ${R.formatIQD(liveCogsSum)}`, ctx1: 'Overall', ctx2: 'All Channels' }
        ];

      case 'monthly_sales_summary':
        return [
          { date: R.TODAY_STR, code: 'MS-2026-11', name: 'November 2026 Sales (MTD)', category: 'Overall', unit: 'Receipts', qty: completedOrders.length + 148, amount: liveSalesSum + 6420000, details: 'Avg Ticket: 42,500 IQD', ctx1: 'Overall', ctx2: 'All Channels' },
          { date: R.offsetDateStr(-15), code: 'MS-2026-10', name: 'October 2026 Sales', category: 'Overall', unit: 'Receipts', qty: 214, amount: 8940000, details: 'Avg Ticket: 41,775 IQD', ctx1: 'Overall', ctx2: 'All Channels' },
          { date: R.offsetDateStr(-28), code: 'MS-2026-09', name: 'September 2026 Sales', category: 'Overall', unit: 'Receipts', qty: 198, amount: 8120000, details: 'Avg Ticket: 41,010 IQD', ctx1: 'Overall', ctx2: 'All Channels' }
        ];

      case 'daily_sales_summary': {
        const byDay = {};
        completedOrders.forEach((o) => {
          const d = o.timestamp.slice(0, 10);
          if (!byDay[d]) byDay[d] = { qty: 0, amount: 0, cogs: 0 };
          byDay[d].qty += 1;
          byDay[d].amount += o.total;
          byDay[d].cogs += (o.cogs || 0);
        });
        return Object.entries(byDay)
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([d, v]) => ({
            date: d, code: `DAY-${d.replace(/-/g, '')}`, name: `Daily Sales — ${d}`, category: 'Overall', unit: 'Receipts', qty: v.qty, amount: v.amount, details: `COGS: ${R.formatIQD(v.cogs)}`, ctx1: 'Overall', ctx2: 'All Channels'
          }));
      }

      case 'category_sales_summary': {
        const catMap = {
          grill: { code: 'CAT-GRL', name: 'Grill / Kebab', qty: 0, amount: 0 },
          chisht: { code: 'CAT-CHS', name: 'Chîsht / Stews', qty: 0, amount: 0 },
          tea_bar: { code: 'CAT-TEA', name: 'Samovar Tea & Drinks', qty: 0, amount: 0 },
          appetizers: { code: 'CAT-APP', name: 'Appetizers', qty: 0, amount: 0 }
        };
        completedOrders.forEach((o) =>
          (o.items || []).forEach((it) => {
            const dish = st.menu.find((m) => m.id === it.menuId);
            const c = dish?.category || 'grill';
            if (catMap[c]) {
              catMap[c].qty += it.qty;
              catMap[c].amount += it.price * it.qty;
            }
          })
        );
        return Object.values(catMap).map((c) => ({
          date: R.TODAY_STR, code: c.code, name: c.name, category: c.name, unit: 'Items', qty: c.qty, amount: c.amount, details: 'Live POS Category Share', ctx1: c.name, ctx2: 'All Channels'
        }));
      }

      // 2. ORDERS & OPERATIONS
      case 'orders_history':
        return st.orders.map((o) => ({
          date: o.timestamp.slice(0, 10),
          code: o.id,
          name: `${o.channel} — ${(o.items || []).map((i) => `${i.qty}x ${i.nameEn}`).join(', ')}`,
          category: o.paymentMethod,
          unit: 'Items',
          qty: (o.items || []).reduce((s, i) => s + i.qty, 0),
          amount: o.total,
          details: `${o.status.toUpperCase()} • ${o.cashierName}`,
          ctx1: o.cashierName,
          ctx2: o.status === 'cancelled' ? 'Cancelled' : 'Completed'
        }));

      case 'shift_history':
        return [
          { date: R.TODAY_STR, code: 'SHF-04-AM', name: 'Morning Shift (08:00 – 16:00) • Soran', category: 'Main Hall POS', unit: 'Orders', qty: 34, amount: 1245000, details: 'Balanced • 0 IQD Variance', ctx1: 'Soran (Cashier)', ctx2: 'Closed Shift' },
          { date: R.TODAY_STR, code: 'SHF-04-PM', name: 'Evening Shift (16:00 – 23:30) • Karwan', category: 'Main Hall POS', unit: 'Orders', qty: 48, amount: 1860000, details: 'Active Shift', ctx1: 'Karwan (Manager)', ctx2: 'Completed' },
          { date: R.offsetDateStr(-1), code: 'SHF-03-FULL', name: 'Full Day Shift • Soran (Cashier)', category: 'All Registers', unit: 'Orders', qty: 76, amount: 2890000, details: 'Closed • Z-Report Printed', ctx1: 'Soran (Cashier)', ctx2: 'Closed Shift' }
        ];

      case 'rider_performance':
        return [
          { date: R.TODAY_STR, code: 'RDR-01', name: 'Aram (Rider) — Sulaymaniyah Center', category: 'Direct Delivery', unit: 'Deliveries', qty: 18, amount: 685000, details: 'Avg 21 min • 98% On-Time', ctx1: 'Aram (Rider)', ctx2: 'Delivered' },
          { date: R.TODAY_STR, code: 'RDR-02', name: 'Karzan (Rider) — Bakrajo & Raparin', category: 'Talabat / Direct', unit: 'Deliveries', qty: 14, amount: 520000, details: 'Avg 24 min • 95% On-Time', ctx1: 'Karzan (Rider)', ctx2: 'Delivered' },
          { date: R.offsetDateStr(-1), code: 'RDR-01B', name: 'Aram (Rider) — Previous Day', category: 'Toters / Direct', unit: 'Deliveries', qty: 21, amount: 790000, details: 'Avg 19 min • 100% On-Time', ctx1: 'Aram (Rider)', ctx2: 'Delivered' }
        ];

      case 'waiter_performance':
        return [
          { date: R.TODAY_STR, code: 'WTR-01', name: 'Diyar (Waiter) — VIP Majlis 1–4', category: 'Dine-In Service', unit: 'Tables', qty: 16, amount: 1420000, details: 'Avg Ticket: 88,750 IQD', ctx1: 'Diyar (Waiter)', ctx2: 'Completed' },
          { date: R.TODAY_STR, code: 'WTR-02', name: 'Hemin (Waiter) — Main Hall 1–16', category: 'Dine-In Service', unit: 'Tables', qty: 24, amount: 1180000, details: 'Avg Ticket: 49,166 IQD', ctx1: 'Hemin (Waiter)', ctx2: 'Completed' }
        ];

      case 'staff_working_hours': {
        const from = document.getElementById('rep-date-from')?.value || '';
        const to = document.getElementById('rep-date-to')?.value || '';
        const rows = typeof R.computeStaffWorkingHours === 'function' ? R.computeStaffWorkingHours(from, to) : [];
        return rows.map((r, idx) => ({
          date: R.TODAY_STR,
          code: `HRS-0${idx + 1}`,
          name: `${r.staffName} — Extra: +${r.extraContributionHours}h | Covered: +${r.coveredHours}h | Missing: -${r.missingHours}h`,
          category: r.role,
          unit: 'Hours',
          qty: r.totalWorkedHours,
          amount: 0,
          details: `Sched: ${r.scheduledHours}h • Net: ${r.netBalanceHours >= 0 ? '+' : ''}${r.netBalanceHours}h${r.coveredForList.length ? ` • Covered: ${r.coveredForList.join(', ')}` : ''}`,
          ctx1: r.staffName,
          ctx2: 'Completed'
        }));
      }

      case 'operations_details':
        return [
          { date: R.TODAY_STR, code: 'OPS-GRL', name: 'Skewer & Glass Grill Prep Time', category: 'KDS Station', unit: 'Tickets', qty: 42, amount: 0, details: 'Avg Prep: 11.4 mins', ctx1: 'Karwan (Manager)', ctx2: 'Completed' },
          { date: R.TODAY_STR, code: 'OPS-KTC', name: 'Main Cooking Kitchen Prep Time', category: 'KDS Station', unit: 'Tickets', qty: 29, amount: 0, details: 'Avg Prep: 8.2 mins', ctx1: 'Karwan (Manager)', ctx2: 'Completed' },
          { date: R.TODAY_STR, code: 'OPS-TEA', name: 'Samovar & Tea Station Turnaround', category: 'KDS Station', unit: 'Tickets', qty: 54, amount: 0, details: 'Avg Prep: 2.5 mins', ctx1: 'Diyar (Waiter)', ctx2: 'Completed' }
        ];

      // 3. ITEMS & PRODUCTS REPORTS
      case 'items_sales_summary': {
        const itemMap = {};
        completedOrders.forEach((o) =>
          (o.items || []).forEach((it) => {
            if (!itemMap[it.menuId]) {
              const m = st.menu.find((x) => x.id === it.menuId);
              itemMap[it.menuId] = { code: it.menuId.toUpperCase(), name: it.nameEn, station: R.stationLabel(it.station), cat: m?.category || 'grill', qty: 0, amount: 0 };
            }
            itemMap[it.menuId].qty += it.qty;
            itemMap[it.menuId].amount += it.price * it.qty;
          })
        );
        const catNameMap = { grill: 'Grill / Kebab', chisht: 'Chîsht / Stews', tea_bar: 'Samovar Tea & Drinks', appetizers: 'Appetizers' };
        return Object.values(itemMap).map((x) => ({
          date: R.TODAY_STR, code: x.code, name: x.name, category: catNameMap[x.cat] || x.cat, unit: 'Portions', qty: x.qty, amount: x.amount, details: x.station, ctx1: x.station, ctx2: catNameMap[x.cat] || 'Grill / Kebab'
        }));
      }

      case 'items_sales_details': {
        const rows = [];
        completedOrders.forEach((o) =>
          (o.items || []).forEach((it) => {
            rows.push({
              date: o.timestamp.slice(0, 10),
              code: `${o.id}-${it.menuId.slice(2, 5).toUpperCase()}`,
              name: `${it.nameEn} (${o.channel})`,
              category: R.stationLabel(it.station),
              unit: 'Portion',
              qty: it.qty,
              amount: it.price * it.qty,
              details: `${o.timestamp.slice(11, 16)} • ${o.paymentMethod}`,
              ctx1: R.stationLabel(it.station),
              ctx2: it.station === 'grill' ? 'Grill / Kebab' : it.station === 'tea_bar' ? 'Samovar Tea & Drinks' : 'Chîsht / Stews'
            });
          })
        );
        return rows;
      }

      case 'toppings_sales_summary':
        return [
          { date: R.TODAY_STR, code: 'MOD-01', name: 'Extra Spicy / تیژ (Grilled Pepper)', category: 'Toppings & Modifiers', unit: 'Requests', qty: 28, amount: 0, details: 'Complimentary Grill Modifier', ctx1: 'Skewer & Glass Grill', ctx2: 'Toppings & Modifiers' },
          { date: R.TODAY_STR, code: 'MOD-02', name: 'Extra Tannour Bread / نانی زیادە', category: 'Toppings & Modifiers', unit: 'Pieces', qty: 46, amount: 23000, details: '500 IQD / Extra Bread', ctx1: 'Skewer & Glass Grill', ctx2: 'Toppings & Modifiers' },
          { date: R.TODAY_STR, code: 'MOD-03', name: 'Charred Tomatoes & Sumac Onion', category: 'Toppings & Modifiers', unit: 'Skewers', qty: 19, amount: 47500, details: '2,500 IQD / Side', ctx1: 'Skewer & Glass Grill', ctx2: 'Toppings & Modifiers' },
          { date: R.TODAY_STR, code: 'MOD-04', name: 'Extra Cardamom Samovar Refill', category: 'Toppings & Modifiers', unit: 'Pots', qty: 12, amount: 18000, details: 'Tea Station Add-on', ctx1: 'Samovar & Tea Station', ctx2: 'Toppings & Modifiers' }
        ];

      // 4. RETURNS & GIFTS
      case 'daily_return_summary':
        return [
          { date: R.TODAY_STR, code: 'RET-201', name: 'Lamb Tikka Skewer Return (Table 6)', category: 'Customer Return', unit: 'Portion', qty: 1, amount: 12000, details: 'Replaced with Well Done • Manager Approved', ctx1: 'Wrong Skewer Count', ctx2: 'Manager Approved' },
          { date: R.offsetDateStr(-1), code: 'GFT-104', name: 'VIP Majlis Complimentary Klecha & Tea', category: 'VIP Gift / Comp', unit: 'Tray', qty: 2, amount: 14000, details: 'Owner Hospitality Gift', ctx1: 'Complimentary / VIP Gift', ctx2: 'Owner Approved' }
        ];

      case 'daily_cancellation_summary': {
        const liveCancelled = cancelledOrders.map((o) => ({
          date: o.timestamp.slice(0, 10),
          code: o.id,
          name: `Cancelled: ${o.channel} (${(o.items || []).map((i) => i.nameEn).join(', ')})`,
          category: 'Order Cancellation',
          unit: 'Order',
          qty: 1,
          amount: o.subtotal || o.total,
          details: `Cashier: ${o.cashierName} • Manager Approved`,
          ctx1: 'Customer Changed Mind',
          ctx2: 'Manager Approved'
        }));
        return liveCancelled.length ? liveCancelled : [
          { date: R.TODAY_STR, code: 'CAN-001', name: 'Takeaway Order Cancelled Before Grill', category: 'Order Cancellation', unit: 'Order', qty: 1, amount: 24000, details: 'Manager PIN 222222', ctx1: 'Customer Changed Mind', ctx2: 'Manager Approved' }
        ];
      }

      // 5. PAYMENTS & FINANCIALS
      case 'payment_summary': {
        const pMap = { 'Cash IQD': { qty: 0, amt: 0 }, 'FIB': { qty: 0, amt: 0 }, 'FastPay': { qty: 0, amt: 0 }, 'Split (Cash + Digital)': { qty: 0, amt: 0 } };
        completedOrders.forEach((o) => {
          if (!pMap[o.paymentMethod]) pMap[o.paymentMethod] = { qty: 0, amt: 0 };
          pMap[o.paymentMethod].qty += 1;
          pMap[o.paymentMethod].amt += o.total;
        });
        return Object.entries(pMap).map(([m, v], i) => ({
          date: R.TODAY_STR, code: `PAY-0${i + 1}`, name: m, category: 'Sales Tender', unit: 'Receipts', qty: v.qty, amount: v.amt, details: 'Settled in IQD', ctx1: m.startsWith('Split') ? 'Split Payment' : m, ctx2: 'Sales Tender'
        }));
      }

      case 'payment_details':
        return completedOrders.map((o) => ({
          date: o.timestamp.slice(0, 10), code: o.id, name: `${o.channel} (${o.paymentMethod})`, category: o.paymentMethod, unit: 'Receipt', qty: 1, amount: o.total, details: `Cashier: ${o.cashierName}`, ctx1: o.paymentMethod.startsWith('Split') ? 'Split Payment' : o.paymentMethod, ctx2: 'Sales Tender'
        }));

      case 'tax_details':
        return [
          { date: R.TODAY_STR, code: 'TAX-001', name: 'KRG Hospitality Municipal Levy (0% POS VAT)', category: 'Tax', unit: 'Receipts', qty: completedOrders.length, amount: 0, details: 'Tax-Exempt Food Service Line', ctx1: 'Cash IQD', ctx2: 'Tax' }
        ];

      case 'extra_fee_details':
        return [
          { date: R.TODAY_STR, code: 'FEE-DEL', name: 'Direct Rider Delivery Fee (Sulaymaniyah)', category: 'Extra Fee', unit: 'Trips', qty: 12, amount: 36000, details: '3,000 IQD / Delivery', ctx1: 'Cash IQD', ctx2: 'Extra Fee' },
          { date: R.TODAY_STR, code: 'FEE-VIP', name: 'VIP Majlis Private Banquet Setup', category: 'Extra Fee', unit: 'Bookings', qty: 2, amount: 20000, details: 'Optional Group Setup', ctx1: 'FIB', ctx2: 'Extra Fee' }
        ];

      case 'tip_details':
        return [
          { date: R.TODAY_STR, code: 'TIP-01', name: 'Diyar (Waiter) — Cash & FIB Tips', category: 'Tip', unit: 'Tables', qty: 6, amount: 35000, details: 'VIP Majlis Gratuities', ctx1: 'Cash IQD', ctx2: 'Tip' },
          { date: R.TODAY_STR, code: 'TIP-02', name: 'Hemin (Waiter) — Main Hall Tips', category: 'Tip', unit: 'Tables', qty: 8, amount: 28000, details: 'Shared Floor Pool', ctx1: 'Cash IQD', ctx2: 'Tip' }
        ];

      case 'other_income_expenses':
        return st.expenses.map((e) => ({
          date: e.timestamp.slice(0, 10), code: e.id, name: e.note || e.category, category: e.category, unit: 'Voucher', qty: 1, amount: -Math.abs(e.amount), details: 'Operating Expense', ctx1: 'Cash IQD', ctx2: 'Expense'
        }));

      case 'online_payment_details':
        return completedOrders
          .filter((o) => o.paymentMethod === 'FIB' || o.paymentMethod === 'FastPay')
          .map((o) => ({
            date: o.timestamp.slice(0, 10), code: `ONL-${o.id}`, name: `${o.paymentMethod} Transfer — ${o.channel}`, category: o.paymentMethod, unit: 'Tx', qty: 1, amount: o.total, details: 'Instant QR Verified', ctx1: o.paymentMethod, ctx2: 'Sales Tender'
          }));

      case 'special_discount_details':
        return st.orders
          .filter((o) => o.discountAmt > 0)
          .map((o) => ({
            date: o.timestamp.slice(0, 10), code: `DSC-${o.id}`, name: `${o.discountPct}% Discount — ${o.channel}`, category: o.excluded ? 'Staff Meal / Comp' : 'Customer Discount', unit: 'Order', qty: 1, amount: o.discountAmt, details: `Authorized by ${o.cashierName}`, ctx1: o.paymentMethod, ctx2: 'Discount'
          }));

      // 6. CUSTOMER & LOYALTY
      case 'top_up_history':
        return [
          { date: R.TODAY_STR, code: 'TOP-401', name: 'Dr. Halo Family Card (#8821)', category: 'VIP Majlis Gold', unit: 'Top-Up', qty: 1, amount: 250000, details: 'Paid via FIB • Bal: 310,000 IQD', ctx1: 'VIP Majlis Gold', ctx2: 'Top-Up' },
          { date: R.offsetDateStr(-1), code: 'TOP-400', name: 'Kaka Sherko Corporate Card (#8814)', category: 'Silver Family', unit: 'Top-Up', qty: 1, amount: 150000, details: 'Paid Cash IQD', ctx1: 'Silver Family', ctx2: 'Top-Up' }
        ];

      case 'card_consumption_details':
        return [
          { date: R.TODAY_STR, code: 'CRD-902', name: 'Dr. Halo Family — VIP Majlis 1 Dinner', category: 'VIP Majlis Gold', unit: 'Swipe', qty: 1, amount: 88000, details: 'Remaining Balance: 222,000 IQD', ctx1: 'VIP Majlis Gold', ctx2: 'Consumption' },
          { date: R.offsetDateStr(-2), code: 'CRD-898', name: 'Ms. Lavin — Takeaway Kebab Box', category: 'Regular', unit: 'Swipe', qty: 1, amount: 42000, details: 'Remaining Balance: 58,000 IQD', ctx1: 'Regular', ctx2: 'Consumption' }
        ];

      case 'points_details':
        return [
          { date: R.TODAY_STR, code: 'PTS-501', name: 'Dr. Halo Family — Points Earned', category: 'VIP Majlis Gold', unit: 'Points', qty: 880, amount: 8800, details: '10 pts per 1,000 IQD', ctx1: 'VIP Majlis Gold', ctx2: 'Points Earned' },
          { date: R.offsetDateStr(-1), code: 'PTS-499', name: 'Kaka Sherko — Points Redeemed (Free Kebab)', category: 'Silver Family', unit: 'Points', qty: -500, amount: 10000, details: 'Redeemed at Counter', ctx1: 'Silver Family', ctx2: 'Points Redeemed' }
        ];

      // 7. INVENTORY & INGREDIENTS
      case 'pos_ing_consumption_summary': {
        const cons = {};
        completedOrders.forEach((o) =>
          (o.items || []).forEach((it) => {
            const dish = st.menu.find((m) => m.id === it.menuId);
            (dish?.recipe || []).forEach((r) => {
              const inv = st.inventory.find((i) => i.id === r.invId);
              if (!inv) return;
              if (!cons[inv.id]) {
                cons[inv.id] = { code: inv.id.toUpperCase(), name: inv.nameEn, cat: inv.category || 'Food — Meat', supplier: inv.supplier || 'Hawler Butcher Co.', unit: inv.unit, qty: 0, cost: 0 };
              }
              cons[inv.id].qty += r.qty * it.qty;
              cons[inv.id].cost += r.qty * it.qty * inv.unitCost;
            });
          })
        );
        return Object.values(cons).map((c) => ({
          date: R.TODAY_STR, code: c.code, name: c.name, category: c.cat, unit: c.unit, qty: c.qty, amount: Math.round(c.cost), details: 'Auto-Deducted via Recipe BOM', ctx1: c.supplier, ctx2: c.cat.startsWith('Non-Food') ? 'Non-Food' : c.cat
        }));
      }

      case 'pos_ing_consumption_detail': {
        const rows = [];
        completedOrders.forEach((o) =>
          (o.items || []).forEach((it) => {
            const dish = st.menu.find((m) => m.id === it.menuId);
            (dish?.recipe || []).forEach((r) => {
              const inv = st.inventory.find((i) => i.id === r.invId);
              if (!inv) return;
              rows.push({
                date: o.timestamp.slice(0, 10),
                code: o.id,
                name: `${inv.nameEn} ← ${it.qty}x ${it.nameEn}`,
                category: inv.category || 'Food — Meat',
                unit: inv.unit,
                qty: r.qty * it.qty,
                amount: Math.round(r.qty * it.qty * inv.unitCost),
                details: `FIFO Exp: ${inv.expiryDate || 'N/A'}`,
                ctx1: inv.supplier || 'Hawler Butcher Co.',
                ctx2: inv.category?.startsWith('Non-Food') ? 'Non-Food' : (inv.category || 'Food — Meat')
              });
            });
          })
        );
        return rows;
      }

      case 'ingredients_stock_summary':
        return st.inventory.map((inv) => {
          const badge = R.getStockFifoBadge(inv);
          return {
            date: R.TODAY_STR,
            code: inv.id.toUpperCase(),
            name: `${inv.nameEn} (${inv.nameKu})`,
            category: inv.category || 'Food',
            unit: inv.unit,
            qty: inv.qty,
            amount: Math.round(inv.qty * inv.unitCost),
            details: `FIFO: ${inv.expiryDate || 'Non-Food'} • ${badge.label}`,
            ctx1: inv.supplier || 'Hawler Butcher Co.',
            ctx2: inv.category?.startsWith('Non-Food') ? 'Non-Food' : (inv.category || 'Food — Meat')
          };
        });

      case 'supplier_summary':
        return (st.suppliers || []).map((sup) => ({
          date: R.TODAY_STR,
          code: sup.code,
          name: `${sup.name} (${sup.contact})`,
          category: sup.category,
          unit: 'Deliveries',
          qty: sup.deliveriesCount || 1,
          amount: sup.totalSpend || 0,
          details: `${sup.phone} • ${sup.paymentTerms} • Bal: ${R.formatIQD(sup.balanceDue || 0)}`,
          ctx1: sup.name,
          ctx2: sup.category.startsWith('Non-Food') ? 'Non-Food' : sup.category
        }));

      case 'inventory_movement_summary': {
        const movs = st.stockMovements || [];
        const stockIn = movs.filter((m) => m.type === 'stock_in');
        const fifoOut = movs.filter((m) => m.type === 'fifo_out' || m.type === 'pos_out');
        const wasteAmt = st.wasteLogs.reduce((s, w) => s + (w.loss || 0), 0);
        return [
          { date: R.TODAY_STR, code: 'MOV-IN', name: 'Stock-In Supplier Deliveries (FIFO Stamped)', category: 'Stock-In', unit: 'Deliveries', qty: stockIn.length, amount: stockIn.reduce((s, m) => s + (m.totalCost || 0), 0), details: 'Batch-tracked arrival', ctx1: 'Hawler Butcher Co.', ctx2: 'Food — Meat' },
          { date: R.TODAY_STR, code: 'MOV-POS', name: 'POS Recipe & Kitchen FIFO Consumption', category: 'POS Consumption', unit: 'Events', qty: fifoOut.length + completedOrders.length, amount: liveCogsSum + fifoOut.reduce((s, m) => s + (m.totalCost || 0), 0), details: 'Oldest batch deducted first', ctx1: 'Hawler Butcher Co.', ctx2: 'Food — Meat' },
          { date: R.TODAY_STR, code: 'MOV-WST', name: 'Meat Yield Shrinkage, Waste & Expired Write-Offs', category: 'Waste / Shrinkage', unit: 'Logs', qty: st.wasteLogs.length, amount: wasteAmt, details: 'Daily Meat Yield & FIFO Audit', ctx1: 'Hawler Butcher Co.', ctx2: 'Food — Meat' }
        ];
      }

      case 'item_movement_history': {
        const typeLabel = { stock_in: 'Stock-In (+)', pos_out: 'POS Out (-)', fifo_out: 'FIFO Issue (-)', waste: 'Waste (-)', audit: 'Audit Adj' };
        return (st.stockMovements || []).map((m) => {
          const inv = st.inventory.find((i) => i.id === m.invId);
          return {
            date: (m.timestamp || R.TODAY_STR).slice(0, 10),
            code: m.ref || m.id,
            name: `${m.itemName} — ${m.note || typeLabel[m.type] || m.type}`,
            category: typeLabel[m.type] || m.type,
            unit: m.unit || (inv ? inv.unit : 'unit'),
            qty: m.qty,
            amount: m.totalCost || 0,
            details: `${m.supplier || 'Internal'} • ${(m.timestamp || '').slice(11, 16)}`,
            ctx1: m.supplier || 'Hawler Butcher Co.',
            ctx2: inv?.category?.startsWith('Non-Food') ? 'Non-Food' : (inv?.category || 'Food — Meat')
          };
        });
      }

      default:
        return [];
    }
  }

  window.toggleReportAccordion = function (secId) {
    if (repState.openSections.has(secId)) repState.openSections.delete(secId);
    else repState.openSections.add(secId);
    renderReportsSidebar();
  };

  window.selectReportPart = function (secId, partId) {
    repState.activeSectionId = secId;
    repState.activePartId = partId;
    repState.openSections.add(secId);
    repState.ctx1 = 'All';
    repState.ctx2 = 'All';
    document.getElementById('rep-search-input').value = '';
    R.renderReportsView();
  };

  function renderReportsSidebar() {
    const container = document.getElementById('reports-sidebar-tree');
    if (!container) return;
    container.innerHTML = REPORT_TREE.map((sec) => {
      const isOpen = repState.openSections.has(sec.id);
      const isActiveSec = repState.activeSectionId === sec.id;
      return `
        <div class="rounded-xl overflow-hidden border ${isActiveSec ? 'border-[#C85A32]/60 bg-[#F4ECE4]' : 'border-[#D6C7B8] bg-[#EFE6DC]'}">
          <button type="button" onclick="toggleReportAccordion('${sec.id}')" class="w-full px-3 py-2.5 flex items-center justify-between text-start text-xs font-extrabold text-[#2C1E18] hover:bg-[#E4D7C8] transition">
            <span class="flex items-center gap-2">
              <i data-lucide="${sec.icon}" class="w-3.5 h-3.5 ${isActiveSec ? 'text-maroon-600' : 'text-[#6E5A4F]'}"></i>
              <span>${R.tr(sec.label)}</span>
            </span>
            <i data-lucide="chevron-down" class="w-3.5 h-3.5 text-[#6E5A4F] transition-transform ${isOpen ? 'rotate-180' : ''}"></i>
          </button>
          ${isOpen ? `
            <div class="px-2 pb-2 pt-1 space-y-1 bg-[#FAF6F2]/80 border-t border-[#E4D9CD]">
              ${sec.parts
                .map((p) => {
                  const active = repState.activePartId === p.id;
                  return `
                    <button type="button" onclick="selectReportPart('${sec.id}', '${p.id}')" class="w-full text-start px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition flex items-center justify-between ${
                      active ? 'bg-maroon-600 text-white shadow-sm font-bold' : 'text-[#2C1E18] hover:bg-[#EAE0D5]'
                    }">
                      <span class="leading-snug">${R.tr(p.label)}</span>
                      ${active ? '<span class="w-1.5 h-1.5 rounded-full bg-white shrink-0 ms-1"></span>' : ''}
                    </button>
                  `;
                })
                .join('')}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
    if (window.lucide) lucide.createIcons();
  }

  function renderReportsContextFilters(sec) {
    const wrap = document.getElementById('rep-context-filters');
    if (!wrap) return;
    wrap.innerHTML = `
      <div class="flex items-center gap-1.5">
        <label class="font-bold text-[#6E5A4F]">${R.tr(sec.ctx1Label)}:</label>
        <select id="rep-ctx1-sel" onchange="onRepCtxChange()" class="bg-cream border border-[#D6C7B8] rounded-xl px-2.5 py-1.5 font-semibold text-charcoal focus:outline-none">
          ${sec.ctx1Options.map((opt) => `<option value="${opt}" ${repState.ctx1 === opt ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>
      </div>
      <div class="flex items-center gap-1.5">
        <label class="font-bold text-[#6E5A4F]">${R.tr(sec.ctx2Label)}:</label>
        <select id="rep-ctx2-sel" onchange="onRepCtxChange()" class="bg-cream border border-[#D6C7B8] rounded-xl px-2.5 py-1.5 font-semibold text-charcoal focus:outline-none">
          ${sec.ctx2Options.map((opt) => `<option value="${opt}" ${repState.ctx2 === opt ? 'selected' : ''}>${opt}</option>`).join('')}
        </select>
      </div>
      <button type="button" onclick="resetReportFilters()" class="ms-auto px-2.5 py-1.5 rounded-lg bg-oak-50 hover:bg-oak-100 border border-[#D6C7B8] text-[#5C473B] font-bold transition">${R.tr("Reset Filters")}</button>
    `;
  }

  window.onRepCtxChange = function () {
    repState.ctx1 = document.getElementById('rep-ctx1-sel')?.value || 'All';
    repState.ctx2 = document.getElementById('rep-ctx2-sel')?.value || 'All';
    renderReportsTable();
  };

  window.resetReportFilters = function () {
    repState.ctx1 = 'All';
    repState.ctx2 = 'All';
    document.getElementById('rep-search-input').value = '';
    document.getElementById('rep-date-from').value = R.offsetDateStr(-30);
    document.getElementById('rep-date-to').value = R.TODAY_STR;
    R.renderReportsView();
  };

  function renderReportsTable() {
    const { part } = getActiveReportMeta();
    const from = document.getElementById('rep-date-from').value;
    const to = document.getElementById('rep-date-to').value;
    const q = (document.getElementById('rep-search-input').value || '').trim().toLowerCase();

    const allRows = buildReportRows(part.id);
    const filtered = allRows.filter((r) => {
      if (!R.inDateRange(r.date, from, to)) return false;
      if (repState.ctx1 !== 'All' && r.ctx1 !== repState.ctx1) return false;
      if (repState.ctx2 !== 'All' && r.ctx2 !== repState.ctx2) return false;
      if (q) {
        const hay = `${r.code} ${r.name} ${r.category} ${r.details || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    repState.lastFilteredRows = filtered;

    const totalQty = filtered.reduce((s, r) => s + (Number(r.qty) || 0), 0);
    const totalAmt = filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0);

    document.getElementById('rep-sum-records').textContent = filtered.length;
    document.getElementById('rep-sum-qty').textContent = totalQty.toLocaleString('en-US');
    document.getElementById('rep-sum-amount').textContent = R.formatIQD(totalAmt);

    const tbody = document.getElementById('rep-table-body');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-10 text-center text-[#8C7568] font-medium">No records match the current date range or filter criteria.</td></tr>`;
    } else {
      tbody.innerHTML = filtered
        .map(
          (r, idx) => `
          <tr class="hover:bg-cream/70 transition">
            <td class="px-3.5 py-2.5 text-center font-bold text-[#6E5A4F]">${idx + 1}</td>
            <td class="px-3.5 py-2.5 font-mono text-xs font-bold text-maroon-700">${r.code}</td>
            <td class="px-3.5 py-2.5">
              <div class="font-bold text-charcoal">${r.name}</div>
              <div class="text-[11px] text-[#6E5A4F]">${r.date}</div>
            </td>
            <td class="px-3.5 py-2.5">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-oak-50 text-[#5C473B] border border-[#D6C7B8]">${R.tr(r.category)}</span>
            </td>
            <td class="px-3.5 py-2.5 text-center font-semibold text-[#5C473B]">${r.unit}</td>
            <td class="px-3.5 py-2.5 text-end font-extrabold text-charcoal">${Number(r.qty).toLocaleString('en-US')}</td>
            <td class="px-3.5 py-2.5 text-end">
              <div class="font-extrabold ${r.amount < 0 ? 'text-brick-700' : 'text-sage-700'}">${r.amount !== 0 ? R.formatIQD(r.amount) : '—'}</div>
              ${r.details ? `<div class="text-[10px] text-[#6E5A4F]">${r.details}</div>` : ''}
            </td>
          </tr>
        `
        )
        .join('');
    }

    document.getElementById('rep-table-foot').innerHTML = `
      <tr>
        <td colspan="5" class="px-3.5 py-2.5 text-end text-xs uppercase text-[#5C473B]">Total (${filtered.length} Rows):</td>
        <td class="px-3.5 py-2.5 text-end text-sm text-maroon-700">${totalQty.toLocaleString('en-US')}</td>
        <td class="px-3.5 py-2.5 text-end text-sm text-sage-700">${R.formatIQD(totalAmt)}</td>
      </tr>
    `;
  }

  R.renderReportsView = function () {
    const { sec, part } = getActiveReportMeta();
    document.getElementById('rep-active-section').textContent = R.tr(sec.label);
    document.getElementById('rep-active-title').textContent = R.tr(part.label);
    renderReportsSidebar();
    renderReportsContextFilters(sec);
    renderReportsTable();
  };

  R.initReportsEvents = function () {
    document.getElementById('rep-search-input').addEventListener('input', renderReportsTable);
    document.getElementById('rep-date-from').addEventListener('change', renderReportsTable);
    document.getElementById('rep-date-to').addEventListener('change', renderReportsTable);

    document.getElementById('rep-export-csv-btn').addEventListener('click', () => {
      const { part } = getActiveReportMeta();
      const rows = [['No.', 'Code', 'Name', 'Categories', 'Units', 'Quantity', 'Amount_IQD', 'Details', 'Date']];
      repState.lastFilteredRows.forEach((r, idx) => {
        rows.push([
          idx + 1,
          r.code,
          `"${String(r.name).replace(/"/g, '""')}"`,
          `"${r.category}"`,
          r.unit,
          r.qty,
          r.amount,
          `"${String(r.details || '').replace(/"/g, '""')}"`,
          r.date
        ]);
      });
      const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Rebwar_${part.id}_${R.TODAY_STR}.csv`;
      a.click();
      R.showToast(`Exported ${part.label} CSV (${repState.lastFilteredRows.length} rows)!`);
    });

    document.getElementById('rep-print-btn').addEventListener('click', () => {
      const { sec, part } = getActiveReportMeta();
      const totalQty = repState.lastFilteredRows.reduce((s, r) => s + (Number(r.qty) || 0), 0);
      const totalAmt = repState.lastFilteredRows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
      document.getElementById('print-modal-title').textContent = `Report Print — ${part.label}`;
      document.getElementById('print-area').innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-weight:bold;font-size:13px;">Rebwar Restaurant &amp; Kebab</div>
          <div style="font-weight:bold;font-size:11px;">${sec.label} / ${part.label}</div>
          <div style="font-size:10px;">${document.getElementById('rep-date-from').value} to ${document.getElementById('rep-date-to').value}</div>
        </div>
        <div style="font-size:10px;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          ${repState.lastFilteredRows
            .map(
              (r, i) => `
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
              <span>${i + 1}. [${r.code}] ${r.name} (${r.qty} ${r.unit})</span>
              <span style="font-weight:bold;">${r.amount ? Number(r.amount).toLocaleString('en-US') : '—'}</span>
            </div>
          `
            )
            .join('')}
        </div>
        <div style="font-size:11px;font-weight:bold;">
          <div style="display:flex;justify-content:space-between;"><span>Total Qty:</span><span>${totalQty.toLocaleString('en-US')}</span></div>
          <div style="display:flex;justify-content:space-between;"><span>Total Amount:</span><span>${totalAmt.toLocaleString('en-US')} IQD</span></div>
        </div>
      `;
      openModal('print-modal');
    });
  };
})(window.Rebwar);
