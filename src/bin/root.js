/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  // Liste des serveurs spéciaux qui débloquent des factions via Backdoor
  const factionServers = new Set(["CSEC", "avmnite-02h", "I.I.I.I", "run4theh111z", "The-Cave"]);
  const resetInfo = ns.getResetInfo();
  const hasSingularity = resetInfo.currentNode === 4 || (resetInfo.ownedSF.get(4) ?? 0) > 0;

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

    // 2. Installer automatiquement les backdoors des serveurs de Factions
    if (
      factionServers.has(current) &&
      ns.hasRootAccess(current) &&
      !ns.getServer(current).backdoorInstalled &&
      ns.getHackingLevel() >= ns.getServerRequiredHackingLevel(current)
    ) {
      const path = findPath(ns, "home", current);
      const connectCmd = path.slice(1).map(s => `connect ${s}`).join("; ") + "; backdoor";

      if (!hasSingularity) {
        ns.tprint(`🚪 [Faction prête : ${current}] Backdoor non installée : Singularity nécessite BN4 ou SF4.`);
        ns.tprint(`   ${connectCmd}`);
        continue;
      }


      if (ns.singularity.isBusy()) {
        const work = ns.singularity.getCurrentWork();
        if (!ns.singularity.stopAction()) {
          ns.tprint(`⏳ [Faction prête : ${current}] Backdoor non installée : impossible d'interrompre l'action en cours.`);
          ns.tprint(`   ${connectCmd}`);
          continue;
        }
        ns.tprint(`⏸️ Action ${work?.type ?? "inconnue"} interrompue pour installer la backdoor sur ${current}.`);
      }

      if (!connectTo(ns, current)) {
        ns.tprint(`❌ [Backdoor échouée : ${current}] Impossible de s'y connecter via Singularity.`);
        if (!connectTo(ns, "home")) {
          ns.tprint(`⚠️ Impossible de revenir à home après le traitement de ${current}.`);
        }
        continue;
      }

      try {
        await ns.singularity.installBackdoor();
        ns.tprint(`🚪 [Backdoor installée] ${current}`);
      } catch (error) {
        ns.tprint(`❌ [Backdoor échouée : ${current}] ${String(error)}`);
        ns.tprint(`   Commande manuelle : ${connectCmd}`);
      } finally {
        if (!connectTo(ns, "home")) {
          ns.tprint(`⚠️ Impossible de revenir à home après le traitement de ${current}.`);
        }
      }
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

/** @param {NS} ns @param {string} target @returns {boolean} */
function connectTo(ns, target) {
  const current = ns.singularity.getCurrentServer();
  const path = findPath(ns, current, target);
  if (path.length === 0) return false;

  for (const host of path.slice(1)) {
    if (!ns.singularity.connect(host)) return false;
  }
  return true;
}
