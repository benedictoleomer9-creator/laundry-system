const $ = id => document.getElementById(id);
let timer = null, current = "";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function fmt(t) {
  if (!t) return "";
  try {
    const d = new Date(typeof t === "string" ? t.replace(" ", "T") : t);
    return isNaN(d.getTime()) ? t : d.toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return t;
  }
}

async function loadPublicServices() {
  const grid = $("servicesGrid");
  if (!grid) return;
  try {
    const r = await fetch("/api/services");
    const services = await r.json();
    if (Array.isArray(services) && services.length > 0) {
      grid.innerHTML = services.map(s => `
        <div class="service-tile">
          <h3>${esc(s.name)}</h3>
          <div class="service-price">₱${Number(s.price_per_kg).toFixed(2)} <span class="service-unit">/ kg</span></div>
        </div>
      `).join("");
    }
  } catch (err) {
    console.error("Could not load services:", err);
  }
}

async function load(code) {
  code = (code || "").trim().toUpperCase();
  if (!code) return;
  $("err").textContent = "";
  $("trackBtn").disabled = true;
  $("trackBtn").textContent = "Tracking...";

  try {
    const r = await fetch("/api/track?code=" + encodeURIComponent(code));
    const d = await r.json();
    $("trackBtn").disabled = false;
    $("trackBtn").textContent = "🔍 Track";

    if (!r.ok) {
      $("out").innerHTML = "";
      $("err").textContent = d.error || "No order found with that code.";
      clearInterval(timer);
      return;
    }
    render(d);
  } catch (err) {
    $("trackBtn").disabled = false;
    $("trackBtn").textContent = "🔍 Track";
    $("err").textContent = "Cannot reach the server. Please check your internet connection.";
  }
}

function render(d) {
  const isCancelled = d.status === "Cancelled";
  const idx = d.steps ? d.steps.indexOf(d.status) : -1;
  const at = {};
  if (Array.isArray(d.history)) {
    d.history.forEach(h => { at[h.status] = h.changed_at; });
  }

  let stepsHtml = "";
  if (isCancelled) {
    stepsHtml = `<div class="status-alert cancelled"><strong>Order Cancelled</strong> - Please contact the laundry counter for assistance.</div>`;
  } else if (Array.isArray(d.steps)) {
    const li = d.steps.map((s, i) => {
      const isDone = i < idx || d.status === "Completed";
      const isNow = i === idx && d.status !== "Completed";
      const cls = isDone ? "done" : isNow ? "now" : "";
      return `<li class="${cls}">
        <span class="step-title">${isDone ? "✓ " : ""}${esc(s)}</span>
        ${at[s] ? `<small>${esc(fmt(at[s]))}</small>` : ""}
      </li>`;
    }).join("");
    stepsHtml = `<ol class="steps">${li}</ol>`;
  }

  const statusBadgeClass = isCancelled ? "badge-danger" : d.status === "Ready for Pickup" ? "badge-success" : d.status === "Completed" ? "badge-neutral" : "badge-active";

  $("out").innerHTML = `
    <div class="ticket-card-light">
      <div class="ticket-head">
        <div>
          <span class="ticket-sub">Tracking Code</span>
          <div class="ticket-code">${esc(d.tracking_code)}</div>
        </div>
        <div class="badge ${statusBadgeClass}">${esc(d.status)}</div>
      </div>

      <div class="meta">
        <div><small>Customer</small><b>${esc(d.customer)}</b></div>
        <div><small>Service</small><b>${esc(d.service)}</b></div>
        <div><small>Weight</small><b>${esc(d.weight_kg)} kg</b></div>
        <div><small>Total Amount</small><b>₱${Number(d.total).toFixed(2)}</b></div>
        <div><small>Date Received</small><b>${esc(fmt(d.created_at))}</b></div>
      </div>

      <div class="ticket-flow">
        <h3>Order Progress</h3>
        ${stepsHtml}
      </div>

      <div class="ticket-actions">
        <button class="btn-outline-light" onclick="window.print()">🖨️ Print Claim Slip</button>
        <button class="btn-outline-light" onclick="copyTrackingLink('${esc(d.tracking_code)}')">🔗 Copy Link</button>
        <a href="sms:09171234567?body=Hi%20Dapitan%20Laundry!%20I%20have%20a%20concern%20about%20my%20order%20${encodeURIComponent(d.tracking_code)}" class="btn-outline-light" style="text-decoration:none; display:inline-flex; align-items:center; gap:0.3rem;">📱 SMS Us</a>
        <a href="mailto:dapitanlaundry@gmail.com?subject=Order%20Inquiry%20-%20${encodeURIComponent(d.tracking_code)}&body=Hi%20Dapitan%20Laundry,%0A%0AI%20have%20a%20concern%20about%20my%20order%20(${encodeURIComponent(d.tracking_code)}).%0A%0A" class="btn-outline-light" style="text-decoration:none; display:inline-flex; align-items:center; gap:0.3rem;">📧 Email Us</a>
        <span class="live-poll-text" title="Auto-updating in real-time">● Live Polling Active (every 8s)</span>
      </div>
    </div>
  `;
}

