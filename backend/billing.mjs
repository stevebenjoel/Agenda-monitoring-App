import { active, share, licences, premiumRead, activity } from "./premium.mjs";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { Failure, event } from "./administration.mjs";
import { iso, key } from "./spending.mjs";
import { validId } from "./config.mjs";
import { notify } from "./notifications.mjs";
import { countries, metrics, years, summarize } from "../src/atlasData.ts";

export const names = ["Research", "Institution"];
const currencies = ["USD", "EUR", "GBP", "NGN"];
const lock = (account) => "account-" + account;
const ref = (o) => (typeof o === "string" ? o : o?.id);
const invoiceParent = (i) => i.parent?.subscription_details;

function requireBilling(ok, status = 403, message = "Billing access denied.") {
  if (!ok) throw new Failure(status, message);
}
function verify(ok) {
  requireBilling(
    ok,
    409,
    "Payment could not be verified. Refresh billing status.",
  );
}
async function current(db, account) {
  const [m] = await db.list("memberships", { lockKey: lock(account) }, 1);
  if (m) verify(m.account === account);
  return m;
}
function planView(p) {
  return {
    plan: p.$id,
    version: p.version,
    interval: p.interval,
    currency: p.currency,
    amount: p.amount,
    download: p.download,
    enabled: p.enabled,
  };
}
function invoiceView(i) {
  return {
    reference: i.reference,
    issued: i.issued,
    plan: i.plan,
    state: i.state,
    currency: i.currency,
    amount: i.amount,
    paid: i.paid,
    refunded: i.refunded,
    disputed: i.disputed,
  };
}
async function change(t, m, patch, action) {
  await t.add("events", key("membership", m.$id, m.version), {
    actor: "billing",
    subject: m.$id,
    action,
  });
  await t.patch("memberships", m.$id, { ...patch, version: m.version + 1 });
}
async function verifiedProfile(t, a, admin = false) {
  const p = await t.get("profiles", a.account);
  requireBilling(
    a.verified &&
      p &&
      !p.disabled &&
      !p.removal &&
      !(await t.get("sessionLocks", a.account)) &&
      (!admin ||
        (p.role === "Administrator" && a.permissions.includes("manage"))),
  );
}
async function configure(db, a, x) {
  const { amount, currency, interval, download, enabled, plan } = x;
  requireBilling(
    names.includes(plan) &&
      Number.isSafeInteger(amount) &&
      amount >= 100 &&
      amount <= 99999999 &&
      currencies.includes(currency) &&
      ["month", "year"].includes(interval) &&
      typeof download === "boolean" &&
      typeof enabled === "boolean" &&
      x.consent === true,
    422,
    "Check pricing, interval and approval.",
  );
  await db.transaction(async (t) => {
    await verifiedProfile(t, a, true);
    const old = await t.get("plans", plan),
      version = (old?.version ?? 0) + 1;
    requireBilling(
      x.version === version - 1,
      409,
      "Plan changed. Refresh before editing.",
    );
    const row = { amount, currency, interval, download, enabled, version };
    await t.add("events", key("plan", plan, version), {
      actor: a.account,
      subject: plan,
      action:
        "Plan v" +
        version +
        " " +
        currency +
        " " +
        amount +
        "/" +
        interval +
        " " +
        (enabled ? "offered" : "hidden") +
        (download ? " with CSV" : ""),
    });
    if (old) await t.patch("plans", plan, row);
    else await t.add("plans", plan, row);
  });
  return {};
}
async function reserve(db, a, x, now) {
  requireBilling(x.consent === true && names.includes(x.plan));
  return db.transaction(async (t) => {
    await verifiedProfile(t, a);
    const existing = await current(t, a.account);
    if (existing) {
      requireBilling(
        existing.state === "Pending" &&
          existing.plan === x.plan &&
          existing.revision === x.version,
        409,
        "Manage your current subscription first.",
      );
      return existing;
    }
    const p = await t.get("plans", x.plan);
    requireBilling(
      p?.enabled && p.version === x.version,
      409,
      "Plan unavailable or changed. Refresh and review the price.",
    );
    const id = randomUUID(),
      row = {
        account: a.account,
        plan: x.plan,
        revision: p.version,
        amount: p.amount,
        currency: p.currency,
        interval: p.interval,
        download: p.download,
        state: "Pending",
        created: iso(now),
        until: "-",
        renew: false,
        customer: "-",
        subscription: "-",
        invoice: "-",
        session: "-",
        version: 1,
        lockKey: lock(a.account),
      };
    await t.add("memberships", id, row);
    await event(t, a.account, "Requested test checkout", id);
    return { ...row, $id: id };
  });
}
function safeUrl(url, host) {
  let u;
  try {
    u = new URL(url);
  } catch {}
  verify(u?.origin === "https://" + host && !u.username && !u.password);
  return { url: u.href };
}
async function checkout(db, client, origin, a, x, now) {
  const m = await reserve(db, a, x, now);
  if (m.session !== "-") {
    const session = await client.checkout.sessions.retrieve(m.session);
    verify(
      session.livemode === false &&
        session.status === "open" &&
        session.client_reference_id === m.$id,
    );
    return safeUrl(session.url, "checkout.stripe.com");
  }
  verify(now - Date.parse(m.created) < 23 * 3600000);
  let s;
  try {
    s = await client.checkout.sessions.create(
      {
        mode: "subscription",
        client_reference_id: m.$id,
        customer_email: a.user.email,
        subscription_data: { metadata: { agenda_order: m.$id } },
        payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: m.currency.toLowerCase(),
              unit_amount: m.amount,
              recurring: { interval: m.interval },
              product_data: { name: "Agenda 2063 Monitor · " + m.plan },
            },
          },
        ],
        success_url: origin + "/account/billing?return=checkout",
        cancel_url: origin + "/account/billing",
      },
      { idempotencyKey: "agenda-" + m.$id },
    );
  } catch (e) {
    if (e.type === "StripeInvalidRequestError")
      await db.transaction(async (t) => {
        const latest = await t.get("memberships", m.$id);
        if (latest.version === m.version)
          await change(
            t,
            m,
            { state: "Expired", lockKey: m.$id },
            "Checkout unavailable",
          );
      });
    throw new Failure(
      503,
      "Checkout unavailable. Retry the same plan or check provider settings.",
    );
  }
  verify(
    s.livemode === false &&
      s.id?.startsWith("cs_test_") &&
      s.client_reference_id === m.$id,
  );
  const redirect = safeUrl(s.url, "checkout.stripe.com");
  await db.transaction(async (t) => {
    const latest = await t.get("memberships", m.$id);
    if (latest.session === s.id) return;
    verify(latest.version === m.version);
    await change(t, m, { session: s.id }, "Test checkout ready");
  });
  return redirect;
}
async function invoiceRecord(client, m, sub, id) {
  const i = await client.invoices.retrieve(id, { expand: ["payments"] });
  verify(
    i.id === id &&
      i.livemode === false &&
      ref(i.customer) === ref(sub.customer) &&
      ref(invoiceParent(i)?.subscription) === sub.id &&
      i.currency === m.currency.toLowerCase() &&
      i.total === m.amount,
  );
  let paid = 0,
    refunded = 0,
    disputed = false,
    charge = "-";
  if (i.status === "paid") {
    const payments = i.payments?.data.filter((p) => p.status === "paid");
    verify(
      payments?.length === 1 &&
        !i.payments.has_more &&
        i.amount_paid === m.amount &&
        payments[0].amount_paid === m.amount,
    );
    const payment = payments[0].payment;
    let chargeId = ref(payment.charge);
    if (payment.type === "payment_intent")
      chargeId = ref(
        (await client.paymentIntents.retrieve(ref(payment.payment_intent)))
          .latest_charge,
      );
    verify(chargeId);
    const c = await client.charges.retrieve(chargeId);
    verify(
      c.id === chargeId &&
        c.livemode === false &&
        c.paid &&
        c.status === "succeeded" &&
        ref(c.customer) === ref(sub.customer) &&
        c.currency === i.currency &&
        c.amount === i.total &&
        Number.isInteger(c.amount_refunded) &&
        c.amount_refunded >= 0 &&
        c.amount_refunded <= c.amount,
    );
    paid = c.amount;
    refunded = c.amount_refunded;
    disputed = c.disputed;
    charge = c.id;
  }
  return {
    account: m.account,
    member: m.$id,
    reference: i.id,
    plan: m.plan,
    charge,
    issued: iso(i.created * 1000),
    currency: m.currency,
    amount: i.total,
    paid,
    refunded,
    disputed,
    state: disputed ? "Disputed" : refunded ? "Refunded" : i.status,
  };
}
async function reconcile(db, client, m, receipt, older) {
  verify(m.session !== "-");
  const session = await client.checkout.sessions.retrieve(m.session);
  verify(
    session.livemode === false &&
      session.id === m.session &&
      session.mode === "subscription" &&
      session.client_reference_id === m.$id,
  );
  let patch,
    records = [];
  if (session.status === "open") return {};
  if (session.status === "expired") {
    verify(m.state === "Pending");
    patch = { state: "Expired", lockKey: m.$id };
  } else {
    verify(
      session.status === "complete" &&
        ref(session.subscription) &&
        ref(session.customer),
    );
    const sub = await client.subscriptions.retrieve(ref(session.subscription));
    const item = sub.items.data[0];
    const customer = ref(session.customer);
    verify(
      sub.livemode === false &&
        sub.id === ref(session.subscription) &&
        ref(sub.customer) === customer &&
        sub.metadata?.agenda_order === m.$id &&
        (m.customer === "-" || m.customer === customer) &&
        (m.subscription === "-" || m.subscription === sub.id),
    );
    const ended = ["canceled", "incomplete_expired"].includes(sub.status);
    const valid =
      sub.items.data.length === 1 &&
      !sub.items.has_more &&
      item.quantity === 1 &&
      item.price.unit_amount === m.amount &&
      item.price.currency === m.currency.toLowerCase() &&
      item.price.recurring?.interval === m.interval &&
      item.price.recurring.interval_count === 1;
    const invoice = ref(sub.latest_invoice);
    let state = ended ? "Canceled" : valid ? "Payment pending" : "Review";
    if (valid && invoice) {
      try {
        const r = await invoiceRecord(client, m, sub, invoice);
        records.push(r);
        if (older && older !== invoice)
          records.push(await invoiceRecord(client, m, sub, older));
        if (!ended)
          state =
            r.disputed || r.refunded
              ? "On hold"
              : sub.status === "active" &&
                  !sub.pause_collection &&
                  r.paid === m.amount
                ? "Active"
                : sub.status === "past_due"
                  ? "Past due"
                  : "Payment pending";
      } catch (error) {
        if (!ended || !(error instanceof Failure)) throw error;
      }
    }
    const end = item?.current_period_end;
    patch = {
      customer,
      subscription: sub.id,
      invoice: invoice ?? "-",
      state,
      renew: !ended && !sub.cancel_at_period_end && !sub.cancel_at,
      until: end ? iso(Math.min(end, sub.cancel_at || end) * 1000) : "-",
      ...(ended ? { lockKey: m.$id } : {}),
    };
  }
  await db.transaction(async (t) => {
    if (receipt && (await t.get("events", receipt))) return;
    const latest = await t.get("memberships", m.$id);
    verify(latest.version === m.version);
    if (receipt)
      await t.add("events", receipt, {
        actor: "stripe",
        action: "Verified test webhook",
        subject: m.$id,
      });
    for (const row of records) {
      const id = key("invoice", row.reference),
        old = await t.get("invoices", id);
      if (old) {
        verify(old.member === m.$id);
        await t.patch("invoices", id, row);
      } else await t.add("invoices", id, row);
    }
    await change(t, m, patch, "Billing · " + patch.state);
    if (
      patch.state !== m.state ||
      (patch.invoice && patch.invoice !== m.invoice) ||
      (patch.renew !== undefined && patch.renew !== m.renew)
    )
      await notify(
        t,
        m.account,
        m.$id + "-" + m.version,
        "Billing",
        "Subscription update",
        "Your test subscription status is " +
          patch.state +
          ". Review your invoices and renewal settings.",
        "/account/billing",
      );
  });
  return {};
}
export function billing(
  db,
  c,
  client = c.billing
    ? new Stripe(c.billing.stripeKey, { timeout: 7000, maxNetworkRetries: 1 })
    : null,
  clock = Date.now,
) {
  const enabled = !!(client && c.billing);
  async function webhook(raw, signature) {
    requireBilling(enabled, 503, "Test billing disabled.");
    let e;
    try {
      e = client.webhooks.constructEvent(
        raw,
        signature,
        c.billing.signing,
        300,
      );
    } catch {
      throw new Failure(400, "Invalid signature.");
    }
    requireBilling(
      e.livemode === false && e.id && e.data?.object,
      400,
      "Test events only.",
    );
    const receipt = key("stripe", e.id);
    if (await db.get("events", receipt)) return {};
    const o = e.data.object;
    let id, older;
    if (
      ["checkout.session.completed", "checkout.session.expired"].includes(
        e.type,
      )
    )
      id = o.client_reference_id;
    else if (
      [
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "customer.subscription.paused",
        "customer.subscription.resumed",
      ].includes(e.type)
    )
      id = o.metadata?.agenda_order;
    else if (
      ["invoice.paid", "invoice.payment_failed", "invoice.voided"].includes(
        e.type,
      )
    ) {
      id = invoiceParent(o)?.metadata?.agenda_order;
      older = o.id;
    } else if (
      [
        "charge.refunded",
        "charge.dispute.created",
        "charge.dispute.closed",
      ].includes(e.type)
    ) {
      const [r] = await db.list(
        "invoices",
        { charge: e.type === "charge.refunded" ? o.id : ref(o.charge) },
        1,
      );
      id = r?.member;
      older = r?.reference;
    }
    if (!validId(id)) return {};
    const m = await db.get("memberships", id);
    if (!m) return {};
    return reconcile(db, client, m, receipt, older);
  }
  async function action(a, x) {
    requireBilling(a.verified);
    if (x.action === "configure") return configure(db, a, x);
    requireBilling(enabled, 503, "Checkout is offline.");
    if (x.action === "share")
      return db.transaction(async (t) => {
        await verifiedProfile(t, a);
        return share(t, a, await current(t, a.account), x, clock());
      });
    if (x.action === "checkout")
      return checkout(db, client, c.origin, a, x, clock());
    const m = await current(db, a.account);
    if (x.action === "expire" && m?.state === "Pending") {
      if (m.session === "-") {
        // The checkout URL is only returned after the session ID is committed.
        await db.transaction(async (t) => {
          const latest = await t.get("memberships", m.$id);
          verify(latest.version === m.version && latest.session === "-");
          await change(
            t,
            m,
            { state: "Expired", lockKey: m.$id },
            "Abandoned unlinked checkout",
          );
        });
        return {};
      }
      await client.checkout.sessions.expire(m.session);
      return reconcile(db, client, m);
    }
    if (x.action === "sync" && m) return reconcile(db, client, m);
    if (x.action === "portal") {
      const row =
        m ?? (await db.list("memberships", { account: a.account }, 1))[0];
      requireBilling(row && row.customer !== "-");
      const s = await client.billingPortal.sessions.create({
        customer: row.customer,
        return_url: c.origin + "/account/billing",
      });
      return safeUrl(s.url, "billing.stripe.com");
    }
    throw new Failure(422, "No matching billing action.");
  }
  async function view(a, admin = false) {
    requireBilling(a.verified && (!admin || a.permissions.includes("audit")));
    const plans = await db.list("plans", {}, 10);
    const common = {
      enabled,
      names,
      currencies,
      plans: plans.filter((p) => admin || p.enabled).map(planView),
    };
    if (admin) return { ...common, ...(await revenue(db, clock())) };
    const m = await current(db, a.account);
    const last =
      m ?? (await db.list("memberships", { account: a.account }, 1))[0];
    return {
      ...common,
      ...(enabled ? await licences(db, a.account, m, clock()) : {}),
      portal: !!last && last.customer !== "-",
      invoices: (
        await db.list("invoices", { account: a.account }, 50, "issued")
      ).map(invoiceView),
      membership: m
        ? {
            plan: m.plan,
            state:
              m.state === "Active" && !active(m, clock()) ? "Expired" : m.state,
            amount: m.amount,
            currency: m.currency,
            interval: m.interval,
            until: m.until,
            renew: m.renew,
            revision: m.revision,
            active: enabled && active(m, clock()),
            download: m.download,
          }
        : null,
    };
  }
  async function premium(a, csv = false, query = "") {
    requireBilling(enabled && a.verified);
    return db.transaction(async (t) => {
      await verifiedProfile(t, a);
      return premiumRead(
        t,
        a,
        await current(t, a.account),
        csv,
        query,
        clock(),
        benchmarks,
      );
    });
  }
  return { webhook, action, view, premium };
}
async function revenue(db, now) {
  const totals = new Map(),
    plans = new Map();
  const [members, rows] = await Promise.all([
    db.list("memberships", { state: "Active" }, 2001),
    db.list("invoices", {}, 2001, "issued"),
  ]);
  function groups({ currency, plan }) {
    const result = [];
    for (const [map, id] of [
      [totals, currency],
      [plans, plan + "/" + currency],
    ]) {
      if (!map.has(id))
        map.set(id, {
          currency,
          ...(map === plans ? { plan } : {}),
          active: 0,
          mrr: 0,
          gross: 0,
          refunds: 0,
          disputed: 0,
          month: 0,
        });
      result.push(map.get(id));
    }
    return result;
  }
  for (const m of members.slice(0, 2000))
    if (active(m, now)) {
      for (const g of groups(m)) {
        g.active++;
        if (m.renew) g.mrr += m.amount / (m.interval === "year" ? 12 : 1);
      }
    }
  for (const r of rows.slice(0, 2000)) {
    for (const g of groups(r)) {
      g.gross += r.paid;
      g.refunds += r.refunded;
      if (r.disputed) g.disputed += r.paid - r.refunded;
      if (r.issued.slice(0, 7) === iso(now).slice(0, 7))
        g.month += r.paid - r.refunded;
    }
  }
  return {
    breakdown: [...plans.values()],
    activity: await activity(db, now),
    totals: [...totals.values()],
    partial: members.length > 2000 || rows.length > 2000,
    invoices: rows.slice(0, 50).map(invoiceView),
  };
}
function benchmarks(csv) {
  const year = years.at(-1),
    base = years.at(-6);
  const rows = metrics.flatMap((r, index) => {
    const levels = countries.map((c) => ({
      ...c,
      ...summarize([c.code], index, year, base, 100),
    }));
    return levels.map((c) => {
      const regional = summarize(
        countries.filter((p) => p.region === c.region).map((p) => p.code),
        index,
        year,
        base,
        100,
      );
      return {
        country: c.name,
        region: c.region,
        indicator: r.name,
        level: c.level,
        change: c.change,
        gap: c.gap,
        median: regional.level,
        difference:
          c.level === null || regional.level === null
            ? null
            : c.level - regional.level,
        reporting: regional.count,
        source: r.url,
      };
    });
  });
  if (!csv) return { year, base, rows };
  return Buffer.from(
    [
      [
        "country",
        "region",
        "indicator",
        "level_pct_" + year,
        "change_pp_" + base + "_" + year,
        "gap_pp",
        "regional_median_pct",
        "difference_pp",
        "reporting_members",
        "source",
      ],
      ...rows.map(Object.values),
    ]
      .map((row) =>
        row
          .map((v) =>
            v === null ? "" : '"' + String(v).replaceAll('"', '""') + '"',
          )
          .join(","),
      )
      .join("\r\n") + "\r\n",
  );
}
