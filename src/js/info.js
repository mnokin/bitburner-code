/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.ui.openTail();

  ns.ui.resizeTail(600, 80);

  const target = ns.args[0]?.toString() ?? "joesguns";
  let vmoney = [
    ns.format.number(Math.floor(ns.getServerMoneyAvailable(target))),
    ns.format.number(ns.getServerMaxMoney(target)),
    ns.format.percent(Math.floor(ns.getServerMoneyAvailable(target)) / ns.getServerMaxMoney(target))
  ];

  let vsecurity = [
    ns.getServerMinSecurityLevel(target),
    ns.format.number(ns.getServerSecurityLevel(target)),
    ns.getServerBaseSecurityLevel(target),
  ]

  let str = "";

  str += ns.vsprintf(`Money (available/max/pct) : %s / %s / %s\n`, vmoney);
  str += ns.vsprintf(`Security (min/current/base) : %s / %s /%s\n`, vsecurity);

  ns.print(str);
}
