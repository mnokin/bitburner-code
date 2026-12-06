/** @param {NS} ns */
export async function main(ns) {

  ns.run("/sys/cloud.js");
  ns.run("/sys/contracts.js");
  ns.run("/js/mcp.js");

}
