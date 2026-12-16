import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { digest, text } from "./assessment.mjs";
import directory from "../src/portfolio.json" with { type: "json" };
import { countries } from "./connectors.mjs";
const derive = promisify(scrypt);
const roles = ["Member", "Researcher", "Editor", "Auditor", "Administrator"];
const languages = ["English", "French", "Swahili", "Arabic", "Portuguese"];
const actions = {
  Member: [],
  Researcher: ["research"],
  Editor: ["review"],
  Auditor: ["audit"],
  Administrator: ["research", "review", "audit", "manage", "workspace"],
};
const age = 8 * 60 * 60 * 1000;
const nonce = () => randomBytes(32).toString("hex");
function requireThat(ok, message = "Access denied.", status = 403) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function clean(v, min = 2, max = 80) {
  try {
    return text(v, min, max);
  } catch {
    requireThat(false, "Check length and remove private contact details.", 422);
  }
}
function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    disabled: !!u.disabled,
    removal: !!u.removal,
  };
}
function validatePassword(p) {
  requireThat(
    typeof p === "string" && p.trim().length >= 12 && p.length <= 128,
    "Use 12 to 128 characters.",
    422,
  );
}
const hash = (p, salt) =>
  derive(p, salt, 64, { N: 32768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 });
export function portalService({ db, tx, now = Date.now }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,role TEXT,salt TEXT,verifier BLOB,disabled INTEGER DEFAULT 0,removal INTEGER DEFAULT 0,locale TEXT DEFAULT 'English',country TEXT DEFAULT '',updates INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS bookmarks(account TEXT,org TEXT,PRIMARY KEY(account,org));
 CREATE TABLE IF NOT EXISTS profile_requests(id TEXT PRIMARY KEY,account TEXT,org TEXT,kind TEXT,body TEXT,at INTEGER,state TEXT,reviewer TEXT,reason TEXT,decided INTEGER);
 CREATE TABLE IF NOT EXISTS access_events(at INTEGER,actor TEXT,action TEXT,subject TEXT);
 CREATE TABLE IF NOT EXISTS owner_setup(id INTEGER PRIMARY KEY,hash TEXT);
 `);
  const one = (sql, ...a) => db.prepare(sql).get(...a),
    many = (sql, ...a) => db.prepare(sql).all(...a),
    run = (sql, ...a) => db.prepare(sql).run(...a);
  const event = (actor, action, subject = "") =>
    run(
      "INSERT INTO access_events VALUES (?,?,?,?)",
      now(),
      actor,
      action,
      subject,
    );
  const initialized = () =>
    !!one("SELECT 1 FROM accounts WHERE role='Administrator'");
  function initialize(code) {
    requireThat(typeof code === "string" && code.length >= 32);
    if (!initialized())
      run("INSERT OR IGNORE INTO owner_setup VALUES (1,?)", digest(code));
  }
  const user = (token) =>
    token &&
    one(
      "SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE s.token=? AND s.expires>? AND a.disabled=0",
      digest(token),
      now(),
    );
  const can = (u, k) => u && actions[u.role].includes(k);
  const admin = (token) => can(user(token), "workspace");
  const owns = (account, org) =>
    one(
      "SELECT id FROM profile_requests WHERE account=? AND org=? AND kind='Claim' AND state='Approved'",
      account,
      org,
    );
  const updates = () =>
    many(
      "SELECT org,body,decided FROM profile_requests WHERE kind='Profile' AND state='Approved' ORDER BY decided,rowid",
    );
  function site(token) {
    const u = user(token);
    return {
      setup: !initialized(),
      languages,
      updates: updates(),
      me: u
        ? {
            ...publicUser(u),
            locale: u.locale,
            country: u.country,
            updates: !!u.updates,
            permissions: actions[u.role],
            saved: many("SELECT org FROM bookmarks WHERE account=?", u.id).map(
              (b) => b.org,
            ),
            requests: many(
              "SELECT id,org,kind,body,at,state,reason,decided FROM profile_requests WHERE account=? ORDER BY rowid DESC",
              u.id,
            ),
          }
        : null,
    };
  }
  function dashboard(token, store) {
    const u = user(token);
    requireThat(u, "Sign in to continue.", 401);
    requireThat(actions[u.role].length);
    const graph = store.intelligence.view(),
      missions = store.all();
    const summary = {
      missions: missions.length,
      projects: graph.projects.length,
      profiles: directory.entries.length,
      reviewed: graph.institutions.filter(
        (i) => i.status === "Identity reviewed",
      ).length,
      backlog: missions.filter((m) =>
        ["Review required", "Partial", "Inconclusive"].includes(m.status),
      ).length,
      sourceCount: graph.sources.length,
      allowed: graph.sources.filter((s) => s.status === "Allowed").length,
      failures: graph.failures,
      ...store.capabilities(),
    };
    return {
      summary,
      users: can(u, "manage")
        ? many("SELECT * FROM accounts ORDER BY rowid").map(publicUser)
        : [],
      roles,
      queue: can(u, "review")
        ? many(
            "SELECT r.*,a.name FROM profile_requests r JOIN accounts a ON r.account=a.id WHERE (r.state='Pending' OR (r.kind IN ('Claim','Profile') AND r.state='Approved')) AND a.disabled=0 ORDER BY r.rowid",
          )
        : [],
      events: can(u, "audit")
        ? many("SELECT * FROM access_events ORDER BY rowid DESC LIMIT 100")
        : [],
      missions: can(u, "research")
        ? missions.map(({ id, objective, status, created }) => ({
            id,
            objective,
            status,
            created,
          }))
        : [],
    };
  }
  const attempts = new Map();
  function throttle(key) {
    const at = now();
    for (const [k, v] of attempts) if (v.until <= at) attempts.delete(k);
    const v = attempts.get(key) ?? { count: 0, until: at + 60000 };
    attempts.set(key, v);
    requireThat(++v.count <= 8, "Please wait one minute before retrying.", 429);
  }
  function issue(id) {
    const token = nonce();
    run("DELETE FROM sessions WHERE expires<=?", now());
    run("INSERT INTO sessions VALUES (?,?,?)", digest(token), id, now() + age);
    event(id, "Signed in");
    return { token };
  }
  async function account(token, x) {
    const { op } = x;
    if (op === "register" || op === "login") {
      const email =
        typeof x.email === "string" ? x.email.toLowerCase().trim() : "";
      requireThat(
        email.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        "Enter a valid test email.",
        422,
      );
      throttle(email);
      throttle("*" + op);
      validatePassword(x.password);
      const existing = one("SELECT * FROM accounts WHERE email=?", email);
      const salt = op === "login" && existing ? existing.salt : nonce();
      const verifier = await hash(x.password, salt);
      return tx(() => {
        if (op === "login") {
          requireThat(
            existing &&
              !existing.disabled &&
              timingSafeEqual(existing.verifier, verifier) &&
              one(
                "SELECT id FROM accounts WHERE id=? AND disabled=0 AND salt=?",
                existing.id,
                salt,
              ),
            "Invalid credentials or inactive account.",
            401,
          );
          return issue(existing.id);
        }
        requireThat(x.consent === true, "Consent is required.", 422);
        requireThat(
          !one("SELECT id FROM accounts WHERE email=?", email),
          "Registration unavailable for this address.",
          409,
        );
        let role = "Member";
        if (x.code) {
          const setup = one("SELECT hash FROM owner_setup WHERE id=1");
          requireThat(
            !initialized() &&
              setup &&
              typeof x.code === "string" &&
              digest(x.code.trim()) === setup.hash,
            "Invalid or used setup code.",
          );
          run("DELETE FROM owner_setup");
          role = "Administrator";
        }
        const id = randomUUID();
        run(
          "INSERT INTO accounts(id,email,name,role,salt,verifier) VALUES(?,?,?,?,?,?)",
          id,
          email,
          clean(x.name, 2, 60),
          role,
          salt,
          verifier,
        );
        event(id, "Registered " + role);
        return issue(id);
      });
    }
    if (op === "logout") {
      run("DELETE FROM sessions WHERE token=?", digest(token || ""));
      return { token: "" };
    }
    const u = user(token);
    requireThat(u, "Sign in to continue.", 401);
    if (op === "password") {
      throttle(u.email);
      validatePassword(x.password);
      validatePassword(x.current);
      requireThat(
        timingSafeEqual(u.verifier, await hash(x.current, u.salt)),
        "Current password incorrect.",
      );
      const salt = nonce(),
        verifier = await hash(x.password, salt);
      return tx(() => {
        requireThat(user(token)?.salt === u.salt);
        run(
          "UPDATE accounts SET salt=?,verifier=? WHERE id=?",
          salt,
          verifier,
          u.id,
        );
        run("DELETE FROM sessions WHERE account=?", u.id);
        event(u.id, "Changed password");
        return issue(u.id);
      });
    }
    return tx(() => {
      const { org, id } = x;
      const validOrg = directory.entries.some((o) => o.id === org);
      if (op === "preferences") {
        requireThat(
          languages.includes(x.locale) &&
            (x.country === "" || countries.some((c) => c[0] === x.country)),
        );
        run(
          "UPDATE accounts SET name=?,locale=?,country=?,updates=? WHERE id=?",
          clean(x.name, 2, 60),
          x.locale,
          x.country,
          +!!x.updates,
          u.id,
        );
      } else if (op === "save") {
        requireThat(validOrg);
        if (x.saved === true)
          run("INSERT OR IGNORE INTO bookmarks VALUES (?,?)", u.id, org);
        else run("DELETE FROM bookmarks WHERE account=? AND org=?", u.id, org);
        return {};
      } else if (op === "removal") {
        run("UPDATE accounts SET removal=? WHERE id=?", +!!x.request, u.id);
      } else if (op === "claim" || op === "profile" || op === "correction") {
        requireThat(validOrg);
        const kind = {
          claim: "Claim",
          profile: "Profile",
          correction: "Correction",
        }[op];
        if (op === "profile")
          requireThat(owns(u.id, org), "An approved claim is required.");
        if (op === "claim")
          requireThat(!owns(u.id, org), "Already represented.");
        requireThat(
          !one(
            "SELECT id FROM profile_requests WHERE account=? AND org=? AND kind=? AND state='Pending'",
            u.id,
            org,
            kind,
          ),
          "A request is already pending.",
          409,
        );
        run(
          "INSERT INTO profile_requests(id,account,org,kind,body,at,state) VALUES(?,?,?,?,?,?,'Pending')",
          randomUUID(),
          u.id,
          org,
          kind,
          clean(x.body, 12, 800),
          now(),
        );
      } else if (op === "withdraw") {
        requireThat(
          run(
            "UPDATE profile_requests SET state='Withdrawn',decided=? WHERE account=? AND id=? AND state='Pending'",
            now(),
            u.id,
            id,
          ).changes === 1,
        );
        event(u.id, "Withdrew request", id);
        return {};
      } else if (op === "decide") {
        requireThat(can(u, "review"));
        requireThat(x.consent === true, "Confirm independence before review.");
        const request = one(
          "SELECT r.* FROM profile_requests r JOIN accounts a ON a.id=r.account WHERE r.id=? AND a.disabled=0",
          id,
        );
        requireThat(
          request && request.account !== u.id && !owns(u.id, request.org),
          "Independent review required.",
        );
        requireThat(
          request.state === "Pending"
            ? ["Approved", "Rejected"].includes(x.state)
            : request.state === "Approved" &&
                ["Claim", "Profile"].includes(request.kind) &&
                x.state === "Revoked",
        );
        if (request.kind === "Profile" && x.state === "Approved")
          requireThat(owns(request.account, request.org));
        run(
          "UPDATE profile_requests SET state=?,reviewer=?,reason=?,decided=? WHERE id=?",
          x.state,
          u.id,
          clean(x.reason, 8, 400),
          now(),
          id,
        );
        if (request.kind === "Claim" && x.state === "Revoked")
          run(
            "UPDATE profile_requests SET state='Rejected',reviewer=?,reason='Representation revoked',decided=? WHERE account=? AND org=? AND kind='Profile' AND state='Pending'",
            u.id,
            now(),
            request.account,
            request.org,
          );
        event(u.id, request.kind + " " + x.state, id);
        return {};
      } else if (op === "role" || op === "disable") {
        requireThat(
          can(u, "manage") &&
            id !== u.id &&
            one("SELECT id FROM accounts WHERE id=?", id),
        );
        if (op === "role") {
          requireThat(roles.includes(x.role));
          run("UPDATE accounts SET role=? WHERE id=?", x.role, id);
        } else {
          requireThat(typeof x.disabled === "boolean");
          run("UPDATE accounts SET disabled=? WHERE id=?", +x.disabled, id);
        }
        run("DELETE FROM sessions WHERE account=?", id);
        event(
          u.id,
          op === "role"
            ? "Assigned " + x.role
            : x.disabled
              ? "Suspended"
              : "Restored",
          id,
        );
        return {};
      } else requireThat(false, "Unknown account action.", 422);
      event(u.id, op, validOrg ? org : "");
      return {};
    });
  }
  return {
    initialized,
    initialize,
    admin,
    site,
    dashboard,
    account,
    canResearch: (token) => can(user(token), "research"),
  };
}
