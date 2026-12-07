/** @param {NS} ns */
export async function main(ns) {
  const action = String(ns.args[0] ?? "");
  const target = String(ns.args[1] ?? "");
  const delay = Number(ns.args[2] ?? 0);
  const influenceStock = ns.args[3] === true;

  if (!target || !["hack", "grow", "weaken"].includes(action)) {
    ns.tprint("ERREUR : usage interne invalide du worker market-action.");
    return;
  }
  if (!Number.isFinite(delay) || delay < 0) {
    ns.tprint("ERREUR : délai invalide du worker market-action.");
    return;
  }

  if (delay > 0) await ns.sleep(delay);
  if (action === "hack") {
    await ns.hack(target, { stock: influenceStock });
  } else if (action === "grow") {
    await ns.grow(target, { stock: influenceStock });
  } else {
    await ns.weaken(target);
  }
}
