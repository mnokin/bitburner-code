/** @param {NS} ns */
export async function main(ns) {
  // 1. Scanne l'ensemble du réseau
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

  // 2. Agrège les processus par nom de fichier
  const summary = new Map();
  let totalNetworkRam = 0;
  let usedNetworkRam = 0;
  let totalProcesses = 0;
  let totalThreads = 0;

  for (const server of visited) {
    if (!ns.hasRootAccess(server)) continue;

    totalNetworkRam += ns.getServerMaxRam(server);
    usedNetworkRam += ns.getServerUsedRam(server);

    for (const proc of ns.ps(server)) {
      const scriptRam = ns.getScriptRam(proc.filename, server) * proc.threads;
      totalProcesses++;
      totalThreads += proc.threads;

      if (!summary.has(proc.filename)) {
        summary.set(proc.filename, {
          instances: 0,
          threads: 0,
          ram: 0,
          servers: new Set()
        });
      }

      const entry = summary.get(proc.filename);
      entry.instances++;
      entry.threads += proc.threads;
      entry.ram += scriptRam;
      entry.servers.add(server);
    }
  }

  // 3. Trie par consommation de RAM décroissante
  const sorted = Array.from(summary.entries()).sort((a, b) => b[1].ram - a[1].ram);
  const ramPct = totalNetworkRam > 0 ? ((usedNetworkRam / totalNetworkRam) * 100).toFixed(1) : "0.0";

  // 4. Affichage propre dans le terminal
  ns.tprint("\n================================================================================");
  ns.tprint(`📊 ÉTAT GLOBAL DU RÉSEAU | RAM : ${ns.format.ram(usedNetworkRam)} / ${ns.format.ram(totalNetworkRam)} (${ramPct}%)`);
  ns.tprint(`⚙️  TOTAL : ${totalProcesses} processus actifs | ${ns.format.number(totalThreads, 0)} threads au total`);
  ns.tprint("================================================================================");
  ns.tprint("SCRIPT                       | INSTANCES | THREADS    | RAM TOTALE  | SERVEURS");
  ns.tprint("--------------------------------------------------------------------------------");

  for (const [filename, data] of sorted) {
    const nameCol = filename.padEnd(28, " ");
    const instCol = String(data.instances).padStart(9, " ");
    const thrCol = ns.format.number(data.threads, 0).padStart(10, " ");
    const ramCol = ns.format.ram(data.ram).padStart(11, " ");
    const srvCol = String(data.servers.size).padStart(8, " ");

    ns.tprint(`${nameCol} | ${instCol} | ${thrCol} | ${ramCol} | ${srvCol}`);
  }
  ns.tprint("================================================================================\n");
}
