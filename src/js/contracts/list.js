/** @param {NS} ns */
export async function main(ns) {
  const servers = getAllServers(ns);
  let totalContracts = 0;

  ns.tprint("=== RECHERCHE DES CONTRATS (.cct) ===");

  for (const server of servers) {
    const contracts = ns.ls(server, ".cct");

    for (const file of contracts) {
      const type = ns.codingcontract.getContractType(file, server);
      const tries = ns.codingcontract.getNumTriesRemaining(file, server);

      ns.tprint(`📄 [${server}] ${file} ➔ ${type} (${tries} essais restants)`);
      totalContracts++;
    }
  }

  ns.tprint("=====================================");
  if (totalContracts === 0) {
    ns.tprint("Aucun contrat actif trouvé sur le réseau.");
  } else {
    ns.tprint(`Total : ${totalContracts} contrat(s) trouvé(s).`);
  }
}

/**
 * Parcourt récursivement tout le réseau depuis "home"
 * @param {NS} ns
 * @returns {string[]} Liste de tous les serveurs
 */
function getAllServers(ns) {
  const visited = new Set(["home"]);
  const stack = ["home"];

  while (stack.length > 0) {
    const current = stack.pop();
    const neighbors = ns.scan(current);

    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        stack.push(next);
      }
    }
  }

  return Array.from(visited);
}