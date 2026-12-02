/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  const MAX_TARGETS = ns.args[0] || 5;
  const workers = ["/js/actions/weaken.js", "/js/actions/grow.js", "/js/actions/hack.js"];
  // Stocke { end: timestamp, action: "HACK"|"GROW"|"WEAKEN", threads: number }
  const targetStatus = new Map();
  const syncedServers = new Set(["home"]);

  ns.ui.openTail();
  ns.ui.resizeTail(680, 320); // Dimensionne proprement la fenêtre de suivi



  function getRootedServers() {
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
    return Array.from(visited).filter(s => ns.hasRootAccess(s));
  }

  /** @typedef {{ name: string, score: number }} TargetScore */

  /**
   * @param {string[]} rootedServers
   * @returns {string[]}
   */
  function getTopTargets(rootedServers) {
    const myHack = ns.getHackingLevel();
    const maxReqHack = Math.max(1, Math.floor(myHack * 0.6));

    return rootedServers
      .filter(s => ns.getServerMaxMoney(s) > 0 && ns.getServerRequiredHackingLevel(s) <= maxReqHack)
      .map(s => /** @type {TargetScore} */({
        name: s,
        score: ns.getServerMaxMoney(s) / ns.getServerMinSecurityLevel(s)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_TARGETS)
      .map(t => t.name);
  }

  function distributeThreads(script, totalThreadsNeeded, target, ramServers) {
    let threadsRemaining = totalThreadsNeeded;
    let threadsLaunched = 0;

    for (const server of ramServers) {
      if (threadsRemaining <= 0) break;

      const reserve = server === "home" ? 32 : 0;
      const freeRam = ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - reserve;
      const possibleThreads = Math.floor(freeRam / 1.75);

      if (possibleThreads > 0) {
        const threadsToRun = Math.min(possibleThreads, threadsRemaining);
        ns.exec(script, server, threadsToRun, target, Date.now() + Math.random());
        threadsRemaining -= threadsToRun;
        threadsLaunched += threadsToRun;
      }
    }
    return threadsLaunched;
  }

  while (true) {
    const rootedServers = getRootedServers();
    const ramServers = rootedServers.filter(s => ns.getServerMaxRam(s) > 0);
    const topTargets = getTopTargets(rootedServers);
    const now = Date.now();

    for (const server of ramServers) {
      if (!syncedServers.has(server)) {
        await ns.scp(workers, server, "home");
        syncedServers.add(server);
      }
    }

    const totalRam = ramServers.reduce((acc, s) => acc + ns.getServerMaxRam(s), 0);
    const usedRam = ramServers.reduce((acc, s) => acc + ns.getServerUsedRam(s), 0);
    const maxThreadsPerTarget = Math.max(10, Math.floor((totalRam / 1.75) / MAX_TARGETS));

    // Lancement des actions si la cible est libre
    for (const target of topTargets) {
      const status = targetStatus.get(target);
      if (status && status.end > now) continue;

      const moneyThresh = ns.getServerMaxMoney(target) * 0.85;
      const securityThresh = ns.getServerMinSecurityLevel(target) + 2;

      if (ns.getServerSecurityLevel(target) > securityThresh) {
        const duration = ns.getWeakenTime(target);
        const launched = distributeThreads("/js/actions/weaken.js", maxThreadsPerTarget, target, ramServers);
        targetStatus.set(target, { end: now + duration + 200, action: "WEAKEN", threads: launched });

      } else if (ns.getServerMoneyAvailable(target) < moneyThresh) {
        const duration = ns.getGrowTime(target);
        const launched = distributeThreads("/js/actions/grow.js", maxThreadsPerTarget, target, ramServers);
        targetStatus.set(target, { end: now + duration + 200, action: "GROW  ", threads: launched });

      } else {
        const hackPercent = ns.hackAnalyze(target);
        const idealHackThreads = Math.max(1, Math.floor(0.25 / hackPercent));
        const threadsToUse = Math.min(maxThreadsPerTarget, idealHackThreads);
        const duration = ns.getHackTime(target);
        const launched = distributeThreads("/js/actions/hack.js", threadsToUse, target, ramServers);
        targetStatus.set(target, { end: now + duration + 200, action: "HACK  ", threads: launched });
      }
    }

    // --- AFFICHAGE DU TABLEAU DE BORD ---
    ns.clearLog();
    const ramPercent = ((usedRam / totalRam) * 100).toFixed(1);
    ns.print(`📊 RÉSEAU : ${ns.format.ram(usedRam)} / ${ns.format.ram(totalRam)} (${ramPercent}%) | Hack Niv: ${ns.getHackingLevel()}`);
    ns.print("----------------------------------------------------------------------");
    ns.print("CIBLE            | ACTION (Threads) | ARGENT         | SÉCU    | FIN");
    ns.print("----------------------------------------------------------------------");

    for (const target of topTargets) {
      const status = targetStatus.get(target) || { action: "WAIT  ", threads: 0, end: now };
      const curMoney = ns.getServerMoneyAvailable(target);
      const maxMoney = ns.getServerMaxMoney(target);
      const moneyPct = ((curMoney / maxMoney) * 100).toFixed(0).padStart(3, " ");

      const curSec = ns.getServerSecurityLevel(target).toFixed(1);
      const minSec = ns.getServerMinSecurityLevel(target).toFixed(0);

      const timeLeft = Math.max(0, Math.ceil((status.end - Date.now()) / 1000));
      const timeStr = `${timeLeft}s`.padStart(4, " ");

      const nameCol = target.padEnd(16, " ");
      const actCol = `${status.action} (${String(status.threads).padStart(4, " ")})`.padEnd(16, " ");
      const monCol = `${moneyPct}% ($${ns.format.number(maxMoney, 1)})`.padEnd(14, " ");
      const secCol = `${curSec}/${minSec}`.padEnd(7, " ");

      ns.print(`${nameCol} | ${actCol} | ${monCol} | ${secCol} | ${timeStr}`);
    }

    await ns.sleep(1000);
  }
}
