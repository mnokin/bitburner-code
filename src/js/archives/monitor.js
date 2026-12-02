/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.ui.openTail();

  ns.ui.resizeTail(600, 110);

  const target = ns.args[0] ?? "n00dles";

  const line = "Target: %s\n"
    + "Money (available/max/pct) : %s / %s / %s\n"
    + "Security (min/current/base) : %s / %s /%s\n";

  // @ignore-infinite
  while (true) {
    let data = probe(ns, target);
    let str = ns.vsprintf(line, data);

    ns.print(str);
    await ns.sleep(10 * 1000);
  }
}

function probe(ns, target) {
  return [
    target,
    ns.format.number(Math.floor(ns.getServerMoneyAvailable(target))),
    ns.format.number(ns.getServerMaxMoney(target)),
    ns.format.percent(Math.floor(ns.getServerMoneyAvailable(target)) / ns.getServerMaxMoney(target)),
    ns.getServerMinSecurityLevel(target),
    ns.format.number(ns.getServerSecurityLevel(target)),
    ns.getServerBaseSecurityLevel(target)
  ];
}