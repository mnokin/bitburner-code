/** @param {NS} ns */
export async function main(ns) {

  const scriptFile = "/js/hack1.js";
  const ramPerThread = ns.getScriptRam(scriptFile);

  let totalThreads = 0;
  let totalNodes = 0;

  let servers = [];
  let serversToScan = ns.scan("home");
  while (serversToScan.length > 0) {
    let server = serversToScan.shift();
    if (!servers.includes(server) && server !== "home") {
      servers.push(server);
      serversToScan = serversToScan.concat(ns.scan(server));

      // Get root access
      let openPorts = 0;
      if (ns.fileExists("BruteSSH.exe")) {
        ns.brutessh(server);
        openPorts++;
      }
      if (ns.fileExists("FTPCrack.exe")) {
        ns.ftpcrack(server);
        openPorts++;
      }
      if (ns.fileExists("RelaySMTP.exe")) {
        ns.relaysmtp(server);
        openPorts++;
      }
      if (ns.fileExists("HTTPWorm.exe")) {
        ns.httpworm(server);
        openPorts++;
      }
      if (ns.fileExists("SQLInject.exe")) {
        ns.sqlinject(server);
        openPorts++;
      }
      if (ns.getServerNumPortsRequired(server) <= openPorts) {
        ns.nuke(server);
      }

      if (ns.hasRootAccess(server)) {
        await ns.scp(scriptFile, server);
        await ns.scriptKill(scriptFile,server);
        let ramAvailable = ns.getServerMaxRam(server) - ns.getServerUsedRam(server);
        let threads = Math.floor(ramAvailable / ramPerThread);
        if (threads > 0) {
          ns.exec(scriptFile, server, threads, ns.args[0]);          
          totalThreads += threads;
          totalNodes += 1;
        }
      }

    }    
  }
  ns.tprint(`Total running threads ${totalThreads} on ${totalNodes} nodes\n`);
}