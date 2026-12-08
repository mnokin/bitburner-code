/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  // Liste des serveurs spéciaux qui débloquent des factions via Backdoor
  const factionServers = new Set(["CSEC", "avmnite-02h", "I.I.I.I", "run4theh111z", "The-Cave"]);
  const notifiedBackdoors = new Set();

  const portOpeners = [
    { file: "BruteSSH.exe", fn: ns.brutessh },
    { file: "FTPCrack.exe", fn: ns.ftpcrack },
    { file: "relaySMTP.exe", fn: ns.relaysmtp },
    { file: "HTTPWorm.exe", fn: ns.httpworm },
    { file: "SQLInject.exe", fn: ns.sqlinject },
  ].filter(o => ns.fileExists(o.file, "home"));

  const visited = new Set(["home"]);
  const queue = ["home"];
  const purchased = new Set(ns.cloud.getServerNames());

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) continue;

    for (const neighbor of ns.scan(current)) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }

    if (current === "home" || purchased.has(current)) continue;

    // 1. Gain automatique de l'accès Root
    if (!ns.hasRootAccess(current)) {
      const reqPorts = ns.getServerNumPortsRequired(current);
      if (portOpeners.length >= reqPorts) {
        for (const opener of portOpeners) {
          opener.fn(current);
        }
        ns.nuke(current);
        ns.tprint(`🔓 [Root obtenu] ${current}`);
      }
    }

    // 2. Alerte avec chemin copier-coller pour les serveurs de Factions
    if (
      factionServers.has(current) &&
      ns.hasRootAccess(current) &&
      !ns.getServer(current).backdoorInstalled &&
      ns.getHackingLevel() >= ns.getServerRequiredHackingLevel(current) &&
      !notifiedBackdoors.has(current)
    ) {
      const path = findPath(ns, "home", current);
      // Construit la commande exacte à coller dans le terminal (ex: connect n00dles; connect CSEC; backdoor)
      const connectCmd = path.slice(1).map(s => `connect ${s}`).join("; ") + "; backdoor";
      ns.tprint(`🚪 [Faction prête : ${current}] Colle ceci dans ton terminal :`);
      ns.tprint(`   ${connectCmd}`);
      notifiedBackdoors.add(current);
    }
  }


}

/** @param {NS} ns @param {string} start @param {string} target @returns {string[]} */
function findPath(ns, start, target) {
  /** @type {string[][]} */
  const queue = [[start]];
  const visited = new Set([start]);
  while (queue.length > 0) {
    const path = queue.shift();
    if (path === undefined) continue;

    const node = path[path.length - 1];
    if (node === target) return path;
    for (const neighbor of ns.scan(node)) {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([...path, neighbor]);
      }
    }
  }
  return [];
}
