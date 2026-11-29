// ==============================================================================
// STAFF DASHBOARD JS (Limited Access: Orders, Payments, Inventory, Expenses Record Only)
// ==============================================================================
const $ = id => document.getElementById(id);
const STATUSES = ["Received", "Washing", "Drying", "Folding", "Ready for Pickup", "Completed", "Cancelled"];
let token = sessionStorage.getItem("token");
let userRole = sessionStorage.getItem("role");
let timer = null;
let currentServices = [];
let allOrders = [];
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
  } catch { return t; }
}

function fmtDate(t) {
  if (!t) return "";
  try {
    const d = new Date(t);
    return isNaN(d.getTime()) ? String(t).slice(0, 10) : d.toLocaleDateString("en-PH", { dateStyle: "medium" });
  } catch { return String(t).slice(0, 10); }
}

const php = n => "₱" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function api(path, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = token;
  const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json();
  if (r.status === 401 && token) { signOut(); }
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}

// Auth check
function checkAuth() {
  if (!token || userRole !== 'staff') {
    $("noAccess").hidden = false;
    $("app").hidden = true;
    return false;
  }
  $("noAccess").hidden = true;
  $("app").hidden = false;
  $("signOutBtn").hidden = false;
  $("userBadge").hidden = false;
  const fullName = sessionStorage.getItem("fullName") || sessionStorage.getItem("username") || "Staff";
  $("userBadge").textContent = "👷 " + fullName;
  return true;
}

function signOut() {
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("username");
  sessionStorage.removeItem("role");
  sessionStorage.removeItem("fullName");
  token = null;
  userRole = null;
  if (timer) { clearInterval(timer); timer = null; }
  window.location.href = "login.html";
}

// ============================================================================
// SIDEBAR & NAVIGATION
// ============================================================================
const sidebar = $("adminSidebar");
const sidebarBackdrop = $("sidebarBackdrop");
const sidebarOpenBtn = $("sidebarOpenBtn");
const sidebarCloseBtn = $("sidebarCloseBtn");
const activeModuleLabel = $("activeModuleLabel");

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
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSidebar(); });

document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", async () => {
    const target = btn.dataset.tab;
    activeTab = target;
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab-panel").forEach(panel => { panel.hidden = panel.id !== target; });
    const labelSpan = btn.querySelector(".sidebar-text");
    if (activeModuleLabel && labelSpan) activeModuleLabel.textContent = labelSpan.textContent.trim();
    closeSidebar();
    await loadTabData(target);
  });
});

async function loadTabData(tab) {
  if (tab === "ordersTab") await refreshOrders();
  else if (tab === "paymentsTab") await loadPayments();
  else if (tab === "inventoryTab") await loadInventory();
  else if (tab === "expensesTab") { /* Expense tab is record-only, no data to load */ }
}

async function start() {
  if (!checkAuth()) return;
  if ($("expDate") && !$("expDate").value) $("expDate").value = new Date().toISOString().slice(0, 10);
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
// SERVICES & NEW ORDER
// ============================================================================
async function loadServices() {
  try {
    currentServices = await api("/api/services");
    $("sv").innerHTML = currentServices.map(s =>
      `<option value="${s.id}" data-price="${s.price_per_kg}">${esc(s.name)} (₱${Number(s.price_per_kg).toFixed(2)}/kg)</option>`
    ).join("");
    updateEstimate();
  } catch (err) { console.error("Failed to load services:", err); }
}

function updateEstimate() {
  const opt = $("sv").selectedOptions[0];
  const rate = opt ? parseFloat(opt.dataset.price || 0) : 0;
  const weight = parseFloat($("w").value || 0);
  if (rate > 0 && weight > 0) {
    $("estTotal").textContent = `₱${(rate * weight).toFixed(2)} (₱${rate.toFixed(2)}/kg)`;
  } else { $("estTotal").textContent = "₱0.00"; }
}

$("sv").onchange = updateEstimate;
$("w").oninput = updateEstimate;
$("paidNow").onchange = () => { $("newOrderPayMethod").hidden = !$("paidNow").checked; };

// ============================================================================
// ORDERS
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
    if (document.activeElement && document.activeElement.tagName === "SELECT" && $("rows").contains(document.activeElement)) return;
    allOrders = await api("/api/orders");
    applyOrderFilters();
  } catch (err) { console.error("Refresh error:", err); }
}

