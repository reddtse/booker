/* Booker views — unchanged rendering logic, reads from BookerStore.getData() */
window.BookerViews = (function () {
  "use strict";
  const UI = window.BookerUI;
  const Store = window.BookerStore;

  function kpiCard(label, value, trend) {
    return '<div class="kpi-card"><div class="kpi-label">' + UI.esc(label) +
      '</div><div class="kpi-value">' + UI.esc(value) +
      '</div><div class="kpi-trend">' + UI.esc(trend) + '</div></div>';
  }

  function overviewView() {
    const d = Store.getData();
    const rooms = d.rooms.filter(r => r.mode === "hospitality");
    const res = d.reservations.filter(r => r.mode === "hospitality");
    const occupied = rooms.filter(r => r.status === "occupied").length;
    const occupancyPct = rooms.length ? Math.round((occupied / rooms.length) * 100) : 0;
    const arrivals = res.filter(r => r.status === "confirmed" || r.status === "pending").length;
    const departures = res.filter(r => r.status === "completed").length;

    let outstandingUSD = 0;
    d.invoices.forEach(inv => {
      const t = Store.invoiceTotals(inv);
      outstandingUSD += Store.convert(t.balance, inv.currency, "USD");
    });

    const trendData = [62, 68, 65, 74, 71, 76, occupancyPct];
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Today"];
    const w = 420, h = 130, pad = 22, maxVal = 100;
    const points = trendData.map((v, i) => {
      const x = pad + (i * (w - pad * 2) / (trendData.length - 1));
      const y = h - pad - (v / maxVal) * (h - pad * 2);
      return x + "," + y;
    }).join(" ");
    const dots = trendData.map((v, i) => {
      const x = pad + (i * (w - pad * 2) / (trendData.length - 1));
      const y = h - pad - (v / maxVal) * (h - pad * 2);
      return '<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="#0E7C6B"></circle>' +
        '<text x="' + x + '" y="' + (h - 4) +
        '" text-anchor="middle" font-size="9.5" fill="#7A827F">' + days[i] + '</text>';
    }).join("");
    const trendSvg = '<svg viewBox="0 0 ' + w + ' ' + h +
      '" style="width:100%;height:auto;display:block;">' +
      '<polyline fill="none" stroke="#0E7C6B" stroke-width="2.5" points="' + points +
      '"></polyline>' + dots + '</svg>';

    const roomTiles = rooms.map(r =>
      '<div class="room-tile">' +
        '<div class="room-tile-top"><span class="room-name">' + UI.esc(r.name) +
          '</span>' + UI.statusPill(r.housekeeping) + '</div>' +
        '<div class="room-guest">' +
          UI.esc(r.guest_id ? Store.getClient(r.guest_id).name : "Vacant") +
          ' · ' + UI.statusPill(r.status) + '</div>' +
      '</div>'
    ).join("");

    const arrivalsRows = res.slice(0, 5).map(r => {
      const c = Store.getClient(r.guest_id);
      const room = Store.getRoom(r.room_id);
      return '<tr class="clickable" data-client-id="' + UI.esc(c.id || "") + '">' +
        '<td><strong>' + UI.esc(c.name) + '</strong></td>' +
        '<td>' + UI.esc(room.name) + '</td>' +
        '<td>' + UI.esc(r.check_in || "") + '</td>' +
        '<td>' + UI.statusPill(r.status) + '</td></tr>';
    }).join("");

    const openMaintenance = d.maintenance.filter(m => m.status !== "resolved").length;

    const feedHtml = d.activity.slice(0, 6).map(a =>
      '<div class="feed-item"><div><strong>' + UI.esc(a.actor) + '</strong> — ' +
      UI.esc(a.text) + '</div><div class="feed-time">' + UI.esc(a.time) +
      '</div></div>').join("");

    return (
      '<div class="kpi-row">' +
        kpiCard("Occupancy", occupancyPct + "%", occupied + " of " + rooms.length + " rooms") +
        kpiCard("Arrivals", arrivals, "Today") +
        kpiCard("Departures", departures, "Completed") +
        kpiCard("Outstanding invoices", Store.format(outstandingUSD, "USD"), "Across currencies (USD eq.)") +
      '</div>' +
      '<div class="dash-grid">' +
        '<div class="card"><div class="card-head"><div class="card-title">Occupancy Trend</div>' +
          '<div class="card-meta">Last 7 days</div></div>' + trendSvg + '</div>' +
        '<div class="card"><div class="card-head"><div class="card-title">Room Status</div>' +
          '<div class="card-meta">' + rooms.length + ' rooms</div></div>' +
          '<div class="room-grid">' + roomTiles + '</div></div>' +
      '</div>' +
      '<div class="dash-grid">' +
        '<div class="card" style="padding:0;overflow:hidden;">' +
          '<div class="card-head" style="padding:16px 18px 10px;margin-bottom:0;">' +
            '<div class="card-title">Arrivals Today</div><div class="card-meta">' +
            res.length + ' scheduled</div></div>' +
          '<table><thead><tr><th>Guest</th><th>Room</th><th>Check-in</th><th>Status</th></tr></thead>' +
          '<tbody>' + arrivalsRows + '</tbody></table></div>' +
        '<div class="card"><div class="card-head">' +
          '<div class="card-title">Recent Activity</div>' +
          '<button class="btn btn-minimal btn-sm" data-action="new-maintenance">+ Maintenance</button>' +
          '</div>' + (feedHtml || '<div class="empty">No activity yet.</div>') + '</div>' +
      '</div>' +
      '<div class="card"><div class="card-head">' +
        '<div class="card-title">Facilities — Open Maintenance Requests (' + openMaintenance + ')</div>' +
        '<button class="btn btn-sm" data-nav="Facilities">View all</button></div>' +
        (d.maintenance.length
          ? '<table><thead><tr><th>ID</th><th>Room</th><th>Issue</th><th>Priority</th><th>Status</th></tr></thead><tbody>' +
            d.maintenance.filter(m => m.status !== "resolved").slice(0, 3).map(m =>
              '<tr class="clickable" data-mnt-id="' + UI.esc(m.id) + '">' +
              '<td><strong>' + UI.esc(String(m.id).slice(0, 8)) + '</strong></td>' +
              '<td>' + UI.esc(Store.getRoom(m.room_id).name) + '</td>' +
              '<td>' + UI.esc(m.title) + '</td>' +
              '<td>' + UI.statusPill(m.priority) + '</td>' +
              '<td>' + UI.statusPill(m.status) + '</td></tr>'
            ).join("") + '</tbody></table>'
          : '<div class="empty">No maintenance requests.</div>') +
      '</div>'
    );
  }

  function reservationsView(mode) {
    const d = Store.getData();
    const rows = d.reservations.filter(r => r.mode === mode).map(r => {
      const c = Store.getClient(r.guest_id);
      const room = Store.getRoom(r.room_id);
      return '<tr class="clickable" data-res-id="' + UI.esc(r.id) + '">' +
        '<td><strong>' + UI.esc(String(r.id).slice(0, 8)) + '</strong></td>' +
        '<td>' + UI.esc(c.name) + '</td>' +
        '<td>' + UI.esc(room.name) + '</td>' +
        '<td>' + UI.esc(r.check_in || "") + ' → ' + UI.esc(r.check_out || "") + '</td>' +
        '<td>' + Store.format(r.amount, r.currency) + '</td>' +
        '<td>' + UI.statusPill(r.status) + '</td>' +
        '<td>' +
          '<button class="btn btn-minimal btn-sm" data-action="edit-res" data-id="' + UI.esc(r.id) + '">Edit</button>' +
          '<button class="btn btn-minimal btn-sm" data-action="email-res" data-id="' + UI.esc(r.id) + '">Email</button>' +
        '</td></tr>';
    }).join("");

    return '<div class="card" style="padding:0;overflow:hidden;">' +
      '<div class="card-head" style="padding:16px 18px 10px;margin-bottom:0;">' +
        '<div class="card-title">Reservations</div><div class="card-meta">' +
        d.reservations.filter(r => r.mode === mode).length + ' records</div></div>' +
      '<table><thead><tr><th>ID</th><th>Guest</th><th>Room</th><th>Stay</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function roomsView(mode) {
    const d = Store.getData();
    const rooms = d.rooms.filter(r => r.mode === mode);
    const rows = rooms.map(r =>
      '<tr><td><strong>' + UI.esc(r.name) + '</strong></td>' +
      '<td>' + Store.format(r.rate, "USD") + '</td>' +
      '<td>' + UI.statusPill(r.status) + '</td>' +
      '<td>' + UI.statusPill(r.housekeeping) + '</td>' +
      '<td>' + UI.esc(r.guest_id ? Store.getClient(r.guest_id).name : "—") + '</td>' +
      '<td>' +
        '<button class="btn btn-minimal btn-sm" data-action="toggle-hk" data-id="' + UI.esc(r.id) + '">Cycle HK</button>' +
        '<button class="btn btn-minimal btn-sm" data-action="toggle-occ" data-id="' + UI.esc(r.id) + '">Toggle Occ</button>' +
      '</td></tr>').join("");
    return '<div class="card" style="padding:0;overflow:hidden;">' +
      '<div class="card-head" style="padding:16px 18px 10px;margin-bottom:0;">' +
      '<div class="card-title">Rooms / Units</div><div class="card-meta">' +
      rooms.length + ' units</div></div>' +
      '<table><thead><tr><th>Room</th><th>Rate</th><th>Occupancy</th><th>Housekeeping</th><th>Guest</th><th>Quick Actions</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function contactsView() {
    const d = Store.getData();
    const rows = d.clients.map(c => {
      const resCount = d.reservations.filter(r => r.guest_id === c.id).length;
      return '<tr class="clickable" data-client-id="' + UI.esc(c.id) + '">' +
        '<td>' + UI.esc(String(c.id).slice(0, 8)) + '</td>' +
        '<td><strong>' + UI.esc(c.name) + '</strong></td>' +
        '<td>' + UI.esc(c.email || "—") + '</td>' +
        '<td>' + UI.esc(c.phone || "—") + '</td>' +
        '<td>' + resCount + '</td>' +
        '<td>' +
          '<button class="btn btn-minimal btn-sm" data-action="edit-client" data-id="' + UI.esc(c.id) + '">Edit</button>' +
          '<button class="btn btn-minimal btn-sm" data-action="email-client" data-id="' + UI.esc(c.id) + '">Email</button>' +
          '<button class="btn btn-minimal btn-sm" data-action="view-client" data-id="' + UI.esc(c.id) + '">Open 360°</button>' +
        '</td></tr>';
    }).join("");
    return '<div class="card" style="padding:0;overflow:hidden;">' +
      '<div class="card-head" style="padding:16px 18px 10px;margin-bottom:0;">' +
      '<div class="card-title">Contacts &amp; Guests</div><div class="card-meta">' +
      d.clients.length + ' profiles</div></div>' +
      '<table><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Reservations</th><th>Action</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function billingView() {
    const d = Store.getData();
    const rows = d.invoices.map(inv => {
      const c = Store.getClient(inv.client_id);
      const t = Store.invoiceTotals(inv);
      return '<tr class="clickable" data-inv-id="' + UI.esc(inv.id) + '">' +
        '<td><strong>' + UI.esc(String(inv.id).slice(0, 8)) + '</strong></td>' +
        '<td>' + UI.esc(c.name) + '</td>' +
        '<td>' + Store.format(t.total, inv.currency) + ' <span class="card-meta">' +
        UI.esc(inv.currency) + '</span></td>' +
        '<td>' + Store.format(t.paid, inv.currency) + '</td>' +
        '<td>' + Store.format(t.balance, inv.currency) + '</td>' +
        '<td>' + UI.statusPill(t.status) + '</td>' +
        '<td>' +
          '<button class="btn btn-minimal btn-sm" data-action="pay-invoice" data-id="' + UI.esc(inv.id) + '">Pay</button>' +
          '<button class="btn btn-minimal btn-sm" data-action="edit-invoice" data-id="' + UI.esc(inv.id) + '">Edit</button>' +
        '</td></tr>';
    }).join("");
    return '<div class="card" style="padding:0;overflow:hidden;">' +
      '<div class="card-head" style="padding:16px 18px 10px;margin-bottom:0;">' +
      '<div class="card-title">Invoices &amp; Payments</div><div class="card-meta">' +
      'Multicurrency enabled</div></div>' +
      '<table><thead><tr><th>Invoice</th><th>Client</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function facilitiesView() {
    const d = Store.getData();
    const list = d.maintenance.slice().reverse();
    const rows = list.map(m => {
      const room = Store.getRoom(m.room_id);
      const thumbs = (m.images || []).map(path =>
        '<img class="mini-thumb" data-action="view-image" data-path="' +
        UI.esc(path) + '" src="" alt="loading..." />'
      ).join("");
      return '<tr class="clickable" data-mnt-id="' + UI.esc(m.id) + '">' +
        '<td><strong>' + UI.esc(String(m.id).slice(0, 8)) + '</strong></td>' +
        '<td>' + UI.esc(room.name) + '</td>' +
        '<td><strong>' + UI.esc(m.title) + '</strong>' +
          '<div class="card-meta">' + UI.esc(m.description || "") + '</div>' +
          (thumbs ? '<div class="thumb-row">' + thumbs + '</div>' : '') + '</td>' +
        '<td>' + UI.statusPill(m.priority) + '</td>' +
        '<td>' + UI.statusPill(m.status) + '</td>' +
        '<td>' + UI.esc(m.reported_by || "—") + '</td>' +
        '<td>' +
          '<button class="btn btn-minimal btn-sm" data-action="edit-mnt" data-id="' + UI.esc(m.id) + '">Edit</button>' +
          (m.status !== "resolved" ? '<button class="btn btn-minimal btn-sm" data-action="resolve-mnt" data-id="' + UI.esc(m.id) + '">Resolve</button>' : '') +
        '</td></tr>';
    }).join("");

    return '<div class="card" style="padding:0;overflow:hidden;">' +
      '<div class="card-head" style="padding:16px 18px 10px;margin-bottom:0;">' +
        '<div class="card-title">Facilities &amp; Maintenance Requests</div>' +
        '<button class="btn btn-primary btn-sm" data-action="new-maintenance">+ Raise Request</button>' +
      '</div>' +
      (list.length
        ? '<table><thead><tr><th>ID</th><th>Room</th><th>Issue &amp; Attachments</th><th>Priority</th><th>Status</th><th>Reported By</th><th>Action</th></tr></thead><tbody>' +
          rows + '</tbody></table>'
        : '<div class="empty">No maintenance requests yet.</div>') +
    '</div>';
  }

  function activityView() {
    const d = Store.getData();
    return '<div class="card"><div class="card-head">' +
      '<div class="card-title">Activity Log</div><div class="card-meta">' +
      d.activity.length + ' events</div></div>' +
      d.activity.map(a => '<div class="feed-item"><div><strong>' +
        UI.esc(a.actor) + '</strong> — ' + UI.esc(a.text) +
        '</div><div class="feed-time">' + UI.esc(a.time) +
        '</div></div>').join("") + '</div>';
  }

  function settingsView() {
    const d = Store.getData();
    const s = d.settings;
    const ec = d.emailConfig;
    return '<div class="card" style="padding:22px;max-width:560px;">' +
      '<div class="card-title" style="margin-bottom:16px;">Workspace Settings</div>' +
      '<div class="form-group"><label>Business Name</label>' +
        '<input id="set-name" value="' + UI.esc(s.businessName) + '" /></div>' +
      '<div class="form-group"><label>Base Currency</label><select id="set-cur">' +
        Object.keys(Store.CURRENCIES).map(k =>
          '<option value="' + k + '"' + (s.baseCurrency === k ? ' selected' : '') + '>' + k + '</option>').join("") +
      '</select></div>' +
      '<div class="form-group"><label>User Display Name</label>' +
        '<input id="set-user" value="' + UI.esc(s.displayName) + '" /></div>' +
      '<div class="panel-section-title" style="margin-top:16px;">Email Dispatch Configuration</div>' +
      '<div class="form-group"><label>Do-Not-Reply Sender</label>' +
        '<input id="set-email-from" value="' + UI.esc(ec.fromAddress) + '" /></div>' +
      '<div class="form-group"><label>Reply Routing Instruction</label>' +
        '<input id="set-email-route" value="' + UI.esc(ec.customInstruction) + '" /></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;">' +
        '<button class="btn btn-primary" data-action="save-settings">Save</button>' +
      '</div></div>';
  }

  function clientPanelContent(clientId) {
    const d = Store.getData();
    const c = Store.getClient(clientId);
    const res = d.reservations.filter(r => r.guest_id === clientId);
    const invs = d.invoices.filter(i => i.client_id === clientId);
    const upcoming = res[0] || null;

    const resHtml = res.length
      ? res.map(r => {
          const room = Store.getRoom(r.room_id);
          return '<div class="detail-row"><span class="detail-key">' +
            UI.esc((r.date || "") + " " + (r.check_in || "")) + ' · ' +
            UI.esc(room.name) + '</span><span class="detail-val">' +
            UI.statusPill(r.status) + '</span></div>';
        }).join("")
      : '<div class="detail-key">No reservations yet.</div>';

    const invHtml = invs.length
      ? invs.map(inv => {
          const t = Store.invoiceTotals(inv);
          return '<div class="detail-row"><span class="detail-key">' +
            UI.esc(String(inv.id).slice(0, 8)) + ' · Balance ' +
            Store.format(t.balance, inv.currency) + '</span><span class="detail-val">' +
            UI.statusPill(t.status) + '</span></div>';
        }).join("")
      : '<div class="detail-key">No invoices yet.</div>';

    const upcomingHtml = upcoming
      ? '<div class="detail-row"><span class="detail-key">Room</span>' +
        '<span class="detail-val">' + UI.esc(Store.getRoom(upcoming.room_id).name) + '</span></div>' +
        '<div class="detail-row"><span class="detail-key">Check-in</span>' +
        '<span class="detail-val">' + UI.esc((upcoming.date || "") + " " + (upcoming.check_in || "")) + '</span></div>' +
        '<div class="detail-row"><span class="detail-key">Amount</span>' +
        '<span class="detail-val">' + Store.format(upcoming.amount, upcoming.currency) + '</span></div>'
      : '<div class="detail-key">No upcoming reservation.</div>';

    return '<div class="panel-header">' +
      '<div><div class="panel-title">' + UI.esc(c.name) + '</div>' +
      '<div class="panel-sub">Client 360°</div></div>' +
      '<button class="btn btn-minimal" id="panel-close">&times;</button></div>' +
      '<div class="panel-body">' +
        '<div class="panel-section-title">Contact Details</div>' +
        '<div class="detail-row"><span class="detail-key">Email</span>' +
        '<span class="detail-val">' + UI.esc(c.email || "—") + '</span></div>' +
        '<div class="detail-row"><span class="detail-key">Phone</span>' +
        '<span class="detail-val">' + UI.esc(c.phone || "—") + '</span></div>' +
        '<div class="detail-row"><span class="detail-key">Address</span>' +
        '<span class="detail-val">' + UI.esc(c.address || "—") + '</span></div>' +
        '<div class="detail-row"><span class="detail-key">Notes</span>' +
        '<span class="detail-val">' + UI.esc(c.notes || "—") + '</span></div>' +
        '<div class="panel-section-title">Upcoming Reservation</div>' + upcomingHtml +
        '<div class="panel-section-title">Recent Reservations (' + res.length + ')</div>' + resHtml +
        '<div class="panel-section-title">Invoice Summary (' + invs.length + ')</div>' + invHtml +
        '<div style="margin-top:18px;display:flex;gap:8px;flex-wrap:wrap;">' +
          '<button class="btn btn-primary" id="panel-add-note">Add note</button>' +
          '<button class="btn" id="panel-email-client">Send email</button>' +
          '<button class="btn" id="panel-edit-client">Edit profile</button>' +
          '<button class="btn" id="panel-new-invoice">New invoice</button>' +
        '</div>' +
      '</div>';
  }

  return {
    overviewView, reservationsView, roomsView, contactsView, billingView,
    facilitiesView, activityView, settingsView, clientPanelContent
  };
})();