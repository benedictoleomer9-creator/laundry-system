const $ = id => document.getElementById(id);
const STATUSES = ["Received", "Washing", "Drying", "Folding", "Ready for Pickup", "Completed", "Cancelled"];
let token = sessionStorage.getItem("token");
let userRole = sessionStorage.getItem("role");
let timer = null;
let currentServices = [];
let allOrders = [];
let allCustomers = [];
let activeQuickFilter = "all";
let activeTab = "ordersTab";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function fmt(t) {
  if (!t) return "";
  try {
    const d = new Date(typeof t === "string" ? t.replace(" ", "T") : t);
    return isNaN(d.getTime()) ? t : d.toLocaleString("en-PH", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return t;
  }
}

function fmtDate(t) {
  if (!t) return "";
  try {
    const d = new Date(t);
    return isNaN(d.getTime()) ? String(t).slice(0, 10) : d.toLocaleDateString("en-PH", { dateStyle: "medium" });
  } catch {
    return String(t).slice(0, 10);
  }
}

const php = n => "₱" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function api(path, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = token;
  const r = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const d = await r.json();
  if (r.status === 401 && token) {
    signOut();
  }
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}

function show(on) {
  $("login").hidden = on;
  $("app").hidden = !on;
  $("signOutBtn").hidden = !on;
  $("userBadge").hidden = !on;
  const username = sessionStorage.getItem("fullName") || sessionStorage.getItem("username") || "admin";
  $("userBadge").textContent = "👤 " + username;
}

function signOut() {
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("username");
  sessionStorage.removeItem("role");
  sessionStorage.removeItem("fullName");
  token = null;
  userRole = null;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  window.location.href = "login.html";
}

// ============================================================================
// SIDEBAR & NAVIGATION MODULES
// ============================================================================
const sidebar = document.getElementById("adminSidebar");
const sidebarBackdrop = document.getElementById("sidebarBackdrop");
const sidebarOpenBtn = document.getElementById("sidebarOpenBtn");
const sidebarCloseBtn = document.getElementById("sidebarCloseBtn");
const activeModuleLabel = document.getElementById("activeModuleLabel");

function openSidebar() {
  if (sidebar) sidebar.classList.add("open");
  if (sidebarBackdrop) sidebarBackdrop.classList.add("open");
}

function closeSidebar() {
  if (sidebar) sidebar.classList.remove("open");
  if (sidebarBackdrop) sidebarBackdrop.classList.remove("open");
}

if (sidebarOpenBtn) sidebarOpenBtn.addEventListener("click", openSidebar);
if (sidebarCloseBtn) sidebarCloseBtn.addEventListener("click", closeSidebar);
if (sidebarBackdrop) sidebarBackdrop.addEventListener("click", closeSidebar);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSidebar();
});

document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", async () => {
    const target = btn.dataset.tab;
    activeTab = target;
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab-panel").forEach(panel => {
      panel.hidden = panel.id !== target;
    });

    // Update active label on mobile toggle bar
    const labelSpan = btn.querySelector(".sidebar-text");
    if (activeModuleLabel && labelSpan) {
      activeModuleLabel.textContent = labelSpan.textContent.trim();
    }

    // Auto close drawer on mobile after clicking
    closeSidebar();

    await loadTabData(target);
  });
});

async function loadTabData(tab) {
  if (tab === "ordersTab") {
    await refreshOrders();
  } else if (tab === "customersTab") {
    await loadCustomers();
  } else if (tab === "paymentsTab") {
    await loadPayments();
  } else if (tab === "inventoryTab") {
    await loadInventory();
  } else if (tab === "expensesTab") {
    await loadExpenses();
  } else if (tab === "reportsTab") {
    await loadSalesInsights();
  } else if (tab === "staffMgmtTab") {
    await loadStaffManagement();
  }
}

