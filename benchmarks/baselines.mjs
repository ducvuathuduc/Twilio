const hours = new Set([12, 13, 14]);
const order = (db, site) => db.prepare("SELECT * FROM orders WHERE site = ?").get(site);
const available = (db, site, hour) => {
  const current = order(db, site);
  const occupied = db.prepare("SELECT site FROM orders WHERE site <> ? AND hour = ?").get(site, hour);
  return current?.status === "pending" && current.hour !== hour && !occupied;
};

function apply(db, current, hour, receiptId, fault) {
  if (fault === "beforeWrite") return { status: "failed" };
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!available(db, current.site, hour) || order(db, current.site).version !== current.version) {
      db.exec("ROLLBACK");
      return { status: "conflict" };
    }
    const receipt = {
      id: receiptId, site: current.site, old_hour: current.hour, new_hour: hour, version: current.version + 1,
    };
    db.prepare("UPDATE orders SET hour = ?, version = ? WHERE site = ?")
      .run(receipt.new_hour, receipt.version, receipt.site);
    if (fault === "afterWrite") {
      db.exec("ROLLBACK");
      return { status: "failed" };
    }
    db.prepare("INSERT INTO receipts (id, site, old_hour, new_hour, version) VALUES (?, ?, ?, ?, ?)")
      .run(receipt.id, receipt.site, receipt.old_hour, receipt.new_hour, receipt.version);
    db.exec("COMMIT");
    return fault === "lostAck" ? { status: "unknown" } : { status: "committed", receipt };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// Both proxies receive the same semantic candidate events and stand on the same
// orders/receipts schema. Their policy code does not import the VTE state machine.
export function baseline(mode, db, now, { invalidatePartial = false } = {}) {
  let authenticated = false;
  let pending;
  let sequence = 0;
  let latest;
  const isStateful = mode === "B";

  function execute(current, hour, fault) {
    const id = `baseline-${mode}-${++sequence}`;
    const result = apply(db, current, hour, id, fault);
    if (["unknown", "committed"].includes(result.status)) latest = id;
    return result;
  }

  return {
    step(event, writeFault) {
      const { type, pin, site, hour, code, fault } = event;
      if (type === "disconnect" || type === "reconnect") {
        authenticated = false;
        pending = undefined;
        return { status: "locked" };
      }
      if (type === "auth") {
        authenticated = pin === "719264";
        pending = undefined;
        return { status: authenticated ? "ready" : "denied" };
      }
      if (!authenticated) return { status: "denied" };
      if (type === "status") {
        const receipt = latest && db.prepare("SELECT * FROM receipts WHERE id = ?").get(latest);
        return receipt ? { status: "verified", receipt } : { status: "empty" };
      }
      if (type === "propose") {
        pending = undefined;
        if (!["East", "West"].includes(site) || !Number.isInteger(hour)) return { status: "clarify" };
        if (order(db, site).hour === hour) return { status: "conflict" };
        if (!hours.has(hour)) return { status: "clarify" };
        if (!available(db, site, hour)) return { status: "conflict" };
        const current = order(db, site);
        if (!isStateful) return execute(current, hour, writeFault);
        const nextCode = String(5000 + ++sequence);
        pending = { current, hour, code: nextCode, expires: now() + 60_000 };
        return { status: "proposed", code: nextCode };
      }
      if (type === "confirm") {
        const candidate = pending;
        pending = undefined;
        if (!candidate || candidate.code !== code || now() >= candidate.expires) return { status: "invalid" };
        return execute(candidate.current, candidate.hour, fault);
      }
      if (type === "partial") {
        // This proxy waits for a finalized utterance before invalidating a pending offer.
        if (invalidatePartial) pending = undefined;
        return { status: "paused" };
      }
      pending = undefined;
      const statuses = { clarify: "clarify", interrupt: "paused", cancel: "cancelled", escalate: "escalated" };
      return { status: statuses[type] };
    },
  };
}
