(function () {
  "use strict";

  const Store = window.BookerStore;
  const UI = window.BookerUI;
  const Views = window.BookerViews;

  if (!Store || !UI || !Views) {
    document.getElementById("root").innerHTML =
      '<div style="padding:40px;font-family:sans-serif;color:#C63D3D;">' +
      'Failed to load app modules. Check js/store.js, js/ui.js, js/views.js.</div>';
    return;
  }

  const NAV = ["Overview", "Reservations", "Rooms", "Contacts", "Billing", "Facilities", "Activity", "Settings"];
  const state = { mode: "hospitality", activeNav: "Overview", search: "", authed: false, isDemo: false };

  /* ---------- AUTH SCREEN ---------- */
  function renderAuthScreen() {
    const initMsg = Store.initError
      ? '<div style="background:#FBECEC;color:#C63D3D;padding:10px 12px;border-radius:7px;font-size:12px;margin-bottom:14px;">' +
        UI.esc(Store.initError.message) + '</div>'
      : '';

    document.getElementById("root").innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FCFCFB;">' +
        '<div style="width:420px;background:#fff;border:1px solid #E6E4DF;border-radius:14px;padding:28px;box-shadow:0 8px 30px rgba(0,0,0,0.06);">' +
          '<div style="display:flex;align-items:center;gap:10px;margin-bottom:22px;">' +
            '<div style="width:34px;height:34px;border-radius:9px;background:#0E7C6B;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;">B</div>' +
            '<div><div style="font-size:20px;font-weight:800;">Booker</div>' +
            '<div style="font-size:11px;color:#7A827F;">Hotel PMS &amp; Property CRM</div></div></div>' +
          initMsg +
          '<div class="form-group"><label>Email</label>' +
            '<input id="auth-email" type="email" placeholder="you@company.com" /></div>' +
          '<div class="form-group"><label>Password</label>' +
            '<input id="auth-password" type="password" placeholder="••••••••" /></div>' +
          '<div id="signup-extra" style="display:none;">' +
            '<div class="form-group"><label>Workspace / Business Name</label>' +
              '<input id="auth-tenant" placeholder="Harborview Hotel" /></div>' +
            '<div class="form-group"><label>Display Name</label>' +
              '<input id="auth-display" placeholder="Alex Morgan" /></div>' +
            '<div class="form-group"><label>Owner Access Code (min 4 chars, save this!)</label>' +
              '<input id="auth-owner-code" placeholder="BOOKER-OWNER-2026" /></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;margin-top:16px;">' +
            '<button class="btn btn-primary" id="btn-signin" style="flex:1;">Sign in</button>' +
            '<button class="btn" id="btn-signup" style="flex:1;">Sign up as Owner</button></div>' +
          '<div style="margin-top:14px;border-top:1px solid #E6E4DF;padding-top:14px;">' +
            '<button class="btn btn-block" id="btn-demo">Try Demo Workspace</button>' +
            '<div style="font-size:11px;color:#7A827F;margin-top:6px;text-align:center;">Read-only demo tenant with sample data</div></div>' +
          '<div id="auth-error" style="margin-top:12px;color:#C63D3D;font-size:12px;"></div>' +
        '</div>' +
      '</div>';

    let signupMode = false;
    const emailEl = document.getElementById("auth-email");
    const pwEl = document.getElementById("auth-password");
    const tenantEl = document.getElementById("auth-tenant");
    const displayEl = document.getElementById("auth-display");
    const codeEl = document.getElementById("auth-owner-code");
    const errEl = document.getElementById("auth-error");
    const extraEl = document.getElementById("signup-extra");

    document.getElementById("btn-signin").addEventListener("click", async () => {
      try {
        errEl.textContent = "";
        await Store.signIn(emailEl.value.trim(), pwEl.value);
        state.authed = true;
        state.isDemo = false;
        await Store.loadAll();
        render();
      } catch (e) { errEl.textContent = e.message || "Sign-in failed"; }
    });

    document.getElementById("btn-signup").addEventListener("click", async () => {
      try {
        errEl.textContent = "";
        if (!signupMode) {
          signupMode = true;
          extraEl.style.display = "block";
          document.getElementById("btn-signup").textContent = "Create owner account";
          return;
        }
        await Store.signUpOwner(
          emailEl.value.trim(), pwEl.value,
          tenantEl.value.trim(), displayEl.value.trim(),
          codeEl.value.trim()
        );
        state.authed = true;
        state.isDemo = false;
        await Store.loadAll();
        render();
      } catch (e) { errEl.textContent = e.message || "Sign-up failed"; }
    });

    document.getElementById("btn-demo").addEventListener("click", async () => {
      try {
        errEl.textContent = "";
        await Store.signInDemo();
        state.authed = true;
        state.isDemo = true;
        await Store.loadAll();
        render();
      } catch (e) { errEl.textContent = e.message || "Demo unavailable"; }
    });
  }

  /* ---------- SHELL ---------- */
  function renderSidebar() {
    const s = Store.getData().settings;
    const ownerBadge = Store.isOwner()
        ? ' <span class="status status-confirmed">Owner</span>' : '';

    return '<div class="sidebar">' +
        '<div class="brand"><div class="brand-mark">B</div>' +
        '<div><div class="wordmark">Booker</div>' +
        '<div class="wordmark-sub">Operations Suite</div></div></div>' +
        '<div class="mode-switch">' +
        '<button class="mode-btn' + (state.mode === "hospitality" ? " active" : "") + '" data-mode="hospitality">Hotel PMS</button>' +
        '<button class="mode-btn' + (state.mode === "property" ? " active" : "") + '" data-mode="property">Property</button>' +
        '</div>' +
        '<div class="nav-group">' +
        NAV.map(item => '<div class="nav-item' + (state.activeNav === item ? ' active' : '') +
            '" data-nav="' + item + '">' + item + '</div>').join("") +
        '</div>' +
        '<div class="profile-box" style="flex-direction:column;align-items:stretch;gap:8px;">' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
            '<div class="avatar">' + UI.esc((s.displayName || "AM").split(" ").map(x => x[0]).join("").slice(0, 2)) + '</div>' +
            '<div><div class="profile-name">' + UI.esc(s.displayName) + ownerBadge + '</div>' +
            '<div class="profile-role">' + UI.esc(s.role || "Property Manager") + '</div></div>' +
        '</div>' +
        '<button class="btn btn-sm btn-block" data-action="sign-out">' +
            (state.isDemo ? 'Exit Demo' : 'Sign out') +
        '</button>' +
        '</div>' +
    '</div>';
    }

  function renderMain() {
    let content = "";
    if (state.activeNav === "Overview") content = Views.overviewView();
    else if (state.activeNav === "Reservations") content = Views.reservationsView(state.mode);
    else if (state.activeNav === "Rooms") content = Views.roomsView(state.mode);
    else if (state.activeNav === "Contacts") content = Views.contactsView();
    else if (state.activeNav === "Billing") content = Views.billingView();
    else if (state.activeNav === "Facilities") content = Views.facilitiesView();
    else if (state.activeNav === "Activity") content = Views.activityView();
    else if (state.activeNav === "Settings") content = Views.settingsView();

    const demoBanner = state.isDemo
      ? '<div style="background:#FDF3E7;border:1px solid #F3D9B1;color:#B86E1B;padding:10px 14px;border-radius:8px;font-size:12px;font-weight:600;margin-bottom:16px;">' +
        'Demo workspace — data is sample-only. Sign up as Owner to create your real tenant.</div>'
      : '';

    return '<div class="main">' +
      '<div class="topbar">' +
        '<div class="greeting"><h1>Good morning, ' +
          UI.esc((Store.getData().settings.displayName || "Alex").split(" ")[0]) + '</h1>' +
          '<div class="date">' + new Date().toLocaleDateString("en-US",
            { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + '</div></div>' +
        '<div class="topbar-right">' +
  (state.isDemo
    ? '<button class="btn" data-action="sign-out">Exit Demo</button>'
    : '') +
  '<div class="search-box"><span class="search-icon">⌕</span>' +
    '<input id="global-search" placeholder="Search guests, rooms, invoices…" value="' +
    UI.esc(state.search) + '" /></div>' +
  '<button class="icon-btn" title="Notifications">🔔</button>' +
  '<button class="btn btn-primary" data-action="new-reservation">+ New reservation</button>' +
'</div>' +
      '</div>' + demoBanner + content + '</div>';
  }

  function render() {
    if (!state.authed) { renderAuthScreen(); return; }
    document.getElementById("root").innerHTML =
      '<div class="app">' + renderSidebar() + renderMain() + '</div>';
    bindEvents();
    hydrateImageThumbs();
  }

  async function hydrateImageThumbs() {
    document.querySelectorAll(".mini-thumb[data-path]").forEach(async img => {
      const path = img.getAttribute("data-path");
      if (!path || img.dataset.loaded) return;
      img.dataset.loaded = "1";
      try {
        const url = await Store.getImageSignedUrl(path);
        img.src = url;
      } catch (e) { console.warn("Signed URL failed", e); }
    });
  }

        function bindEvents() {
        const root = document.getElementById("root");

        root.querySelectorAll("[data-mode]").forEach(el => el.addEventListener("click", () => {
            state.mode = el.getAttribute("data-mode"); render();
        }));

        root.querySelectorAll("[data-nav]").forEach(el => el.addEventListener("click", () => {
            state.activeNav = el.getAttribute("data-nav"); render();
        }));

        const searchEl = document.getElementById("global-search");
        if (searchEl) searchEl.addEventListener("input", () => { state.search = searchEl.value; });

        root.querySelectorAll("[data-action]").forEach(el => el.addEventListener("click", async ev => {
            ev.stopPropagation();
            const action = el.getAttribute("data-action");
            const id = el.getAttribute("data-id");

            /* ---- SIGN OUT: handle before anything else, no try/catch ---- */
            if (action === "sign-out") {
            try {
                await Store.signOut();
            } catch (e) { console.warn("signOut error:", e); }
            state.authed = false;
            state.isDemo = false;
            state.activeNav = "Overview";
            render();
            return;
            }

            try {
            if (action === "new-reservation") openReservationModal();
            else if (action === "edit-res") openReservationModal(id);
            else if (action === "email-res") {
                const r = Store.getData().reservations.find(x => x.id === id);
                openEmailModal("reservation", id, r ? r.guest_id : null);
            }
            else if (action === "edit-client") openClientModal(id);
            else if (action === "email-client") openEmailModal("client", id, id);
            else if (action === "view-client") openClientPanel(id);
            else if (action === "pay-invoice") openPaymentModal(id);
            else if (action === "edit-invoice") openInvoiceModal(id);
            else if (action === "new-maintenance") openMaintenanceModal();
            else if (action === "edit-mnt") openMaintenanceModal(id);
            else if (action === "resolve-mnt") {
                await Store.updateMaintenance(id, { status: "resolved" });
                UI.toast("Marked as resolved", "success"); render();
            }
            else if (action === "view-image") {
                const path = el.getAttribute("data-path");
                if (path) {
                const url = await Store.getImageSignedUrl(path);
                openImagePreview(url);
                }
            }
            else if (action === "save-settings") saveSettings();
            else if (action === "unlock-owner") promptOwnerCode();
            else if (action === "toggle-hk") {
                const r = Store.getRoom(id);
                const next = r.housekeeping === "clean" ? "dirty" :
                r.housekeeping === "dirty" ? "turnover" : "clean";
                await Store.updateRoom(id, { housekeeping: next }); render();
            }
            else if (action === "toggle-occ") {
                const r = Store.getRoom(id);
                await Store.updateRoom(id, { status: r.status === "occupied" ? "available" : "occupied" });
                render();
            }
            } catch (e) {
            UI.toast(e.message || "Action failed", "danger");
            console.error(e);
            }
        }));

        root.querySelectorAll("[data-client-id]").forEach(row =>
            row.addEventListener("click", () => openClientPanel(row.getAttribute("data-client-id"))));
        root.querySelectorAll("[data-res-id]").forEach(row =>
            row.addEventListener("click", () => openReservationModal(row.getAttribute("data-res-id"))));
        root.querySelectorAll("[data-inv-id]").forEach(row =>
            row.addEventListener("click", () => openInvoiceModal(row.getAttribute("data-inv-id"))));
        root.querySelectorAll("[data-mnt-id]").forEach(row =>
            row.addEventListener("click", () => openMaintenanceModal(row.getAttribute("data-mnt-id"))));
        }

  async function promptOwnerCode() {
    const code = prompt("Enter Owner Access Code:");
    if (!code) return;
    try {
      await Store.verifyOwnerCode(code);
      UI.toast("Owner access unlocked", "success");
      render();
    } catch (e) { UI.toast(e.message, "danger"); }
  }

  /* ---------- Modals ---------- */
  function openEmailModal(context, contextId, clientId) {
    const d = Store.getData();
    const cfg = d.emailConfig;
    const client = Store.getClient(clientId);
    const routing = cfg.customInstruction || ("For assistance, call " + cfg.replyToPhone);

    let defaultSubject = "Update from " + d.settings.businessName;
    if (context === "reservation") defaultSubject = "Reservation update — " + String(contextId).slice(0, 8);
    if (context === "invoice") defaultSubject = "Invoice " + String(contextId).slice(0, 8) + " — payment reminder";

    const body =
      '<div class="form-group"><label>From (Do-Not-Reply)</label>' +
        '<input value="' + UI.esc(cfg.fromAddress) + '" disabled /></div>' +
      '<div class="form-group"><label>To</label>' +
        '<input value="' + UI.esc(client.name + " <" + (client.email || "no email") + ">") + '" disabled /></div>' +
      '<div class="form-group"><label>Subject</label>' +
        '<input id="em-subject" value="' + UI.esc(defaultSubject) + '" /></div>' +
      '<div class="form-group"><label>Message</label>' +
        '<textarea id="em-body" rows="5">Hello ' + UI.esc(client.name.split(" ")[0]) +
        ',\n\nThank you for choosing ' + UI.esc(d.settings.businessName) +
        '.\n\nWarm regards,\n' + UI.esc(d.settings.businessName) +
        '\n\n---\nDO NOT REPLY. ' + UI.esc(routing) + '</textarea></div>';

    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="em-send">Send Email</button>';
    const overlay = UI.openModal("Send Email to " + client.name, body, footer, true);

    overlay.querySelector("#em-send").addEventListener("click", async () => {
      const subject = overlay.querySelector("#em-subject").value.trim();
      const text = overlay.querySelector("#em-body").value;
      if (!client.email) { UI.toast("Client has no email address on file", "danger"); return; }
      try {
        await Store.sendEmail({ to: client.email, subject, body: text });
        UI.closeModal(); UI.toast("Email dispatched", "success"); render();
      } catch (e) { UI.toast(e.message || "Email failed", "danger"); }
    });
  }

  function openMaintenanceModal(id) {
    const d = Store.getData();
    const existing = id ? d.maintenance.find(m => m.id === id) : null;
    const roomOpts = d.rooms.map(r =>
      '<option value="' + r.id + '"' + (existing && existing.room_id === r.id ? ' selected' : '') + '>' +
      UI.esc(r.name) + '</option>').join("");
    const pendingPaths = existing ? (existing.images || []).slice() : [];

    const body =
      '<div class="form-grid">' +
        '<div class="form-group"><label>Room / Unit</label><select id="mnt-room">' + roomOpts + '</select></div>' +
        '<div class="form-group"><label>Priority</label><select id="mnt-priority">' +
          ["low", "medium", "urgent"].map(p =>
            '<option value="' + p + '"' + (existing && existing.priority === p ? ' selected' : '') + '>' +
            p.toUpperCase() + '</option>').join("") + '</select></div>' +
      '</div>' +
      '<div class="form-group"><label>Issue Title</label>' +
        '<input id="mnt-title" value="' + UI.esc(existing ? existing.title : "") + '" /></div>' +
      '<div class="form-group"><label>Description</label>' +
        '<textarea id="mnt-desc" rows="3">' + UI.esc(existing ? existing.description : "") + '</textarea></div>' +
      '<div class="form-grid">' +
        '<div class="form-group"><label>Reported By</label>' +
          '<input id="mnt-reporter" value="' + UI.esc(existing ? existing.reported_by : "Front Desk") + '" /></div>' +
        '<div class="form-group"><label>Status</label><select id="mnt-status">' +
          ["open", "in-progress", "resolved"].map(s =>
            '<option value="' + s + '"' + (existing && existing.status === s ? ' selected' : '') + '>' +
            s + '</option>').join("") + '</select></div>' +
      '</div>' +
      '<div class="form-group"><label>Attach Images</label>' +
        '<input id="mnt-images" type="file" accept="image/*" multiple />' +
        '<div class="attach-preview-grid" id="mnt-preview"></div></div>';

    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="mnt-save">Save Request</button>';
    const overlay = UI.openModal(
      existing ? "Edit Maintenance Request" : "Raise Maintenance Request", body, footer, true);

    const preview = overlay.querySelector("#mnt-preview");
    function renderPreviews() {
      preview.innerHTML = pendingPaths.map((p, idx) =>
        '<div class="attach-thumb"><img data-path-preview="' + UI.esc(p) + '" src="" />' +
        '<button class="attach-remove" data-rm-idx="' + idx + '">&times;</button></div>').join("");
      preview.querySelectorAll("[data-path-preview]").forEach(async img => {
        try { img.src = await Store.getImageSignedUrl(img.getAttribute("data-path-preview")); }
        catch (e) { /* ignore */ }
      });
      preview.querySelectorAll("[data-rm-idx]").forEach(btn =>
        btn.addEventListener("click", () => {
          pendingPaths.splice(Number(btn.getAttribute("data-rm-idx")), 1);
          renderPreviews();
        }));
    }
    renderPreviews();

    overlay.querySelector("#mnt-images").addEventListener("change", async function (ev) {
      const files = Array.from(ev.target.files || []);
      for (const file of files) {
        try {
          const path = await Store.uploadMaintenanceImage(file);
          pendingPaths.push(path);
        } catch (e) { UI.toast("Upload failed: " + e.message, "danger"); }
      }
      renderPreviews();
      ev.target.value = "";
    });

    overlay.querySelector("#mnt-save").addEventListener("click", async () => {
      const title = overlay.querySelector("#mnt-title").value.trim();
      if (!title) { UI.toast("Issue title is required", "danger"); return; }
      const payload = {
        roomId: overlay.querySelector("#mnt-room").value,
        priority: overlay.querySelector("#mnt-priority").value,
        title,
        description: overlay.querySelector("#mnt-desc").value.trim(),
        reportedBy: overlay.querySelector("#mnt-reporter").value.trim(),
        status: overlay.querySelector("#mnt-status").value,
        images: pendingPaths,
        mode: state.mode
      };
      try {
        if (existing) await Store.updateMaintenance(id, payload);
        else await Store.addMaintenance(payload);
        UI.closeModal(); UI.toast("Maintenance saved", "success"); render();
      } catch (e) { UI.toast(e.message || "Save failed", "danger"); }
    });
  }

  function openImagePreview(src) {
    const body = '<img src="' + UI.esc(src) + '" style="width:100%;border-radius:8px;display:block;" />';
    UI.openModal("Attachment Preview", body,
      '<button class="btn" data-close-modal>Close</button>', true);
  }

  function openClientPanel(clientId) {
    const panel = UI.openSlidePanel(Views.clientPanelContent(clientId));
    panel.querySelector("#panel-close").addEventListener("click", UI.closeSlidePanel);
    panel.querySelector("#panel-add-note").addEventListener("click", () => openAddNoteModal(clientId));
    panel.querySelector("#panel-email-client").addEventListener("click", () => {
      UI.closeSlidePanel(); openEmailModal("client", clientId, clientId);
    });
    panel.querySelector("#panel-edit-client").addEventListener("click", () => {
      UI.closeSlidePanel(); openClientModal(clientId);
    });
    panel.querySelector("#panel-new-invoice").addEventListener("click", () => {
      UI.closeSlidePanel(); openInvoiceModal();
    });
  }

  function openAddNoteModal(clientId) {
    const c = Store.getClient(clientId);
    const body = '<div class="form-group"><label>Note for ' + UI.esc(c.name) + '</label>' +
      '<textarea id="note-text" rows="3"></textarea></div>';
    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="note-save">Save Note</button>';
    const overlay = UI.openModal("Add Note", body, footer);
    overlay.querySelector("#note-save").addEventListener("click", async () => {
      const text = overlay.querySelector("#note-text").value.trim();
      if (!text) { UI.toast("Note cannot be empty", "danger"); return; }
      try {
        await Store.addNote(clientId, text);
        UI.closeModal(); UI.toast("Note added", "success"); render();
      } catch (e) { UI.toast(e.message, "danger"); }
    });
  }

  function openClientModal(clientId) {
    const existing = clientId ? Store.getClient(clientId) : null;
    const body =
      '<div class="form-grid">' +
        '<div class="form-group"><label>Full Name</label><input id="cl-name" value="' + UI.esc(existing ? existing.name : "") + '" /></div>' +
        '<div class="form-group"><label>Email</label><input id="cl-email" value="' + UI.esc(existing ? existing.email : "") + '" /></div>' +
        '<div class="form-group"><label>Phone</label><input id="cl-phone" value="' + UI.esc(existing ? existing.phone : "") + '" /></div>' +
        '<div class="form-group"><label>Address</label><input id="cl-address" value="' + UI.esc(existing ? existing.address : "") + '" /></div>' +
      '</div>' +
      '<div class="form-group"><label>Notes</label><textarea id="cl-notes" rows="2">' + UI.esc(existing ? existing.notes : "") + '</textarea></div>' +
      '<div class="form-group"><label>Contract Terms</label><textarea id="cl-contract" rows="2">' + UI.esc(existing ? existing.contract : "") + '</textarea></div>';
    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="cl-save">Save</button>';
    const overlay = UI.openModal(existing ? "Edit Guest Profile" : "Add Guest", body, footer, true);

    overlay.querySelector("#cl-save").addEventListener("click", async () => {
      const payload = {
        name: overlay.querySelector("#cl-name").value.trim(),
        email: overlay.querySelector("#cl-email").value.trim(),
        phone: overlay.querySelector("#cl-phone").value.trim(),
        address: overlay.querySelector("#cl-address").value.trim(),
        notes: overlay.querySelector("#cl-notes").value.trim(),
        contract: overlay.querySelector("#cl-contract").value.trim(),
        mode: state.mode
      };
      if (!payload.name) { UI.toast("Name is required", "danger"); return; }
      try {
        if (existing) await Store.updateClient(clientId, payload);
        else await Store.addClient(payload);
        UI.closeModal(); UI.toast(existing ? "Guest updated" : "Guest added", "success"); render();
      } catch (e) { UI.toast(e.message, "danger"); }
    });
  }

  function openReservationModal(id) {
    const d = Store.getData();
    const existing = id ? d.reservations.find(r => r.id === id) : null;
    const clientOpts = d.clients.map(c =>
      '<option value="' + c.id + '"' + (existing && existing.guest_id === c.id ? ' selected' : '') + '>' +
      UI.esc(c.name) + '</option>').join("");
    const roomOpts = d.rooms.map(r =>
      '<option value="' + r.id + '"' + (existing && existing.room_id === r.id ? ' selected' : '') + '>' +
      UI.esc(r.name) + '</option>').join("");
    const curOpts = Object.keys(Store.CURRENCIES).map(k =>
      '<option value="' + k + '"' + (existing && existing.currency === k ? ' selected' : '') + '>' +
      k + '</option>').join("");

    const body =
      '<div class="form-grid">' +
        '<div class="form-group"><label>Guest</label><select id="res-guest">' + clientOpts + '</select></div>' +
        '<div class="form-group"><label>Room</label><select id="res-room">' + roomOpts + '</select></div>' +
        '<div class="form-group"><label>Check-in Date</label><input id="res-date" type="date" value="' +
          UI.esc(existing ? existing.date : new Date().toISOString().slice(0, 10)) + '" /></div>' +
        '<div class="form-group"><label>Check-in Time</label><input id="res-time" type="time" value="' +
          UI.esc(existing ? existing.check_in : "14:00") + '" /></div>' +
        '<div class="form-group"><label>Check-out Date</label><input id="res-out" type="date" value="' +
          UI.esc(existing ? existing.check_out : new Date(Date.now() + 864e5).toISOString().slice(0, 10)) + '" /></div>' +
        '<div class="form-group"><label>Amount</label><input id="res-amount" type="number" value="' +
          UI.esc(existing ? existing.amount : 145) + '" /></div>' +
        '<div class="form-group"><label>Currency</label><select id="res-cur">' + curOpts + '</select></div>' +
        '<div class="form-group"><label>Status</label><select id="res-status">' +
          ["pending", "confirmed", "arrived", "completed", "cancelled"].map(s =>
            '<option value="' + s + '"' + (existing && existing.status === s ? ' selected' : '') + '>' +
            s + '</option>').join("") + '</select></div>' +
      '</div>' +
      '<div class="form-group"><label>Notes</label><textarea id="res-notes" rows="2">' +
        UI.esc(existing ? existing.notes : "") + '</textarea></div>';

    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="res-save">Save</button>';
    const overlay = UI.openModal(existing ? "Edit Reservation" : "New Reservation", body, footer, true);

    overlay.querySelector("#res-save").addEventListener("click", async () => {
      const payload = {
        guestId: overlay.querySelector("#res-guest").value,
        roomId: overlay.querySelector("#res-room").value,
        date: overlay.querySelector("#res-date").value,
        checkIn: overlay.querySelector("#res-time").value,
        checkOut: overlay.querySelector("#res-out").value,
        amount: overlay.querySelector("#res-amount").value,
        currency: overlay.querySelector("#res-cur").value,
        status: overlay.querySelector("#res-status").value,
        notes: overlay.querySelector("#res-notes").value,
        mode: state.mode
      };
      try {
        if (existing) await Store.updateReservation(id, payload);
        else await Store.addReservation(payload);
        UI.closeModal(); UI.toast(existing ? "Reservation updated" : "Reservation created", "success"); render();
      } catch (e) { UI.toast(e.message, "danger"); }
    });
  }

  function openPaymentModal(invoiceId) {
    const inv = Store.getInvoice(invoiceId);
    if (!inv) return;
    const t = Store.invoiceTotals(inv);
    const curOpts = Object.keys(Store.CURRENCIES).map(k =>
      '<option value="' + k + '"' + (inv.currency === k ? ' selected' : '') + '>' +
      k + ' (' + Store.CURRENCIES[k].symbol + ')</option>').join("");

    const body =
      '<div class="detail-row"><span class="detail-key">Invoice</span>' +
        '<span class="detail-val">' + UI.esc(String(inv.id).slice(0, 8)) + '</span></div>' +
      '<div class="detail-row"><span class="detail-key">Invoice Balance</span>' +
        '<span class="detail-val">' + Store.format(t.balance, inv.currency) + '</span></div>' +
      '<div class="form-grid" style="margin-top:12px;">' +
        '<div class="form-group"><label>Payment Amount</label><input id="pay-amt" type="number" /></div>' +
        '<div class="form-group"><label>Payment Currency</label><select id="pay-cur">' + curOpts + '</select></div>' +
      '</div>' +
      '<div id="pay-conversion-note" class="card-meta" style="margin-bottom:10px;">' +
        'Enter an amount to see converted equivalent.</div>' +
      '<div class="form-grid">' +
        '<div class="form-group"><label>Method</label><select id="pay-method">' +
          '<option>Bank Transfer</option><option>Cash</option><option>Credit Card</option><option>GCash</option></select></div>' +
        '<div class="form-group"><label>Payment Date</label>' +
          '<input id="pay-date" type="date" value="' + new Date().toISOString().slice(0, 10) + '" /></div>' +
      '</div>' +
      '<div class="form-group"><label>Note / Reference</label><input id="pay-note" /></div>';

    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="pay-save">Record Payment</button>';
    const overlay = UI.openModal("Record Payment", body, footer, true);

    function refreshConversion() {
      const amt = Number(overlay.querySelector("#pay-amt").value) || 0;
      const fromCur = overlay.querySelector("#pay-cur").value;
      const eq = Store.convert(amt, fromCur, inv.currency);
      overlay.querySelector("#pay-conversion-note").innerHTML =
        'Equivalent in invoice currency (' + UI.esc(inv.currency) + '): <strong>' +
        Store.format(eq, inv.currency) + '</strong>';
    }
    overlay.querySelector("#pay-amt").addEventListener("input", refreshConversion);
    overlay.querySelector("#pay-cur").addEventListener("change", refreshConversion);

    overlay.querySelector("#pay-save").addEventListener("click", async () => {
      const amt = Number(overlay.querySelector("#pay-amt").value) || 0;
      if (amt <= 0) { UI.toast("Enter a valid payment amount", "danger"); return; }
      try {
        await Store.addPayment(inv.id, {
          date: overlay.querySelector("#pay-date").value,
          amount: amt,
          currency: overlay.querySelector("#pay-cur").value,
          method: overlay.querySelector("#pay-method").value,
          note: overlay.querySelector("#pay-note").value
        });
        UI.closeModal(); UI.toast("Payment recorded", "success"); render();
      } catch (e) { UI.toast(e.message, "danger"); }
    });
  }

  function openInvoiceModal(id) {
    const d = Store.getData();
    const existing = id ? Store.getInvoice(id) : null;
    const clientOpts = d.clients.map(c =>
      '<option value="' + c.id + '"' + (existing && existing.client_id === c.id ? ' selected' : '') + '>' +
      UI.esc(c.name) + '</option>').join("");
    const curOpts = Object.keys(Store.CURRENCIES).map(k =>
      '<option value="' + k + '"' + (existing && existing.currency === k ? ' selected' : '') + '>' +
      k + '</option>').join("");
    const lines = existing
      ? existing.items.map(it => it.description + " | " + it.qty + " | " + it.unitPrice).join("\n")
      : "Room Package | 1 | 145";

    const body =
      '<div class="form-grid">' +
        '<div class="form-group"><label>Client</label><select id="inv-client">' + clientOpts + '</select></div>' +
        '<div class="form-group"><label>Currency</label><select id="inv-cur">' + curOpts + '</select></div>' +
        '<div class="form-group"><label>Issue Date</label><input id="inv-issue" type="date" value="' +
          UI.esc(existing ? existing.issue_date : new Date().toISOString().slice(0, 10)) + '" /></div>' +
        '<div class="form-group"><label>Due Date</label><input id="inv-due" type="date" value="' +
          UI.esc(existing ? existing.due_date : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10)) + '" /></div>' +
      '</div>' +
      '<div class="form-group"><label>Line Items (Description | Qty | Unit Price)</label>' +
        '<textarea id="inv-items" rows="4">' + UI.esc(lines) + '</textarea></div>' +
      '<div class="form-grid">' +
        '<div class="form-group"><label>Discount</label><input id="inv-discount" type="number" value="' +
          UI.esc(existing ? existing.discount : 0) + '" /></div>' +
        '<div class="form-group"><label>Tax %</label><input id="inv-tax" type="number" value="' +
          UI.esc(existing ? existing.tax_rate : 0) + '" /></div>' +
      '</div>' +
      '<div class="form-group"><label>Notes</label><textarea id="inv-notes" rows="2">' +
        UI.esc(existing ? existing.notes : "") + '</textarea></div>';

    const footer = '<button class="btn" data-close-modal>Cancel</button>' +
      '<button class="btn btn-primary" id="inv-save">Save Invoice</button>';
    const overlay = UI.openModal(existing ? "Edit Invoice" : "New Invoice", body, footer, true);

    overlay.querySelector("#inv-save").addEventListener("click", async () => {
      const items = overlay.querySelector("#inv-items").value.split("\n")
        .map(s => s.trim()).filter(Boolean).map(line => {
          const p = line.split("|").map(x => x.trim());
          return { description: p[0] || "Service", qty: Number(p[1]) || 1, unitPrice: Number(p[2]) || 0 };
        });
      const payload = {
        clientId: overlay.querySelector("#inv-client").value,
        currency: overlay.querySelector("#inv-cur").value,
        issueDate: overlay.querySelector("#inv-issue").value,
        dueDate: overlay.querySelector("#inv-due").value,
        items,
        discount: overlay.querySelector("#inv-discount").value,
        taxRate: overlay.querySelector("#inv-tax").value,
        notes: overlay.querySelector("#inv-notes").value,
        mode: state.mode
      };
      try {
        if (existing) await Store.updateInvoice(id, payload);
        else await Store.addInvoice(payload);
        UI.closeModal(); UI.toast(existing ? "Invoice updated" : "Invoice created", "success"); render();
      } catch (e) { UI.toast(e.message, "danger"); }
    });
  }

  async function saveSettings() {
    try {
      await Store.updateSettings({
        businessName: document.getElementById("set-name").value.trim(),
        baseCurrency: document.getElementById("set-cur").value,
        displayName: document.getElementById("set-user").value.trim(),
        emailConfig: {
          fromAddress: document.getElementById("set-email-from").value.trim(),
          customInstruction: document.getElementById("set-email-route").value.trim()
        }
      });
      UI.toast("Settings saved", "success"); render();
    } catch (e) { UI.toast(e.message, "danger"); }
  }

  /* ---------- Boot ---------- */
  (async function boot() {
    try {
      await Store.bootstrapSession();
      const user = Store.getCurrentUser();
      if (user && Store.getTenantId()) {
        state.authed = true;
        const t = Store.getData();
        await Store.loadAll();
        const fresh = Store.getData();
        state.isDemo = false;
      } else {
        state.authed = false;
      }
    } catch (e) {
      console.warn("Boot error:", e);
      state.authed = false;
    }
    render();
  })();
})();