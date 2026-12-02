/** @param {NS} ns */
export async function main(ns) {
  const target = ns.args[0] ?? "joesguns";

  return [
    ns.format.number(Math.floor(ns.getServerMoneyAvailable(target))),
    ns.format.number(ns.getServerMaxMoney(target)),
    ns.format.percent(Math.floor(ns.getServerMoneyAvailable(target)) / ns.getServerMaxMoney(target)),
    ns.getServerMinSecurityLevel(target),
    ns.format.number(ns.getServerSecurityLevel(target)),
    ns.getServerBaseSecurityLevel(target)
  ];
}