async function start() {
  show(true);
  if ($("expDate") && !$("expDate").value) {
    $("expDate").value = new Date().toISOString().slice(0, 10);
  }
  await loadServices();
  await refreshOrders();
  await loadStats();

  if (timer) clearInterval(timer);
  timer = setInterval(async () => {
    await loadStats();
    if (activeTab === "ordersTab") await refreshOrders();
  }, 8000);
}

// ============================================================================
// SERVICES & NEW ORDER FORM
// ============================================================================
async function loadServices() {
  try {
    currentServices = await api("/api/services");
    $("sv").innerHTML = currentServices.map(s =>
      `<option value="${s.id}" data-price="${s.price_per_kg}">${esc(s.name)} (₱${Number(s.price_per_kg).toFixed(2)}/kg)</option>`
    ).join("");

    renderServicesManager(currentServices);
    updateEstimate();
  } catch (err) {
    console.error("Failed to load services:", err);
  }
}

function renderServicesManager(services) {
  $("servicesRows").innerHTML = services.map(s => `
    <tr>
      <td><strong>${esc(s.name)}</strong></td>
      <td>₱${Number(s.price_per_kg).toFixed(2)}/kg</td>
    </tr>
  `).join("");
}

function updateEstimate() {
  const opt = $("sv").selectedOptions[0];
  const rate = opt ? parseFloat(opt.dataset.price || 0) : 0;
  const weight = parseFloat($("w").value || 0);
  if (rate > 0 && weight > 0) {
    const total = rate * weight;
    $("estTotal").textContent = `₱${total.toFixed(2)} (₱${rate.toFixed(2)}/kg)`;
  } else {
    $("estTotal").textContent = "₱0.00";
  }
}

$("sv").onchange = updateEstimate;
$("w").oninput = updateEstimate;
$("paidNow").onchange = () => {
  $("newOrderPayMethod").hidden = !$("paidNow").checked;
};

// ============================================================================
// TAB 1: ORGANIZED ORDER MANAGEMENT
// ============================================================================
document.querySelectorAll("#orderQuickFilters .pill-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    activeQuickFilter = btn.dataset.qfilter;
    document.querySelectorAll("#orderQuickFilters .pill-btn").forEach(b => b.classList.toggle("active", b === btn));
    applyOrderFilters();
  });
});

async function refreshOrders() {
  try {
    if (document.activeElement && document.activeElement.tagName === "SELECT" && $("rows").contains(document.activeElement)) {
      return;
    }
    allOrders = await api("/api/orders");
    applyOrderFilters();
  } catch (err) {
    console.error("Refresh error:", err);
  }
}

