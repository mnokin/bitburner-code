/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");

  // Réglages de sécurité pour ne pas freiner ta progression
  const MAX_BUDGET_PERCENT = 0.02; // Ne dépense jamais plus de 2% de ton cash actuel sur un achat
  const MAX_NODES = 12;            // Plafond de nodes (largement suffisant pour Netburners + début de run)
  const TARGET_LEVEL = 100;        // Niveau max par node
  const TARGET_RAM = 16;           // RAM max par node (Go)
  const TARGET_CORES = 4;          // Cœurs max par node

  while (true) {
    const budget = ns.getServerMoneyAvailable("home") * MAX_BUDGET_PERCENT;
    const numNodes = ns.hacknet.numNodes();
    /** @type {{ type: "node" } | { type: "level" | "ram" | "core", index: number } | null} */
    let bestAction = null;
    let lowestCost = Infinity;

    // 1. Vérifie le coût d'achat d'un nouveau node
    if (numNodes < MAX_NODES) {
      const nodeCost = ns.hacknet.getPurchaseNodeCost();
      if (nodeCost < lowestCost) {
        lowestCost = nodeCost;
        bestAction = { type: "node" };
      }
    }

    // 2. Vérifie les améliorations les moins chères sur les nodes existants
    for (let i = 0; i < numNodes; i++) {
      const stats = ns.hacknet.getNodeStats(i);

      if (stats.level < TARGET_LEVEL) {
        const cost = ns.hacknet.getLevelUpgradeCost(i, 1);
        if (cost < lowestCost) {
          lowestCost = cost;
          bestAction = { type: "level", index: i };
        }
      }

      if (stats.ram < TARGET_RAM) {
        const cost = ns.hacknet.getRamUpgradeCost(i, 1);
        if (cost < lowestCost) {
          lowestCost = cost;
          bestAction = { type: "ram", index: i };
        }
      }

      if (stats.cores < TARGET_CORES) {
        const cost = ns.hacknet.getCoreUpgradeCost(i, 1);
        if (cost < lowestCost) {
          lowestCost = cost;
          bestAction = { type: "core", index: i };
        }
      }
    }

    // 3. Si tous les plafonds sont atteints, on arrête le script pour libérer la RAM
    if (!bestAction) {
      ns.tprint("✅ [Hacknet] Objectifs atteints, arrêt de auto-hacknet.js.");
      return;
    }

    // 4. Exécute l'achat si ça rentre dans les 2% de budget
    if (lowestCost <= budget) {
      if (bestAction.type === "node") ns.hacknet.purchaseNode();
      else if (bestAction.type === "level") ns.hacknet.upgradeLevel(bestAction.index, 1);
      else if (bestAction.type === "ram") ns.hacknet.upgradeRam(bestAction.index, 1);
      else if (bestAction.type === "core") ns.hacknet.upgradeCore(bestAction.index, 1);
    }

    await ns.sleep(500);
  }
}