window.copyTrackingLink = function(code) {
  const url = window.location.origin + window.location.pathname + "?code=" + encodeURIComponent(code);
  navigator.clipboard.writeText(url).then(() => {
    alert("Tracking link copied to clipboard:\n" + url);
  }).catch(() => {
    prompt("Copy this link:", url);
  });
};

$("f").onsubmit = e => {
  e.preventDefault();
  current = $("code").value.trim().toUpperCase();
  $("code").value = current;
  if (!current) return;

  const newUrl = window.location.pathname + "?code=" + encodeURIComponent(current);
  window.history.replaceState({ code: current }, "", newUrl);

  load(current);
  clearInterval(timer);
  timer = setInterval(() => load(current), 8000);
};

function showTrackSection(shouldFocus = true) {
  const heroContainer = $("heroContainer");
  const trackBox = $("trackBox");
  const howItWorks = $("howItWorks");
  const servicesSection = $("servicesSection");
  const out = $("out");

  if (howItWorks) howItWorks.hidden = true;
  if (servicesSection) servicesSection.hidden = true;
  if (trackBox) trackBox.hidden = false;
  if (out) out.hidden = false;
  if (heroContainer) heroContainer.classList.remove("single-col");

  if (trackBox) trackBox.scrollIntoView({ behavior: "smooth", block: "center" });
  if (shouldFocus && $("code")) {
    setTimeout(() => $("code").focus(), 200);
  }
}

function showServicesSection(targetId = "servicesSection") {
  const heroContainer = $("heroContainer");
  const trackBox = $("trackBox");
  const howItWorks = $("howItWorks");
  const servicesSection = $("servicesSection");
  const out = $("out");

  // Hide Track Order & result when switching to Services/How It Works
  if (trackBox) trackBox.hidden = true;
  if (out) out.hidden = true;
  if (heroContainer) heroContainer.classList.add("single-col");

  if (howItWorks) howItWorks.hidden = false;
  if (servicesSection) servicesSection.hidden = false;

  const targetEl = $(targetId) || servicesSection || howItWorks;
  if (targetEl) {
    setTimeout(() => targetEl.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }
}

function resetToHome() {
  const heroContainer = $("heroContainer");
  const trackBox = $("trackBox");
  const howItWorks = $("howItWorks");
  const servicesSection = $("servicesSection");
  const out = $("out");

  if (trackBox) trackBox.hidden = true;
  if (out) out.hidden = true;
  if (howItWorks) howItWorks.hidden = true;
  if (servicesSection) servicesSection.hidden = true;
  if (heroContainer) heroContainer.classList.add("single-col");
}

window.addEventListener("DOMContentLoaded", () => {
  loadPublicServices();

  // Wire up section/tab switching for Track Order & View Services
  document.querySelectorAll('[data-view="track"]').forEach(el => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      showTrackSection(true);
    });
  });

  document.querySelectorAll('[data-view="services"]').forEach(el => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      showServicesSection(el.dataset.target || "servicesSection");
    });
  });

  const brandLink = document.querySelector(".cust-brand");
  if (brandLink) {
    brandLink.addEventListener("click", () => resetToHome());
  }

  const menuBtn = $("mobileMenuBtn");
  const mainNav = $("mainNav");
  if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(isOpen));
      menuBtn.textContent = isOpen ? "✕" : "☰";
    });
    mainNav.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        mainNav.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.textContent = "☰";
      });
    });
  }

  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (code) {
    showTrackSection(false);
    $("code").value = code.trim().toUpperCase();
    current = code.trim().toUpperCase();
    load(current);
    clearInterval(timer);
    timer = setInterval(() => load(current), 8000);
  }
});