function applyOrderFilters() {
  const q = ($("orderSearch").value || "").trim().toLowerCase();
  const st = $("statusFilter").value;

  const filtered = allOrders.filter(r => {
    const matchQ = !q || (
      (r.tracking_code && r.tracking_code.toLowerCase().includes(q)) ||
      (r.customer && r.customer.toLowerCase().includes(q)) ||
      (r.phone && r.phone.toLowerCase().includes(q))
    );
    const matchStatus = !st || r.status === st;

    let matchQuick = true;
    if (activeQuickFilter === "active") {
      matchQuick = !["Completed", "Cancelled"].includes(r.status);
    } else if (activeQuickFilter === "ready") {
      matchQuick = r.status === "Ready for Pickup";
    } else if (activeQuickFilter === "completed") {
      matchQuick = r.status === "Completed";
    } else if (activeQuickFilter === "unpaid") {
      matchQuick = r.payment_status !== "Paid" && r.status !== "Cancelled";
    }

    return matchQ && matchStatus && matchQuick;
  });

  $("empty").hidden = filtered.length > 0;
  $("rows").innerHTML = filtered.map(r => {
    const statusClass = r.status === "Cancelled" ? "status-cancelled" : r.status === "Ready for Pickup" ? "status-ready" : r.status === "Completed" ? "status-completed" : "";
    const payState = r.payment_status || "Unpaid";
    const payClass = payState === "Paid" ? "pay-paid" : payState === "Partial" ? "pay-partial" : "pay-unpaid";
    const balance = Math.max(Number(r.total) - Number(r.amount_paid || 0), 0);

    return `
      <tr>
        <td>
          <a href="index.html?code=${encodeURIComponent(r.tracking_code)}" target="_blank" class="pill tracking-pill" title="Click to open customer tracking page">
            ${esc(r.tracking_code)} ↗
          </a>
          <br><small style="color:var(--ink2)">${esc(fmt(r.created_at))}</small>
        </td>
        <td>
          <strong>${esc(r.customer)}</strong><br>
          <small>${esc(r.phone)}</small>
        </td>
        <td>
          ${esc(r.service)}<br>
          <small>${esc(r.weight_kg)} kg @ ₱${Number(r.price_per_kg || 0).toFixed(2)}</small>
        </td>
        <td>
          <strong>${php(r.total)}</strong><br>
          <span class="pay-badge ${payClass}">${esc(payState)}</span>
          ${balance > 0 && r.status !== "Cancelled" ? `<button type="button" class="ghost small-btn" style="padding:0.12rem 0.45rem;font-size:0.74rem;margin-left:0.2rem;" onclick="openPaymentModal(${r.id}, '${esc(r.tracking_code)}', ${balance})">Pay</button>` : ""}
        </td>
        <td>
          <select data-id="${r.id}" class="status-select ${statusClass}" aria-label="Status for ${r.tracking_code}">
            ${STATUSES.map(s => `<option value="${s}" ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </td>
        <td>
          <div class="row-actions">
            <button class="ghost action-btn" onclick="openClaimSlip('${r.id}')" title="Print Claim Slip">🖨️</button>
            <button class="ghost action-btn danger-btn" onclick="deleteOrder(${r.id}, '${esc(r.tracking_code)}')" title="Delete Order">&times;</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

$("orderSearch").oninput = applyOrderFilters;
$("statusFilter").onchange = applyOrderFilters;

async function loadStats() {
  try {
    const stats = await api("/api/stats");
    $("statTotal").textContent = stats.totalOrders ?? 0;
    $("statActive").textContent = stats.activeOrders ?? 0;
    $("statReady").textContent = stats.readyOrders ?? 0;
    $("statRev").textContent = php(stats.totalRevenue ?? 0);
  } catch (err) {
    console.error("Failed to load statistics:", err);
  }
}

// Login form removed - auth handled by login.html
// Legacy support: if someone accesses admin.html directly
// they'll be redirected to login.html

$("nf").onsubmit = async e => {
  e.preventDefault();
  const btn = $("createOrderBtn");
  btn.disabled = true;
  btn.textContent = "Creating...";
  $("nmsg").textContent = "";

  try {
    const orderData = {
      name: $("n").value.trim(),
      phone: $("ph").value.trim(),
      address: $("ad").value.trim(),
      serviceId: +$("sv").value,
      weight: +$("w").value,
      paidNow: $("paidNow").checked,
      paymentMethod: $("newOrderPayMethod").value
    };

    const res = await api("/api/orders", "POST", orderData);
    $("nmsg").className = "msg ok";
    $("nmsg").innerHTML = `
      <span>✓ Order <strong>${esc(res.trackingCode)}</strong> created! Total: <strong>₱${Number(res.total).toFixed(2)}</strong> (${esc(res.paymentStatus)}).</span>
      <button type="button" class="ghost" style="margin-top:.4rem;padding:.3rem .6rem;" onclick="showReceiptModal(${JSON.stringify(res).replace(/"/g, '&quot;')})">🖨️ Print Claim Slip Now</button>
    `;

    $("n").value = "";
    $("ph").value = "";
    $("ad").value = "";
    $("w").value = "";
    $("paidNow").checked = false;
    $("newOrderPayMethod").hidden = true;
    updateEstimate();

    await refreshOrders();
    await loadStats();

    showReceiptModal(res);
  } catch (err) {
    $("nmsg").className = "msg";
    $("nmsg").textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Create Order";
  }
};

$("rows").onchange = async e => {
  if (e.target.tagName !== "SELECT") return;
  const select = e.target;
  const id = +select.dataset.id;
  const newStatus = select.value;
  try {
    await api("/api/orders/status", "PUT", { id, status: newStatus });
    select.blur();
    await loadStats();
    await refreshOrders();
  } catch (err) {
    alert("Could not update status: " + err.message);
    await refreshOrders();
  }
};

window.deleteOrder = async function(id, code) {
  if (!confirm(`Are you sure you want to delete order ${code}? This cannot be undone.`)) {
    return;
  }
  try {
    await api(`/api/orders?id=${id}`, "DELETE");
    await refreshOrders();
    await loadStats();
  } catch (err) {
    alert("Could not delete order: " + err.message);
  }
};

// ============================================================================
// TAB 2: CUSTOMER RECORDS
// ============================================================================
async function loadCustomers() {
  try {
    allCustomers = await api("/api/customers");
    renderCustomers();
  } catch (err) {
    console.error("Failed to load customers:", err);
  }
}

function renderCustomers() {
  const q = ($("custSearch").value || "").trim().toLowerCase();
  const filtered = allCustomers.filter(c =>
    !q ||
    (c.name && c.name.toLowerCase().includes(q)) ||
    (c.phone && c.phone.toLowerCase().includes(q)) ||
    (c.address && c.address.toLowerCase().includes(q))
  );
  $("custEmpty").hidden = filtered.length > 0;
  $("custRows").innerHTML = filtered.map(c => `
    <tr>
      <td><strong>${esc(c.name)}</strong><br><small>${esc(c.phone)}</small></td>
      <td><small>${esc(c.address || "—")}</small></td>
      <td><strong>${c.order_count || 0}</strong></td>
      <td><strong>${php(c.total_spent)}</strong></td>
      <td style="color:${Number(c.unpaid_balance) > 0 ? 'var(--err)' : 'var(--ok)'}; font-weight:700;">
        ${php(c.unpaid_balance)}
      </td>
      <td>
        <button type="button" class="ghost small-btn" onclick="editCustomer(${c.id}, '${esc(c.name)}', '${esc(c.phone)}', '${esc(c.address || "")}')">Edit</button>
      </td>
    </tr>
  `).join("");
}

$("custSearch").oninput = renderCustomers;

window.editCustomer = function(id, name, phone, address) {
  $("custId").value = id;
  $("custName").value = name;
  $("custPhone").value = phone;
  $("custAddr").value = address;
  $("saveCustBtn").textContent = "Update Customer";
  $("resetCustBtn").hidden = false;
  $("custMsg").textContent = "";
};

$("resetCustBtn").onclick = () => {
  $("custId").value = "";
  $("custForm").reset();
  $("saveCustBtn").textContent = "Save Customer";
  $("resetCustBtn").hidden = true;
};

$("custForm").onsubmit = async e => {
  e.preventDefault();
  $("custMsg").textContent = "";
  const id = $("custId").value;
  const payload = {
    name: $("custName").value.trim(),
    phone: $("custPhone").value.trim(),
    address: $("custAddr").value.trim()
  };
  try {
    if (id) {
      await api(`/api/customers/${id}`, "PUT", payload);
      $("custMsg").textContent = "✓ Customer updated!";
    } else {
      await api("/api/customers", "POST", payload);
      $("custMsg").textContent = "✓ Customer added!";
    }
    $("custMsg").className = "msg ok";
    $("resetCustBtn").click();
    await loadCustomers();
  } catch (err) {
    $("custMsg").className = "msg";
    $("custMsg").textContent = err.message;
  }
};

// ============================================================================
// TAB 3: PAYMENT MONITORING
// ============================================================================
async function loadPayments() {
  try {
    const [payData, orders] = await Promise.all([
      api("/api/payments"),
      api("/api/orders")
    ]);
    allOrders = orders;
    const s = payData.summary || {};
    $("payGross").textContent = php(s.gross_billed);
    $("payCollected").textContent = php(s.total_collected);
    $("payUnpaid").textContent = php(s.total_unpaid);
    $("payCounts").textContent = `${s.paid_count || 0} / ${s.unpaid_count || 0}`;

    const unpaid = orders.filter(o => o.payment_status !== "Paid" && o.status !== "Cancelled");
    $("unpaidEmpty").hidden = unpaid.length > 0;
    $("unpaidRows").innerHTML = unpaid.map(o => {
      const bal = Math.max(Number(o.total) - Number(o.amount_paid || 0), 0);
      return `
        <tr>
          <td><strong>${esc(o.tracking_code)}</strong><br><small>${esc(o.status)}</small></td>
          <td>${esc(o.customer)}<br><small>${esc(o.phone)}</small></td>
          <td>${php(o.total)}</td>
          <td style="color:var(--err);font-weight:700;">${php(bal)}</td>
          <td>
            <button type="button" class="small-btn" onclick="openPaymentModal(${o.id}, '${esc(o.tracking_code)}', ${bal})">Record Payment</button>
          </td>
        </tr>
      `;
    }).join("");

    const logs = payData.payments || [];
    $("paymentLogEmpty").hidden = logs.length > 0;
    $("paymentLogRows").innerHTML = logs.map(p => `
      <tr>
        <td><strong>${esc(p.tracking_code)}</strong></td>
        <td>${esc(p.customer)}</td>
        <td style="color:var(--ok);font-weight:700;">${php(p.amount)}</td>
        <td>${esc(p.method)}${p.reference_no ? `<br><small>${esc(p.reference_no)}</small>` : ""}</td>
        <td><small>${esc(fmt(p.paid_at))}</small></td>
      </tr>
    `).join("");
  } catch (err) {
    console.error("Failed to load payments:", err);
  }
}

window.openPaymentModal = function(orderId, code, balance) {
  $("payOrderId").value = orderId;
  $("payAmount").value = Number(balance).toFixed(2);
  $("payRef").value = "";
  $("payNotes").value = "";
  $("payModalMsg").textContent = "";
  $("payModalInfo").textContent = `Order ${code} — Balance Due: ${php(balance)}`;
  $("paymentModal").showModal();
};

$("closePayModalBtn").onclick = () => $("paymentModal").close();

$("payForm").onsubmit = async e => {
  e.preventDefault();
  $("payModalMsg").textContent = "";
  try {
    await api("/api/payments", "POST", {
      orderId: +$("payOrderId").value,
      amount: +$("payAmount").value,
      method: $("payMethod").value,
      referenceNo: $("payRef").value.trim(),
      notes: $("payNotes").value.trim()
    });
    $("paymentModal").close();
    await loadStats();
    if (activeTab === "paymentsTab") await loadPayments();
    await refreshOrders();
  } catch (err) {
    $("payModalMsg").className = "msg";
    $("payModalMsg").textContent = err.message;
  }
};

// ============================================================================
// TAB 4: INVENTORY MANAGEMENT
// ============================================================================
async function loadInventory() {
  try {
    const data = await api("/api/inventory");
    const items = data.items || [];
    const lowItems = items.filter(i => i.is_low_stock);
    if (lowItems.length > 0) {
      $("lowStockBanner").hidden = false;
      $("lowStockBanner").textContent = `⚠️ Low Stock Alert: ${lowItems.map(i => `${i.name} (${i.quantity} ${i.unit})`).join(", ")}`;
    } else {
      $("lowStockBanner").hidden = true;
    }

    $("invEmpty").hidden = items.length > 0;
    $("invRows").innerHTML = items.map(i => `
      <tr>
        <td>
          <strong>${esc(i.name)}</strong>
          ${i.is_low_stock ? `<br><span class="pay-badge pay-unpaid">Low Stock (min ${i.reorder_level})</span>` : ""}
        </td>
        <td><small>${esc(i.category)}</small></td>
        <td><strong>${Number(i.quantity)} ${esc(i.unit)}</strong></td>
        <td>
          <div class="qty-controls">
            <button type="button" class="ghost qty-btn" onclick="adjustStock(${i.id}, -1, 'Daily usage')">-1</button>
            <button type="button" class="ghost qty-btn" onclick="adjustStock(${i.id}, 1, 'Restock')">+1</button>
            <button type="button" class="ghost qty-btn" onclick="adjustStock(${i.id}, 5, 'Restock')">+5</button>
          </div>
        </td>
        <td>
          <button type="button" class="ghost action-btn danger-btn" onclick="deleteInventoryItem(${i.id}, '${esc(i.name)}')" title="Remove Item">&times;</button>
        </td>
      </tr>
    `).join("");
  } catch (err) {
    console.error("Failed to load inventory:", err);
  }
}

window.adjustStock = async function(id, changeQty, reason) {
  try {
    await api(`/api/inventory/${id}/adjust`, "PUT", { changeQty, reason });
    await loadInventory();
  } catch (err) {
    alert(err.message);
  }
};

window.deleteInventoryItem = async function(id, name) {
  if (!confirm(`Remove "${name}" from inventory?`)) return;
  try {
    await api(`/api/inventory/${id}`, "DELETE");
    await loadInventory();
  } catch (err) {
    alert(err.message);
  }
};

$("invForm").onsubmit = async e => {
  e.preventDefault();
  $("invMsg").textContent = "";
  try {
    await api("/api/inventory", "POST", {
      name: $("invName").value.trim(),
      category: $("invCat").value,
      quantity: +$("invQty").value,
      unit: $("invUnit").value.trim(),
      reorderLevel: +$("invReorder").value
    });
    $("invMsg").className = "msg ok";
    $("invMsg").textContent = "✓ Supply item added!";
    $("invName").value = "";
    await loadInventory();
  } catch (err) {
    $("invMsg").className = "msg";
    $("invMsg").textContent = err.message;
  }
};

// ============================================================================
// TAB 5: EXPENSE TRACKING
// ============================================================================
async function loadExpenses() {
  try {
    const data = await api("/api/expenses");
    const items = data.items || [];
    const sum = data.summary || {};
    $("expTotal").textContent = php(sum.total_expenses);
    $("expMonth").textContent = php(sum.month_expenses);
    $("expCount").textContent = sum.expense_count || 0;

    $("expEmpty").hidden = items.length > 0;
    $("expRows").innerHTML = items.map(x => `
      <tr>
        <td><small>${esc(fmtDate(x.expense_date))}</small></td>
        <td><span class="pill">${esc(x.category)}</span></td>
        <td>${esc(x.description)}</td>
        <td style="color:var(--err);font-weight:700;">${php(x.amount)}</td>
        <td>
          <button type="button" class="ghost action-btn danger-btn" onclick="deleteExpense(${x.id})" title="Delete Expense">&times;</button>
        </td>
      </tr>
    `).join("");
  } catch (err) {
    console.error("Failed to load expenses:", err);
  }
}

window.deleteExpense = async function(id) {
  if (!confirm("Delete this expense entry?")) return;
  try {
    await api(`/api/expenses/${id}`, "DELETE");
    await loadExpenses();
  } catch (err) {
    alert(err.message);
  }
};

$("expForm").onsubmit = async e => {
  e.preventDefault();
  $("expMsg").textContent = "";
  try {
    await api("/api/expenses", "POST", {
      category: $("expCat").value,
      description: $("expDesc").value.trim(),
      amount: +$("expAmt").value,
      expenseDate: $("expDate").value
    });
    $("expMsg").className = "msg ok";
    $("expMsg").textContent = "✓ Expense recorded!";
    $("expDesc").value = "";
    $("expAmt").value = "";
    await loadExpenses();
  } catch (err) {
    $("expMsg").className = "msg";
    $("expMsg").textContent = err.message;
  }
};

// ============================================================================
// TAB 6: SALES REPORTS & INSIGHTS
// ============================================================================
async function loadSalesInsights() {
  try {
    const data = await api("/api/reports/insights");
    const k = data.kpis || {};
    $("repGross").textContent = php(k.grossRevenue);
    $("repCollected").textContent = php(k.collectedRevenue);
    $("repExpenses").textContent = php(k.totalExpenses);
    $("repNet").textContent = php(k.netProfit);
    $("repNet").style.color = Number(k.netProfit) >= 0 ? "var(--ok)" : "var(--err)";

    $("repServiceRows").innerHTML = (data.topServices || []).map(s => `
      <tr>
        <td><strong>${esc(s.service)}</strong></td>
        <td>${s.order_count}</td>
        <td>${Number(s.total_kg).toFixed(1)} kg</td>
        <td><strong>${php(s.revenue)}</strong></td>
      </tr>
    `).join("");

    const methods = data.paymentMethods || [];
    $("repMethodRows").innerHTML = methods.length
      ? methods.map(m => `
          <tr>
            <td><strong>${esc(m.method)}</strong></td>
            <td>${m.tx_count}</td>
            <td><strong>${php(m.total_amount)}</strong></td>
          </tr>
        `).join("")
      : `<tr><td colspan="3" style="text-align:center;color:var(--ink2)">No payment transactions recorded yet.</td></tr>`;

    const daily = data.dailySummary || [];
    $("repDailyRows").innerHTML = daily.length
      ? daily.map(d => `
          <tr>
            <td>${esc(fmtDate(d.order_date))}</td>
            <td>${d.total_orders}</td>
            <td>${d.completed_orders}</td>
            <td>${php(d.daily_revenue)}</td>
            <td style="color:var(--err);">${php(d.daily_expense)}</td>
            <td style="color:${Number(d.net_profit) >= 0 ? 'var(--ok)' : 'var(--err)'};font-weight:700;">${php(d.net_profit)}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="6" style="text-align:center;color:var(--ink2)">No daily records yet.</td></tr>`;
  } catch (err) {
    console.error("Failed to load sales insights:", err);
  }
}

// ============================================================================
// CLAIM SLIP & SERVICES MODALS
// ============================================================================
window.openClaimSlip = function(id) {
  const order = allOrders.find(o => String(o.id) === String(id));
  if (!order) return;
  showReceiptModal({
    trackingCode: order.tracking_code,
    customer: order.customer,
    phone: order.phone,
    service: order.service,
    weight: order.weight_kg,
    pricePerKg: order.price_per_kg,
    total: order.total,
    created_at: order.created_at
  });
};

window.showReceiptModal = function(ord) {
  $("recCode").textContent = ord.trackingCode || ord.tracking_code;
  $("recCustomer").textContent = ord.customer || "";
  $("recPhone").textContent = ord.phone || "N/A";
  $("recService").textContent = ord.service || "";
  $("recWeight").textContent = (ord.weight || ord.weight_kg) + " kg";
  $("recRate").textContent = ord.pricePerKg ? `₱${Number(ord.pricePerKg).toFixed(2)}/kg` : "Standard";
  $("recTotal").textContent = "₱" + Number(ord.total).toFixed(2);
  $("recDate").textContent = fmt(ord.created_at || new Date().toISOString());

  const trackingUrl = window.location.origin + "/index.html?code=" + encodeURIComponent(ord.trackingCode || ord.tracking_code);
  $("recTrackUrl").textContent = trackingUrl;

  const modal = $("receiptModal");
  modal.hidden = false;
  modal.classList.remove("is-hidden");
  modal.style.display = "flex";
};

window.closeReceiptModal = function() {
  const modal = $("receiptModal");
  if (modal) {
    modal.hidden = true;
    modal.classList.add("is-hidden");
    modal.style.display = "none";
  }
};

if ($("closeReceiptBtn")) {
  $("closeReceiptBtn").onclick = window.closeReceiptModal;
}

const receiptModalEl = $("receiptModal");
if (receiptModalEl) {
  receiptModalEl.onclick = (e) => {
    if (e.target === receiptModalEl) {
      window.closeReceiptModal();
    }
  };
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    window.closeReceiptModal();
  }
});

$("openServicesBtn").onclick = () => {
  $("servicesModal").showModal();
};
$("closeServicesBtn").onclick = () => {
  $("servicesModal").close();
};

$("serviceForm").onsubmit = async e => {
  e.preventDefault();
  $("srvMsg").textContent = "";
  try {
    const sName = $("srvName").value.trim();
    const sPrice = parseFloat($("srvPrice").value);
    await api("/api/services", "POST", { name: sName, price_per_kg: sPrice });
    $("srvMsg").className = "msg ok";
    $("srvMsg").textContent = "Service saved!";
    $("srvName").value = "";
    $("srvPrice").value = "";
    await loadServices();
  } catch (err) {
    $("srvMsg").className = "msg";
    $("srvMsg").textContent = err.message;
  }
};

$("signOutBtn").onclick = signOut;

const adminMenuBtn = $("adminMenuBtn");
const adminNav = $("adminNav");
if (adminMenuBtn && adminNav) {
  adminMenuBtn.addEventListener("click", () => {
    const isOpen = adminNav.classList.toggle("open");
    adminMenuBtn.setAttribute("aria-expanded", String(isOpen));
    adminMenuBtn.textContent = isOpen ? "✕" : "☰";
  });
}

// ============================================================================
// TAB 7: STAFF MANAGEMENT (Admin Only)
// ============================================================================
async function loadStaffManagement() {
  try {
    const [pending, all] = await Promise.all([
      api("/api/staff/pending"),
      api("/api/staff")
    ]);

    // Pending staff
    $("pendingStaffEmpty").hidden = pending.length > 0;
    $("pendingStaffRows").innerHTML = pending.map(s => `
      <tr>
        <td><strong>${esc(s.full_name)}</strong></td>
        <td>${esc(s.username)}</td>
        <td>${esc(s.email || "—")}</td>
        <td><small>${esc(fmt(s.created_at))}</small></td>
        <td>
          <div class="row-actions" style="gap:0.4rem;">
            <button type="button" class="small-btn" style="background:var(--ok);border:0;" onclick="approveStaff(${s.id}, '${esc(s.full_name)}')">✓ Verify</button>
            <button type="button" class="ghost small-btn danger-btn" onclick="rejectStaff(${s.id}, '${esc(s.full_name)}')">✕ Reject</button>
          </div>
        </td>
      </tr>
    `).join("");

    // All staff
    const verified = all.filter(s => s.is_verified);
    $("allStaffEmpty").hidden = verified.length > 0;
    $("allStaffRows").innerHTML = verified.map(s => `
      <tr>
        <td><strong>${esc(s.full_name)}</strong></td>
        <td>${esc(s.username)}</td>
        <td>${esc(s.email || "—")}</td>
        <td><span class="pay-badge pay-paid">Verified</span></td>
        <td><small>${esc(fmt(s.created_at))}</small></td>
      </tr>
    `).join("");
  } catch (err) {
    console.error("Failed to load staff:", err);
  }
}

window.approveStaff = async function(id, name) {
  if (!confirm(`Verify and grant access to "${name}"?`)) return;
  try {
    await api(`/api/staff/${id}/verify`, "PUT");
    await loadStaffManagement();
  } catch (err) { alert(err.message); }
};

window.rejectStaff = async function(id, name) {
  if (!confirm(`Reject and remove "${name}"'s registration?`)) return;
  try {
    await api(`/api/staff/${id}/reject`, "DELETE");
    await loadStaffManagement();
  } catch (err) { alert(err.message); }
};

// Auth check: redirect to login if no admin token
if (token && (userRole === 'admin' || !userRole)) {
  // If role wasn't set (legacy sessions), treat as admin
  if (!userRole) sessionStorage.setItem('role', 'admin');
  show(true);
  start();
} else if (token && userRole === 'staff') {
  // Staff trying to access admin page, redirect them
  window.location.href = 'staff.html';
} else {
  // Not logged in
  $("login").hidden = false;
  $("app").hidden = true;
}
