/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  const MAX_TARGETS = ns.args[0] || 5;
  const workers = ["/js/hwgw/weaken.js", "/js/hwgw/grow.js", "/js/hwgw/hack.js"];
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
    // On peut monter à 0.75 ou 0.80 si on intègre le temps dans le score
    const maxReqHack = Math.max(1, Math.floor(myHack * 0.75));

    return rootedServers
      .filter(s => ns.getServerMaxMoney(s) > 0 && ns.getServerRequiredHackingLevel(s) <= maxReqHack)
      .map(s => {
        const maxMoney = ns.getServerMaxMoney(s);
        const minSec = ns.getServerMinSecurityLevel(s);
        const weakenTime = ns.getWeakenTime(s);
        const hackChance = ns.hackAnalyzeChance(s);

        // Score = (Argent max / Sécurité min) * Chance de succès / Temps de Weaken
        const score = ((maxMoney / minSec) * hackChance) / weakenTime;

        return { name: s, score: score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_TARGETS)
      .map(t => t.name);
  }

  function distributeThreads(script, totalThreadsNeeded, target, ramServers) {
    let threadsRemaining = totalThreadsNeeded;
    let threadsLaunched = 0;
    const scriptRam = ns.getScriptRam(script, "home");

    const isHack = script.includes("hack.js");

    // Helper pour connaître la RAM libre réelle d'un serveur
    const getFreeRam = (s) => {
      const reserve = s === "home" ? 32 : 0;
      return Math.max(0, ns.getServerMaxRam(s) - ns.getServerUsedRam(s) - reserve);
    };

    // Tri intelligent des serveurs
    const sortedServers = [...ramServers].sort((a, b) => {
      if (a === "home") return isHack ? 1 : -1; // home en dernier pour hack, en premier pour grow/weaken
      if (b === "home") return isHack ? -1 : 1;

      // Pour hack : du plus petit au plus grand (bouche les trous de RAM)
      // Pour grow/weaken : du plus grand au plus petit (évite la fragmentation)
      return isHack ? getFreeRam(a) - getFreeRam(b) : getFreeRam(b) - getFreeRam(a);
    });

    for (const server of sortedServers) {
      if (threadsRemaining <= 0) break;

      const freeRam = getFreeRam(server);
      const possibleThreads = scriptRam > 0 ? Math.floor(freeRam / scriptRam) : 0;

      if (possibleThreads > 0) {
        const threadsToRun = Math.min(possibleThreads, threadsRemaining);
        ns.exec(script, server, threadsToRun, target, 0, Math.random());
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
    const workerRam = ns.getScriptRam("/js/hwgw/weaken.js", "home");
    const maxThreadsPerTarget = workerRam > 0
      ? Math.max(10, Math.floor((totalRam / workerRam) / MAX_TARGETS))
      : 0;

    // Lancement des actions si la cible est libre
    for (const target of topTargets) {
      const status = targetStatus.get(target);
      if (status && status.end > now) continue;

      const maxMoney = ns.getServerMaxMoney(target);
      const curMoney = ns.getServerMoneyAvailable(target);
      const minSec = ns.getServerMinSecurityLevel(target);
      const curSec = ns.getServerSecurityLevel(target);

      const moneyThresh = maxMoney * 0.85;
      const securityThresh = minSec + 2;

      if (curSec > securityThresh) {
        // 1. WEAKEN : Calcul exact des threads pour revenir à minSec
        const secDiff = curSec - minSec;
        const weakenEffect = ns.weakenAnalyze(1); // Réduction par thread (généralement 0.05)
        const idealWeakenThreads = Math.ceil(secDiff / weakenEffect);
        const threadsToUse = Math.min(maxThreadsPerTarget, Math.max(1, idealWeakenThreads));

        const duration = ns.getWeakenTime(target);
        const launched = distributeThreads("/js/hwgw/weaken.js", threadsToUse, target, ramServers);
        targetStatus.set(target, { end: now + duration + 200, action: "WEAKEN", threads: launched });

      } else if (curMoney < moneyThresh) {
        // 2. GROW : Calcul exact des threads pour atteindre 100% de maxMoney
        const growMultiplier = maxMoney / Math.max(1, curMoney); // Évite la division par 0
        const idealGrowThreads = Math.ceil(ns.growthAnalyze(target, growMultiplier));
        const threadsToUse = Math.min(maxThreadsPerTarget, Math.max(1, idealGrowThreads));

        const duration = ns.getGrowTime(target);
        const launched = distributeThreads("/js/hwgw/grow.js", threadsToUse, target, ramServers);
        targetStatus.set(target, { end: now + duration + 200, action: "GROW  ", threads: launched });

      } else {
        // 3. HACK : Ton calcul existant (déjà bien optimisé !)
        const hackPercent = ns.hackAnalyze(target);
        const idealHackThreads = Math.max(1, Math.floor(0.25 / hackPercent));
        const threadsToUse = Math.min(maxThreadsPerTarget, idealHackThreads);

        const duration = ns.getHackTime(target);
        const launched = distributeThreads("/js/hwgw/hack.js", threadsToUse, target, ramServers);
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
