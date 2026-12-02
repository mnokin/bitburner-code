/** @param {NS} ns */
export async function main(ns) {

  ns.tprint(ns.cloud.getServerLimit());
  ns.tprint(ns.cloud.getRamLimit());
  ns.tprint(ns.cloud.getServerNames(true));



}