function applyOrderFilters() {
  const q = ($("orderSearch").value || "").trim().toLowerCase();
  const st = $("statusFilter").value;
  const filtered = allOrders.filter(r => {
    const matchQ = !q || (r.tracking_code && r.tracking_code.toLowerCase().includes(q)) || (r.customer && r.customer.toLowerCase().includes(q)) || (r.phone && r.phone.toLowerCase().includes(q));
    const matchStatus = !st || r.status === st;
    let matchQuick = true;
    if (activeQuickFilter === "active") matchQuick = !["Completed", "Cancelled"].includes(r.status);
    else if (activeQuickFilter === "ready") matchQuick = r.status === "Ready for Pickup";
    else if (activeQuickFilter === "completed") matchQuick = r.status === "Completed";
    else if (activeQuickFilter === "unpaid") matchQuick = r.payment_status !== "Paid" && r.status !== "Cancelled";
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
        <td><strong>${esc(r.customer)}</strong><br><small>${esc(r.phone)}</small></td>
        <td>${esc(r.service)}<br><small>${esc(r.weight_kg)} kg @ ₱${Number(r.price_per_kg || 0).toFixed(2)}</small></td>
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
  } catch (err) { console.error("Failed to load statistics:", err); }
}

$("nf").onsubmit = async e => {
  e.preventDefault();
  const btn = $("createOrderBtn");
  btn.disabled = true; btn.textContent = "Creating..."; $("nmsg").textContent = "";
  try {
    const res = await api("/api/orders", "POST", {
      name: $("n").value.trim(), phone: $("ph").value.trim(), address: $("ad").value.trim(),
      serviceId: +$("sv").value, weight: +$("w").value,
      paidNow: $("paidNow").checked, paymentMethod: $("newOrderPayMethod").value
    });
    $("nmsg").className = "msg ok";
    $("nmsg").innerHTML = `<span>✓ Order <strong>${esc(res.trackingCode)}</strong> created! Total: <strong>₱${Number(res.total).toFixed(2)}</strong>.</span>`;
    $("n").value = ""; $("ph").value = ""; $("ad").value = ""; $("w").value = "";
    $("paidNow").checked = false; $("newOrderPayMethod").hidden = true; updateEstimate();
    await refreshOrders(); await loadStats();
    showReceiptModal(res);
  } catch (err) { $("nmsg").className = "msg"; $("nmsg").textContent = err.message; }
  finally { btn.disabled = false; btn.textContent = "Create Order"; }
};

$("rows").onchange = async e => {
  if (e.target.tagName !== "SELECT") return;
  const select = e.target;
  try {
    await api("/api/orders/status", "PUT", { id: +select.dataset.id, status: select.value });
    select.blur(); await loadStats(); await refreshOrders();
  } catch (err) { alert("Could not update status: " + err.message); await refreshOrders(); }
};

// ============================================================================
// PAYMENTS
// ============================================================================
async function loadPayments() {
  try {
    const [payData, orders] = await Promise.all([api("/api/payments"), api("/api/orders")]);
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
      return `<tr>
        <td><strong>${esc(o.tracking_code)}</strong><br><small>${esc(o.status)}</small></td>
        <td>${esc(o.customer)}<br><small>${esc(o.phone)}</small></td>
        <td>${php(o.total)}</td>
        <td style="color:var(--err);font-weight:700;">${php(bal)}</td>
        <td><button type="button" class="small-btn" onclick="openPaymentModal(${o.id}, '${esc(o.tracking_code)}', ${bal})">Record Payment</button></td>
      </tr>`;
    }).join("");

    const logs = payData.payments || [];
    $("paymentLogEmpty").hidden = logs.length > 0;
    $("paymentLogRows").innerHTML = logs.map(p => `<tr>
      <td><strong>${esc(p.tracking_code)}</strong></td>
      <td>${esc(p.customer)}</td>
      <td style="color:var(--ok);font-weight:700;">${php(p.amount)}</td>
      <td>${esc(p.method)}${p.reference_no ? `<br><small>${esc(p.reference_no)}</small>` : ""}</td>
      <td><small>${esc(fmt(p.paid_at))}</small></td>
    </tr>`).join("");
  } catch (err) { console.error("Failed to load payments:", err); }
}

window.openPaymentModal = function(orderId, code, balance) {
  $("payOrderId").value = orderId;
  $("payAmount").value = Number(balance).toFixed(2);
  $("payRef").value = ""; $("payNotes").value = ""; $("payModalMsg").textContent = "";
  $("payModalInfo").textContent = `Order ${code} — Balance Due: ${php(balance)}`;
  $("paymentModal").showModal();
};

$("closePayModalBtn").onclick = () => $("paymentModal").close();

