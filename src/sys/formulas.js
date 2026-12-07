/** @param {NS} ns */
export async function main(ns) {
  const pid = ns.run("/sys/hwgw.js", 1, ...ns.args);
  if (pid === 0) ns.tprint("Impossible de démarrer le batcher HWGW unifié.");
}
