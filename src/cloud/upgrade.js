/** @param {NS} ns */
export async function main(ns) {
  const nodes = ns.cloud.getServerNames();

  let ram = ns.getServerMaxRam(nodes[0])*2;

  if (ns.args[0] == 'confirm') {
    for (let node of nodes) {

      if (ns.cloud.upgradeServer(node, ram)) {
        ns.tprint(`${node} upgraded to ${ns.format.number(ram)}GB`);
      } else {
        ns.tprint(`${node}  error!`);
      }
    }
    return true;
  }



  let costs = ns.cloud.getServerUpgradeCost(nodes[0], ram)
  
  costs = costs < 0 ? 0 : costs;
  ns.tprint(`\nUpgrade to ${ram}GB: ${ns.format.number(costs)}€\n`);
  ns.tprint(`\nTotal costs (${nodes.length}): ${ns.format.number(costs * nodes.length)}€\n`);
}