$("payForm").onsubmit = async e => {
  e.preventDefault(); $("payModalMsg").textContent = "";
  try {
    await api("/api/payments", "POST", {
      orderId: +$("payOrderId").value, amount: +$("payAmount").value,
      method: $("payMethod").value, referenceNo: $("payRef").value.trim(), notes: $("payNotes").value.trim()
    });
    $("paymentModal").close(); await loadStats();
    if (activeTab === "paymentsTab") await loadPayments();
    await refreshOrders();
  } catch (err) { $("payModalMsg").className = "msg"; $("payModalMsg").textContent = err.message; }
};

// ============================================================================
// INVENTORY
// ============================================================================
async function loadInventory() {
  try {
    const data = await api("/api/inventory");
    const items = data.items || [];
    const lowItems = items.filter(i => i.is_low_stock);
    if (lowItems.length > 0) {
      $("lowStockBanner").hidden = false;
      $("lowStockBanner").textContent = `⚠️ Low Stock Alert: ${lowItems.map(i => `${i.name} (${i.quantity} ${i.unit})`).join(", ")}`;
    } else { $("lowStockBanner").hidden = true; }

    $("invEmpty").hidden = items.length > 0;
    $("invRows").innerHTML = items.map(i => `<tr>
      <td><strong>${esc(i.name)}</strong>${i.is_low_stock ? `<br><span class="pay-badge pay-unpaid">Low Stock (min ${i.reorder_level})</span>` : ""}</td>
      <td><small>${esc(i.category)}</small></td>
      <td><strong>${Number(i.quantity)} ${esc(i.unit)}</strong></td>
      <td>
        <div class="qty-controls">
          <button type="button" class="ghost qty-btn" onclick="adjustStock(${i.id}, -1, 'Daily usage')">-1</button>
          <button type="button" class="ghost qty-btn" onclick="adjustStock(${i.id}, 1, 'Restock')">+1</button>
          <button type="button" class="ghost qty-btn" onclick="adjustStock(${i.id}, 5, 'Restock')">+5</button>
        </div>
      </td>
    </tr>`).join("");
  } catch (err) { console.error("Failed to load inventory:", err); }
}

window.adjustStock = async function(id, changeQty, reason) {
  try { await api(`/api/inventory/${id}/adjust`, "PUT", { changeQty, reason }); await loadInventory(); }
  catch (err) { alert(err.message); }
};

$("invForm").onsubmit = async e => {
  e.preventDefault(); $("invMsg").textContent = "";
  try {
    await api("/api/inventory", "POST", {
      name: $("invName").value.trim(), category: $("invCat").value,
      quantity: +$("invQty").value, unit: $("invUnit").value.trim(), reorderLevel: +$("invReorder").value
    });
    $("invMsg").className = "msg ok"; $("invMsg").textContent = "✓ Supply item added!";
    $("invName").value = ""; await loadInventory();
  } catch (err) { $("invMsg").className = "msg"; $("invMsg").textContent = err.message; }
};

// ============================================================================
// EXPENSES (Record Only - Staff cannot see history/totals)
// ============================================================================
$("expForm").onsubmit = async e => {
  e.preventDefault(); $("expMsg").textContent = "";
  try {
    await api("/api/expenses", "POST", {
      category: $("expCat").value, description: $("expDesc").value.trim(),
      amount: +$("expAmt").value, expenseDate: $("expDate").value
    });
    $("expMsg").className = "msg ok"; $("expMsg").textContent = "✓ Expense recorded successfully!";
    $("expDesc").value = ""; $("expAmt").value = "";
  } catch (err) { $("expMsg").className = "msg"; $("expMsg").textContent = err.message; }
};

// ============================================================================
// CLAIM SLIP MODAL
// ============================================================================
window.openClaimSlip = function(id) {
  const order = allOrders.find(o => String(o.id) === String(id));
  if (!order) return;
  showReceiptModal({
    trackingCode: order.tracking_code, customer: order.customer, phone: order.phone,
    service: order.service, weight: order.weight_kg, pricePerKg: order.price_per_kg,
    total: order.total, created_at: order.created_at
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
  modal.hidden = false; modal.classList.remove("is-hidden"); modal.style.display = "flex";
};

window.closeReceiptModal = function() {
  const modal = $("receiptModal");
  if (modal) { modal.hidden = true; modal.classList.add("is-hidden"); modal.style.display = "none"; }
};

if ($("closeReceiptBtn")) $("closeReceiptBtn").onclick = window.closeReceiptModal;
const receiptModalEl = $("receiptModal");
if (receiptModalEl) {
  receiptModalEl.onclick = (e) => { if (e.target === receiptModalEl) window.closeReceiptModal(); };
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape") window.closeReceiptModal(); });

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

// Auto-start
if (token && userRole === 'staff') { start(); }
