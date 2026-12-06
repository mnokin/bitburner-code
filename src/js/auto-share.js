/** @param {NS} ns */
export async function main(ns) {
  const stopMode = ns.args[0] === "stop";
  const scriptFilePath = "/js/hwgw/share.js";

  // 1. Scanne tout le réseau (home + cloud + serveurs piratés)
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

  // On filtre uniquement les serveurs avec accès root et de la RAM (en excluant home pour ne pas tuer tes scripts maîtres)
  const targetServers = Array.from(visited).filter(
    s => s !== "home" && ns.hasRootAccess(s) && ns.getServerMaxRam(s) > 0
  );

  // Mode STOP : arrête uniquement share.js partout
  if (stopMode) {
    for (const server of targetServers) {
      ns.scriptKill(scriptFilePath, server);
    }
    ns.scriptKill(scriptFilePath, "home");
    ns.tprint(`🛑 [Share arrêté] RAM libérée sur ${targetServers.length} serveurs.`);
    return;
  }

  // Mode START : nettoie et déploie share.js partout
  let totalThreads = 0;
  let serversUsed = 0;

  for (const server of targetServers) {
    ns.killall(server); // Libère la RAM des workers hack/grow/weaken sur ce serveur
    await ns.scp(scriptFilePath, server, "home");

    const freeRam = ns.getServerMaxRam(server) - ns.getServerUsedRam(server);
    const scriptRam = ns.getScriptRam(scriptFilePath, "home");
    const threads = scriptRam > 0 ? Math.floor(freeRam / scriptRam) : 0;

    if (threads > 0) {
      ns.exec(scriptFilePath, server, threads);
      totalThreads += threads;
      serversUsed++;
    }
  }

  // Utilise aussi la RAM libre restante sur home (en gardant 32 Go de marge)
  const homeFreeRam = ns.getServerMaxRam("home") - ns.getServerUsedRam("home") - 32;
  const homeScriptRam = ns.getScriptRam(scriptFilePath, "home");
  const homeThreads = homeScriptRam > 0 ? Math.floor(homeFreeRam / homeScriptRam) : 0;
  if (homeThreads > 0) {
    ns.exec(scriptFilePath, "home", homeThreads);
    totalThreads += homeThreads;
    serversUsed++;
  }

  await ns.sleep(100);
  ns.tprint(`🤝 [Share Réseau Actif] ${totalThreads} threads lancés sur ${serversUsed} serveurs.`);
  ns.tprint(`📈 Bonus de réputation actuel : x${ns.getSharePower().toFixed(2)}`);
}
