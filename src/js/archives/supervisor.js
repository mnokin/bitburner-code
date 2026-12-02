/** @param {NS} ns */
export async function main(ns) {

  const target = ns.args[0] || "phantasy";
  const workers = ["/js/weaken.js", "/js/grow.js", "/js/hack.js"];
  const moneyThresh = ns.getServerMaxMoney(target) * 0.85;
  const securityThresh = ns.getServerMinSecurityLevel(target) + 2;

  // Fonction pour récupérer tous les serveurs avec accès root (home + cloud + réseau)
  function getAllServers() {
    const visited = new Set(["home"]);
    const queue = ["home"];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const neighbor of ns.scan(current)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    return Array.from(visited).filter(s => ns.hasRootAccess(s) && ns.getServerMaxRam(s) > 0);
  }

  // Fonction pour répartir X threads d'un script sur l'ensemble du cloud
  async function distributeThreads(script, totalThreadsNeeded) {
    let threadsRemaining = totalThreadsNeeded;
    const servers = getAllServers();

    for (const server of servers) {
      if (threadsRemaining <= 0) break;

      // Copie les micro-scripts sur le node s'ils n'y sont pas
      if (server !== "home") {
        await ns.scp(workers, server, "home");
      }

      // Garde 20 Go de marge sur home pour que tu puisses travailler
      const reserve = server === "home" ? 16 : 0;
      const freeRam = ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - reserve;
      const possibleThreads = Math.floor(freeRam / 1.75);

      if (possibleThreads > 0) {
        const threadsToRun = Math.min(possibleThreads, threadsRemaining);
        ns.exec(script, server, threadsToRun, target);
        threadsRemaining -= threadsToRun;
      }
    }
  }

  // Boucle principale de contrôle
  while (true) {
    if (ns.getServerSecurityLevel(target) > securityThresh) {
      await distributeThreads("/js/weaken.js", 999999); // Utilise toute la RAM du cloud
      await ns.sleep(ns.getWeakenTime(target) + 200);
    } else if (ns.getServerMoneyAvailable(target) < moneyThresh) {
      await distributeThreads("/js/grow.js", 999999); // Utilise toute la RAM du cloud
      await ns.sleep(ns.getGrowTime(target) + 200);
    } else {
      // Calcule le nombre exact de threads pour voler ~25% du serveur
      const hackPercent = ns.hackAnalyze(target);
      const idealHackThreads = Math.max(1, Math.floor(0.25 / hackPercent));

      await distributeThreads("/js/hack.js", idealHackThreads);
      await ns.sleep(ns.getHackTime(target) + 200);
    }
  }
}