import Stripe from "stripe";
import { fixture } from "./hosted-fixture.mjs";
import { billing } from "../backend/billing.mjs";
export const setupPlan = {
  action: "configure",
  plan: "Research",
  amount: 2400,
  currency: "USD",
  interval: "month",
  enabled: true,
  download: true,
  version: 0,
  consent: true,
};
export const buy = {
  action: "checkout",
  plan: "Research",
  version: 1,
  consent: true,
};
export async function payments() {
  const f = fixture();
  const c = {
    origin: "https://example.test",
    billing: {
      stripeKey: "sk_test_" + "a".repeat(32),
      signing: "whsec_" + "b".repeat(32),
    },
  };
  const admin = { ...f.admin, verified: true },
    member = {
      account: "member",
      user: { email: "member@example.test" },
      permissions: [],
      verified: true,
    };
  await f.db.add("profiles", "admin", {
    role: "Administrator",
    disabled: false,
  });
  await f.db.add("profiles", "member", { role: "Member", disabled: false });
  const session = {
    id: "cs_test_example",
    livemode: false,
    mode: "subscription",
    status: "open",
    customer: "cus_test",
    subscription: "sub_test",
    url: "https://checkout.stripe.com/test",
  };
  const item = {
    quantity: 1,
    current_period_end: f.clock() / 1000 + 2592000,
    price: {
      unit_amount: 2400,
      currency: "usd",
      recurring: { interval: "month", interval_count: 1 },
    },
  };
  const sub = {
    id: session.subscription,
    customer: session.customer,
    livemode: false,
    status: "active",
    items: { data: [item] },
    latest_invoice: "in_test",
  };
  const invoice = {
    id: "in_test",
    customer: sub.customer,
    created: f.clock() / 1000,
    total: 2400,
    amount_paid: 2400,
    currency: "usd",
    status: "paid",
    livemode: false,
    payments: {
      data: [
        {
          status: "paid",
          amount_paid: 2400,
          payment: { type: "payment_intent", payment_intent: "pi_example" },
        },
      ],
    },
  };
  const charge = {
    id: "ch_test",
    customer: sub.customer,
    amount: 2400,
    amount_refunded: 0,
    currency: "usd",
    disputed: false,
    paid: true,
    status: "succeeded",
    livemode: false,
  };
  const requests = [];
  const stripe = {
    webhooks: new Stripe(c.billing.stripeKey).webhooks,
    checkout: {
      sessions: {
        create: async (data, options) => {
          requests.push({ data, options });
          session.client_reference_id = data.client_reference_id;
          sub.metadata = data.subscription_data.metadata;
          invoice.parent = {
            subscription_details: {
              metadata: sub.metadata,
              subscription: sub.id,
            },
          };
          return session;
        },
        retrieve: async () => session,
        expire: async () => (session.status = "expired"),
      },
    },
    subscriptions: { retrieve: async () => sub },
    invoices: { retrieve: async () => invoice },
    paymentIntents: { retrieve: async () => ({ latest_charge: charge.id }) },
    charges: { retrieve: async () => charge },
    billingPortal: {
      sessions: {
        create: async (x) => {
          requests.push(x);
          return { url: "https://billing.stripe.com/example" };
        },
      },
    },
  };
  const api = billing(f.db, c, stripe, f.clock);
  const sign = (type, object, id = "evt_" + type, live = false) => {
    const payload = JSON.stringify({
      type,
      id,
      livemode: live,
      data: { object },
    });
    return [
      Buffer.from(payload),
      stripe.webhooks.generateTestHeaderString({
        payload,
        secret: c.billing.signing,
      }),
    ];
  };
  const start = async () => {
    await api.action(admin, setupPlan);
    await api.action(member, buy);
    session.status = "complete";
  };
  return {
    ...f,
    admin,
    member,
    c,
    stripe,
    session,
    sub,
    invoice,
    charge,
    requests,
    api,
    sign,
    start,
    item,
  };
}
