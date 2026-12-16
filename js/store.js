/* Booker store — final, RLS-safe, with created_by on tenant creation */
window.BookerStore = (function () {
  "use strict";

  const SUPABASE_URL = "https://taujwbnrudarkghuhcjp.supabase.co";
  const SUPABASE_KEY = "sb_publishable_MoxrSryb33LZYi-btmD2Lw_Kh78i__u";

  const CURRENCIES = {
    USD: { symbol: "$", rate: 1 },
    PHP: { symbol: "₱", rate: 58 },
    EUR: { symbol: "€", rate: 0.92 },
    GBP: { symbol: "£", rate: 0.79 },
    SGD: { symbol: "S$", rate: 1.35 }
  };

  function convert(amount, fromCur, toCur) {
    const f = CURRENCIES[fromCur] || CURRENCIES.USD;
    const t = CURRENCIES[toCur] || CURRENCIES.USD;
    return (Number(amount) / f.rate) * t.rate;
  }
  function format(amount, currency) {
    const c = CURRENCIES[currency] || CURRENCIES.USD;
    return c.symbol + Number(amount || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2, maximumFractionDigits: 2
    });
  }

  let db = null, initError = null;
  try {
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("Supabase SDK not loaded.");
    }
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  } catch (e) { initError = e; console.error("[BookerStore] init:", e.message); }

  function requireDb() {
    if (!db) throw new Error(initError ? initError.message : "Supabase not initialized");
    return db;
  }

  let currentUser = null;
  let currentTenantId = null;
  let sessionIsOwner = false;
  let cache = null;

  const DEMO_EMAIL = "demo@booker-pms.app";
  const DEMO_PASSWORD = "BookerDemo2026!";
  const DEMO_TENANT_NAME = "Demo — Harborview Hotel";

  const DEFAULT_EMAIL_CONFIG = {
    fromAddress: "donotreply@booker-pms.app",
    replyToPhone: "+63 917 555 0000",
    replyToEmail: "desk@booker-pms.app",
    customInstruction: "For assistance, call Front Desk at +63 917 555 0000."
  };
  const DEFAULT_SETTINGS = {
    businessName: "Booker Hospitality Group",
    baseCurrency: "USD",
    displayName: "Alex Morgan",
    role: "Property Manager"
  };

  async function signIn(email, password) {
    const sb = requireDb();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await bootstrapSession();
    return data.user;
  }

  async function signUpOwner(email, password, tenantName, displayName, ownerCode) {
    const sb = requireDb();
    if (!ownerCode || ownerCode.trim().length < 4) {
      throw new Error("Owner access code must be at least 4 characters.");
    }

    // 1. Auth signup
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) throw error;

    // If email confirmation is on, data.session is null and data.user may be null.
    // Force sign-in right after signup to get a valid session.
    let user = data.user;
    if (!data.session) {
      const signInRes = await sb.auth.signInWithPassword({ email, password });
      if (signInRes.error) {
        throw new Error("Signed up, but cannot auto-sign-in: " + signInRes.error.message +
          ". Disable 'Confirm email' in Supabase Auth settings or confirm manually.");
      }
      user = signInRes.data.user;
    }
    if (!user) throw new Error("Sign-up did not return a user.");

    // 2. Create tenant — created_by MUST equal auth.uid() (RLS check)
    const { data: tenant, error: tErr } = await sb.from("tenants")
      .insert({
        name: tenantName || "New Workspace",
        owner_code: ownerCode.trim(),
        is_demo: false,
        created_by: user.id
      })
      .select()
      .single();
    if (tErr) {
      console.error("[signUpOwner] tenants insert error:", tErr);
      throw new Error("Tenant insert failed: " + tErr.message);
    }

    // 3. Add member (owner)
    const { error: mErr } = await sb.from("members").insert({
      tenant_id: tenant.id,
      user_id: user.id,
      role: "admin",
      is_owner: true,
      is_active: true
    });
    if (mErr) {
      console.error("[signUpOwner] members insert error:", mErr);
      throw new Error("Members insert failed: " + mErr.message);
    }

    // 4. Settings
    const { error: sErr } = await sb.from("settings").upsert({
      tenant_id: tenant.id,
      business_name: tenantName || "New Workspace",
      base_currency: "USD",
      display_name: displayName || email.split("@")[0],
      role: "Owner",
      email_config: DEFAULT_EMAIL_CONFIG
    });
    if (sErr) {
      console.error("[signUpOwner] settings upsert error:", sErr);
      throw new Error("Settings insert failed: " + sErr.message);
    }

    await seedTenantStarterData(tenant.id, false);
    await bootstrapSession();
    return user;
  }

  async function signInDemo() {
    const sb = requireDb();

    let signInData = null;
    let signInErr = null;

    // 1. Try sign in
    {
      const res = await sb.auth.signInWithPassword({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
      signInData = res.data;
      signInErr = res.error;
    }

    // 2. If failed, sign up
    if (signInErr) {
      const up = await sb.auth.signUp({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
      if (up.error) throw new Error("Demo signup failed: " + up.error.message);
      // Auto sign-in after signup
      const res2 = await sb.auth.signInWithPassword({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
      if (res2.error) throw new Error("Demo sign-in failed: " + res2.error.message);
      signInData = res2.data;
    }

    const user = signInData.user;
    if (!user) throw new Error("No demo user.");

    // 3. Find existing tenant for this demo user
    const { data: existing } = await sb.from("members")
      .select("tenant_id")
      .eq("user_id", user.id)
      .limit(1);

    let tenantId = existing && existing.length ? existing[0].tenant_id : null;

    // 4. If none, create tenant + membership + settings + seed
    if (!tenantId) {
      const { data: tenant, error: tErr } = await sb.from("tenants")
        .insert({
          name: DEMO_TENANT_NAME,
          owner_code: "DEMO-READONLY",
          is_demo: true,
          created_by: user.id
        })
        .select()
        .single();
      if (tErr) {
        console.error("[signInDemo] tenants insert error:", tErr);
        throw new Error("Demo tenant insert failed: " + tErr.message);
      }
      tenantId = tenant.id;

      const { error: mErr } = await sb.from("members").insert({
        tenant_id: tenantId,
        user_id: user.id,
        role: "staff",
        is_owner: false,
        is_active: true
      });
      if (mErr) {
        console.error("[signInDemo] members insert error:", mErr);
        throw new Error("Demo members insert failed: " + mErr.message);
      }

      const { error: sErr } = await sb.from("settings").upsert({
        tenant_id: tenantId,
        business_name: DEMO_TENANT_NAME,
        base_currency: "USD",
        display_name: "Demo User",
        role: "Demo",
        email_config: DEFAULT_EMAIL_CONFIG
      });
      if (sErr) {
        console.error("[signInDemo] settings upsert error:", sErr);
        throw new Error("Demo settings insert failed: " + sErr.message);
      }

      await seedTenantStarterData(tenantId, true);
    }

    await bootstrapSession();
    return user;
  }

  async function signOut() {
    if (db) await db.auth.signOut();
    currentUser = null; currentTenantId = null;
    sessionIsOwner = false; cache = null;
  }

  async function verifyOwnerCode(code) {
    const sb = requireDb();
    if (!currentUser) throw new Error("Not signed in.");
    const { data, error } = await sb.from("tenants")
      .select("id, owner_code").eq("id", currentTenantId).single();
    if (error) throw error;
    if (!data.owner_code) throw new Error("No owner code set.");
    if (data.owner_code !== code.trim()) throw new Error("Invalid owner access code.");

    const { error: upErr } = await sb.from("members")
      .update({ role: "admin", is_owner: true })
      .eq("tenant_id", currentTenantId).eq("user_id", currentUser.id);
    if (upErr) throw new Error("Role update failed: " + upErr.message);

    sessionIsOwner = true;
    await logActivity("Owner", "Owner access unlocked");
    await loadAll();
    return true;
  }

  function isOwner() { return !!sessionIsOwner; }

  async function getSessionUser() {
    if (!db) return null;
    const { data } = await db.auth.getUser();
    return data ? data.user : null;
  }

  async function bootstrapSession() {
    const user = await getSessionUser();
    currentUser = user;
    sessionIsOwner = false;
    if (!user) { currentTenantId = null; return null; }

    const { data: memberships, error } = await requireDb().from("members")
      .select("tenant_id, role, is_owner")
      .eq("user_id", user.id).eq("is_active", true).limit(1);
    if (error) throw error;

    if (memberships && memberships.length) {
      currentTenantId = memberships[0].tenant_id;
      sessionIsOwner = !!memberships[0].is_owner;
    } else {
      currentTenantId = null;
    }
    cache = null;
    return currentTenantId;
  }

  async function seedTenantStarterData(tenantId, isDemo) {
    const sb = requireDb();
    const roomSeed = [
      { name: "Deluxe 201", status: "occupied",  housekeeping: "clean",    rate: 145, mode: "hospitality" },
      { name: "Deluxe 202", status: "available", housekeeping: "dirty",    rate: 145, mode: "hospitality" },
      { name: "Suite 301",  status: "occupied",  housekeeping: "clean",    rate: 220, mode: "hospitality" },
      { name: "Suite 302",  status: "available", housekeeping: "turnover", rate: 220, mode: "hospitality" }
    ].map(r => Object.assign({}, r, { tenant_id: tenantId }));

    const { data: rooms, error: rErr } = await sb.from("rooms").insert(roomSeed).select();
    if (rErr) console.warn("Seed rooms failed:", rErr.message);
    if (!isDemo || !rooms || !rooms.length) return;

    const clientSeed = [
      { name: "Maria Santos", email: "maria@example.com", phone: "+63 917 555 0101", address: "Makati", notes: "Prefers quiet room.", contract: "Corporate rate", mode: "hospitality" },
      { name: "Ana Reyes", email: "ana@example.com", phone: "+63 917 555 0102", address: "Taguig", notes: "VIP guest.", contract: "Corporate rate", mode: "hospitality" },
      { name: "Sofia Garcia", email: "sofia@example.com", phone: "+63 917 555 0103", address: "Mandaluyong", notes: "Hypoallergenic pillows.", contract: "Weekly plan", mode: "hospitality" }
    ].map(c => Object.assign({}, c, { tenant_id: tenantId }));

    const { data: clients, error: cErr } = await sb.from("clients").insert(clientSeed).select();
    if (cErr) console.warn("Seed clients failed:", cErr.message);
    if (!clients || !clients.length) return;

    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);

    await sb.from("reservations").insert([
      { tenant_id: tenantId, guest_id: clients[1].id, room_id: rooms[2].id,
        date: today, check_in: "14:00", check_out: tomorrow, status: "confirmed",
        amount: 290, currency: "USD", notes: "Late checkout requested.", mode: "hospitality" },
      { tenant_id: tenantId, guest_id: clients[0].id, room_id: rooms[0].id,
        date: today, check_in: "15:30", check_out: tomorrow, status: "pending",
        amount: 220, currency: "USD", notes: "Airport pickup.", mode: "hospitality" }
    ]);

    await sb.from("invoices").insert([
      { tenant_id: tenantId, client_id: clients[1].id,
        issue_date: today, due_date: tomorrow, status: "sent", currency: "USD",
        items: [{ description: "Suite 301 — 2 nights", qty: 2, unitPrice: 220 }],
        tax_rate: 0, discount: 0, notes: "Thank you for staying.",
        contract_text: "Corporate rate", payments: [], mode: "hospitality" }
    ]);

    await sb.from("maintenance").insert([
      { tenant_id: tenantId, room_id: rooms[1].id,
        title: "Air conditioning not cooling",
        description: "Guest reported warm air. Needs filter check.",
        priority: "urgent", status: "open", reported_by: "Front Desk",
        assigned_to: "Engineering", images: [], date: today, mode: "hospitality" }
    ]);

    await sb.from("activity").insert([
      { tenant_id: tenantId, actor: "Demo Seed", text: "Demo workspace initialized", time: "09:00" }
    ]);
  }

  async function loadAll() {
    const sb = requireDb();
    if (!currentTenantId) throw new Error("No active tenant.");
    const [rooms, clients, reservations, invoices, maintenance, activity, settings] =
      await Promise.all([
        sb.from("rooms").select("*").eq("tenant_id", currentTenantId),
        sb.from("clients").select("*").eq("tenant_id", currentTenantId),
        sb.from("reservations").select("*").eq("tenant_id", currentTenantId),
        sb.from("invoices").select("*").eq("tenant_id", currentTenantId),
        sb.from("maintenance").select("*").eq("tenant_id", currentTenantId),
        sb.from("activity").select("*").eq("tenant_id", currentTenantId)
          .order("created_at", { ascending: false }).limit(25),
        sb.from("settings").select("*").eq("tenant_id", currentTenantId).maybeSingle()
      ]);
    const s = settings.data || {};
    cache = {
      rooms: rooms.data || [],
      clients: clients.data || [],
      reservations: reservations.data || [],
      invoices: invoices.data || [],
      maintenance: maintenance.data || [],
      activity: (activity.data || []).map(a => ({
        id: a.id,
        time: a.time || new Date(a.created_at).toTimeString().slice(0, 5),
        actor: a.actor, text: a.text
      })),
      settings: {
        businessName: s.business_name || DEFAULT_SETTINGS.businessName,
        baseCurrency: s.base_currency || DEFAULT_SETTINGS.baseCurrency,
        displayName: s.display_name || DEFAULT_SETTINGS.displayName,
        role: s.role || DEFAULT_SETTINGS.role
      },
      emailConfig: Object.assign({}, DEFAULT_EMAIL_CONFIG, s.email_config || {})
    };
    return cache;
  }

  function getData() {
    if (!cache) {
      return {
        rooms: [], clients: [], reservations: [], invoices: [],
        maintenance: [], activity: [],
        settings: DEFAULT_SETTINGS, emailConfig: DEFAULT_EMAIL_CONFIG, emailLog: []
      };
    }
    return cache;
  }
  async function refresh() { await loadAll(); return cache; }
  function getClient(id) {
    return getData().clients.find(c => c.id === id) ||
      { name: "Unknown", email: "", phone: "", address: "", notes: "", contract: "" };
  }
  function getRoom(id) {
    return getData().rooms.find(r => r.id === id) || { name: "Unassigned", rate: 0 };
  }
  function getInvoice(id) {
    return getData().invoices.find(i => i.id === id) || null;
  }
  async function logActivity(actor, text) {
    if (!db || !currentTenantId) return;
    const t = new Date().toTimeString().slice(0, 5);
    const { error } = await db.from("activity").insert({ tenant_id: currentTenantId, actor, text, time: t });
    if (error) console.warn("logActivity:", error.message);
    if (cache) {
      cache.activity.unshift({ id: Date.now(), time: t, actor, text });
      if (cache.activity.length > 25) cache.activity.pop();
    }
  }

  async function addClient(payload) {
    const sb = requireDb();
    const { data, error } = await sb.from("clients").insert({
      tenant_id: currentTenantId, name: payload.name, email: payload.email || "",
      phone: payload.phone || "", address: payload.address || "",
      notes: payload.notes || "", contract: payload.contract || "",
      mode: payload.mode || "hospitality"
    }).select().single();
    if (error) throw error;
    await logActivity("CRM", "Added guest: " + data.name);
    await loadAll(); return data;
  }
  async function updateClient(id, patch) {
    const sb = requireDb();
    const { data, error } = await sb.from("clients").update({
      name: patch.name, email: patch.email, phone: patch.phone,
      address: patch.address, notes: patch.notes, contract: patch.contract
    }).eq("id", id).eq("tenant_id", currentTenantId).select().single();
    if (error) throw error;
    await logActivity("CRM", "Updated guest profile: " + data.name);
    await loadAll(); return data;
  }
  async function addNote(clientId, note) {
    const sb = requireDb();
    const c = getClient(clientId);
    const merged = c.notes ? c.notes + "\n" + note : note;
    const { data, error } = await sb.from("clients")
      .update({ notes: merged }).eq("id", clientId).eq("tenant_id", currentTenantId)
      .select().single();
    if (error) throw error;
    await logActivity("Front Desk", "Added note to " + c.name + ": " + note);
    await loadAll(); return data;
  }
  async function updateRoom(id, patch) {
    const sb = requireDb();
    const { data, error } = await sb.from("rooms")
      .update(patch).eq("id", id).eq("tenant_id", currentTenantId).select().single();
    if (error) throw error;
    await logActivity("Housekeeping", "Updated " + data.name + " → " + (patch.housekeeping || patch.status));
    await loadAll(); return data;
  }
  async function addReservation(payload) {
    const sb = requireDb();
    const { data, error } = await sb.from("reservations").insert({
      tenant_id: currentTenantId,
      guest_id: payload.guestId, room_id: payload.roomId,
      date: payload.date, check_in: payload.checkIn, check_out: payload.checkOut || payload.date,
      status: payload.status || "pending", amount: Number(payload.amount) || 0,
      currency: payload.currency || "USD", notes: payload.notes || "",
      mode: payload.mode || "hospitality"
    }).select().single();
    if (error) throw error;
    await logActivity("Front Desk", "Created reservation for " + getClient(payload.guestId).name);
    await loadAll(); return data;
  }
  async function updateReservation(id, patch) {
    const sb = requireDb();
    const { data, error } = await sb.from("reservations").update({
      guest_id: patch.guestId, room_id: patch.roomId,
      date: patch.date, check_in: patch.checkIn, check_out: patch.checkOut,
      status: patch.status, amount: patch.amount, currency: patch.currency,
      notes: patch.notes, mode: patch.mode
    }).eq("id", id).eq("tenant_id", currentTenantId).select().single();
    if (error) throw error;
    await logActivity("Front Desk", "Edited reservation");
    await loadAll(); return data;
  }
  async function deleteReservation(id) {
    const sb = requireDb();
    const { error } = await sb.from("reservations").delete().eq("id", id).eq("tenant_id", currentTenantId);
    if (error) throw error;
    await logActivity("Front Desk", "Deleted reservation");
    await loadAll(); return true;
  }

  function invoiceTotals(inv) {
    const baseCur = inv.currency || "USD";
    const subtotal = (inv.items || []).reduce(
      (s, it) => s + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0);
    const discount = Number(inv.discount) || 0;
    const taxRate = Number(inv.taxRate) || 0;
    const taxable = Math.max(0, subtotal - discount);
    const tax = taxable * (taxRate / 100);
    const total = taxable + tax;
    const paid = (inv.payments || []).reduce(
      (s, p) => s + convert(p.amount, p.currency || baseCur, baseCur), 0);
    const balance = Math.max(0, total - paid);
    let status = inv.status;
    if (paid <= 0 && status !== "draft") status = "sent";
    if (paid > 0 && balance > 0) status = "partial";
    if (balance <= 0 && total > 0) status = "paid";
    if (inv.dueDate && balance > 0 && new Date(inv.dueDate) < new Date() && status !== "draft") status = "overdue";
    return { subtotal, discount, tax, total, paid, balance, status, baseCur };
  }

  async function addInvoice(payload) {
    const sb = requireDb();
    const { data, error } = await sb.from("invoices").insert({
      tenant_id: currentTenantId, client_id: payload.clientId,
      issue_date: payload.issueDate, due_date: payload.dueDate,
      status: payload.status || "sent", currency: payload.currency || "USD",
      items: payload.items || [], tax_rate: Number(payload.taxRate) || 0,
      discount: Number(payload.discount) || 0, notes: payload.notes || "",
      contract_text: payload.contractText || "", payments: payload.payments || [],
      mode: payload.mode || "hospitality"
    }).select().single();
    if (error) throw error;
    await logActivity("Billing", "Issued invoice for " + getClient(payload.clientId).name);
    await loadAll(); return data;
  }
  async function updateInvoice(id, patch) {
    const sb = requireDb();
    const { data, error } = await sb.from("invoices").update({
      client_id: patch.clientId, issue_date: patch.issueDate, due_date: patch.dueDate,
      currency: patch.currency, items: patch.items, tax_rate: patch.taxRate,
      discount: patch.discount, notes: patch.notes, mode: patch.mode
    }).eq("id", id).eq("tenant_id", currentTenantId).select().single();
    if (error) throw error;
    await loadAll(); return data;
  }
  async function deleteInvoice(id) {
    const sb = requireDb();
    const { error } = await sb.from("invoices").delete().eq("id", id).eq("tenant_id", currentTenantId);
    if (error) throw error;
    await loadAll(); return true;
  }
  async function addPayment(invoiceId, payment) {
    const sb = requireDb();
    const inv = getInvoice(invoiceId);
    if (!inv) throw new Error("Invoice not found");
    const payments = (inv.payments || []).concat([{
      id: "PAY-" + Date.now(), date: payment.date,
      amount: Number(payment.amount) || 0,
      currency: payment.currency || inv.currency || "USD",
      rateAtPayment: (CURRENCIES[payment.currency || inv.currency] || CURRENCIES.USD).rate,
      method: payment.method || "Bank Transfer", note: payment.note || ""
    }]);
    const { data, error } = await sb.from("invoices").update({ payments })
      .eq("id", invoiceId).eq("tenant_id", currentTenantId).select().single();
    if (error) throw error;
    await logActivity("Billing", "Recorded payment on invoice");
    await loadAll(); return data;
  }

  async function uploadMaintenanceImage(file) {
    const sb = requireDb();
    const ext = file.name.split(".").pop() || "jpg";
    const fileName = Date.now() + "-" + Math.random().toString(36).slice(2) + "." + ext;
    const path = currentTenantId + "/" + fileName;
    const { error } = await sb.storage.from("maintenance-images")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return path;
  }
  async function getImageSignedUrl(path) {
    const sb = requireDb();
    const { data, error } = await sb.storage.from("maintenance-images").createSignedUrl(path, 3600);
    if (error) throw error;
    return data.signedUrl;
  }
  async function addMaintenance(payload) {
    const sb = requireDb();
    const { data, error } = await sb.from("maintenance").insert({
      tenant_id: currentTenantId, room_id: payload.roomId,
      title: payload.title, description: payload.description || "",
      priority: payload.priority || "medium", status: "open",
      reported_by: payload.reportedBy || "Front Desk",
      assigned_to: payload.assignedTo || "Maintenance",
      images: payload.images || [],
      date: payload.date || new Date().toISOString().slice(0, 10),
      mode: payload.mode || "hospitality"
    }).select().single();
    if (error) throw error;
    await logActivity("Facilities", "Raised maintenance: " + data.title);
    await loadAll(); return data;
  }
  async function updateMaintenance(id, patch) {
    const sb = requireDb();
    const { data, error } = await sb.from("maintenance").update({
      room_id: patch.roomId, title: patch.title, description: patch.description,
      priority: patch.priority, status: patch.status,
      reported_by: patch.reportedBy, images: patch.images, mode: patch.mode
    }).eq("id", id).eq("tenant_id", currentTenantId).select().single();
    if (error) throw error;
    await logActivity("Facilities", "Updated maintenance: " + data.title);
    await loadAll(); return data;
  }
  async function deleteMaintenance(id) {
    const sb = requireDb();
    const { error } = await sb.from("maintenance").delete().eq("id", id).eq("tenant_id", currentTenantId);
    if (error) throw error;
    await loadAll(); return true;
  }

  async function updateEmailConfig(patch) {
    const sb = requireDb();
    const current = cache ? cache.emailConfig : DEFAULT_EMAIL_CONFIG;
    const merged = Object.assign({}, current, patch);
    const { error } = await sb.from("settings").upsert({
      tenant_id: currentTenantId,
      business_name: cache ? cache.settings.businessName : DEFAULT_SETTINGS.businessName,
      base_currency: cache ? cache.settings.baseCurrency : DEFAULT_SETTINGS.baseCurrency,
      display_name: cache ? cache.settings.displayName : DEFAULT_SETTINGS.displayName,
      role: cache ? cache.settings.role : DEFAULT_SETTINGS.role,
      email_config: merged
    });
    if (error) throw error;
    if (cache) cache.emailConfig = merged;
  }
  async function sendEmail({ to, subject, body }) {
    const sb = requireDb();
    const cfg = (cache && cache.emailConfig) || DEFAULT_EMAIL_CONFIG;
    try {
      const { data, error } = await sb.functions.invoke("send-email", {
        body: { to, subject, text: body, replyTo: cfg.replyToEmail }
      });
      if (error) throw error;
      await logActivity("Email Dispatch", "Sent '" + subject + "' to " + to);
      return data;
    } catch (e) {
      const mailto = "mailto:" + encodeURIComponent(to) +
        "?subject=" + encodeURIComponent(subject) +
        "&body=" + encodeURIComponent(body);
      const a = document.createElement("a");
      a.href = mailto; a.target = "_blank"; a.click();
      return { fallback: true };
    }
  }
  async function updateSettings(patch) {
    const sb = requireDb();
    const mergedEmail = Object.assign({},
      (cache && cache.emailConfig) || DEFAULT_EMAIL_CONFIG, patch.emailConfig || {});
    const { error } = await sb.from("settings").upsert({
      tenant_id: currentTenantId,
      business_name: patch.businessName || (cache ? cache.settings.businessName : ""),
      base_currency: patch.baseCurrency || (cache ? cache.settings.baseCurrency : "USD"),
      display_name: patch.displayName || (cache ? cache.settings.displayName : ""),
      role: patch.role || (cache ? cache.settings.role : "Property Manager"),
      email_config: mergedEmail
    });
    if (error) throw error;
    if (cache) {
      cache.settings = Object.assign({}, cache.settings, patch);
      cache.emailConfig = mergedEmail;
    }
  }

  return {
    db, CURRENCIES, convert, format,
    get initError() { return initError; },
    signIn, signUpOwner, signInDemo, signOut,
    verifyOwnerCode, isOwner,
    bootstrapSession, getSessionUser,
    getCurrentUser: () => currentUser,
    getTenantId: () => currentTenantId,
    loadAll, refresh, getData,
    getClient, getRoom, getInvoice, logActivity,
    addClient, updateClient, addNote, updateRoom,
    addReservation, updateReservation, deleteReservation,
    invoiceTotals, addInvoice, updateInvoice, deleteInvoice, addPayment,
    uploadMaintenanceImage, getImageSignedUrl,
    addMaintenance, updateMaintenance, deleteMaintenance,
    updateEmailConfig, sendEmail,
    updateSettings,
    DEFAULT_EMAIL_CONFIG, DEFAULT_SETTINGS
  };
})();