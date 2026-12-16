/* Booker UI helpers — unchanged logic, but now escapes & formats cleanly */
window.BookerUI = (function () {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  const STATUS_LABELS = {
    confirmed: "Confirmed", pending: "Pending", arrived: "Arrived",
    cancelled: "Cancelled", completed: "Completed",
    draft: "Draft", sent: "Sent", partial: "Partial", paid: "Paid", overdue: "Overdue",
    occupied: "Occupied", available: "Available",
    clean: "Clean", dirty: "Dirty", turnover: "Turnover",
    open: "Open", "in-progress": "In Progress", resolved: "Resolved",
    urgent: "Urgent", medium: "Medium", low: "Low"
  };

  function statusPill(status) {
    return '<span class="status status-' + esc(status) + '">' +
      esc(STATUS_LABELS[status] || status) + '</span>';
  }

  function toast(message, type) {
    let c = document.querySelector(".toast-container");
    if (!c) {
      c = document.createElement("div");
      c.className = "toast-container";
      document.body.appendChild(c);
    }
    const el = document.createElement("div");
    el.className = "toast " + (type || "");
    el.textContent = message;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.3s";
      setTimeout(() => el.remove(), 300);
    }, 2500);
  }

  function openModal(title, bodyHtml, footerHtml, wide) {
    closeModal();
    const overlay = document.createElement("div");
    overlay.className = "overlay"; overlay.id = "booker-modal";
    overlay.innerHTML =
      '<div class="modal' + (wide ? " wide" : "") + '">' +
        '<div class="modal-header"><span>' + esc(title) + '</span>' +
          '<button class="btn btn-minimal" data-close-modal>&times;</button></div>' +
        '<div class="modal-body">' + bodyHtml + '</div>' +
        '<div class="modal-footer">' + footerHtml + '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.addEventListener("click", ev => {
      if (ev.target === overlay || ev.target.hasAttribute("data-close-modal")) closeModal();
    });
    return overlay;
  }

  function closeModal() {
    const m = document.getElementById("booker-modal");
    if (m) m.remove();
  }

  let currentDrawer = null;
  function openSlidePanel(contentHtml) {
    closeSlidePanel();
    const backdrop = document.createElement("div");
    backdrop.className = "drawer-backdrop";
    document.body.appendChild(backdrop);
    const panel = document.createElement("div");
    panel.className = "slide-panel";
    panel.innerHTML = contentHtml;
    document.body.appendChild(panel);
    requestAnimationFrame(() => {
      backdrop.classList.add("open");
      panel.classList.add("open");
    });
    backdrop.addEventListener("click", closeSlidePanel);
    currentDrawer = { backdrop, panel };
    return panel;
  }

  function closeSlidePanel() {
    if (!currentDrawer) return;
    currentDrawer.backdrop.classList.remove("open");
    currentDrawer.panel.classList.remove("open");
    const rm = currentDrawer;
    setTimeout(() => { rm.backdrop.remove(); rm.panel.remove(); }, 260);
    currentDrawer = null;
  }

  return {
    esc, statusPill, toast,
    openModal, closeModal,
    openSlidePanel, closeSlidePanel,
    STATUS_LABELS
  };
})();