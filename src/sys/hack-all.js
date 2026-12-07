/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  while (true) {
    const hackLevel = ns.getHackingLevel();
    const targets = getRootedServers(ns).filter(server =>
      ns.getServerMaxMoney(server) > 0 &&
      ns.getServerRequiredHackingLevel(server) <= hackLevel
    );

    if (targets.length === 0) {
      await ns.sleep(5000);
      continue;
    }

    await Promise.all(targets.map(target => ns.hack(target)));
  }
}

function getRootedServers(ns) {
  const visited = new Set(["home"]);
  const queue = ["home"];
  const rooted = [];

  while (queue.length > 0) {
    const current = queue.shift();
    if (ns.hasRootAccess(current)) rooted.push(current);

    for (const neighbor of ns.scan(current)) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  return rooted;
}
