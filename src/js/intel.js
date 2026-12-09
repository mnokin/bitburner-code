/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");
    ns.ui.openTail();
    ns.ui.setTailTitle("Intelligence");
    ns.ui.setTailFontSize(13);
    ns.ui.resizeTail(780, 500);

    const locations = ns.infiltration.getPossibleLocations();
    const results = [];

    for (const loc of locations) {
        const info = ns.infiltration.getInfiltration(loc.name);

        // Calcul de la rentabilité (Réputation gagnée par étage)
        const repPerLevel = info.reward.tradeRep / info.maxClearanceLevel;

        results.push({
            city: loc.city,
            name: loc.name,
            levels: info.maxClearanceLevel,
            difficulty: info.difficulty,
            rep: info.reward.tradeRep,
            cash: info.reward.sellCash,
            repPerLevel: repPerLevel
        });
    }

    // Trie par réputation gagnée par étage (du plus rentable au moins rentable)
    results.sort((a, b) => b.repPerLevel - a.repPerLevel);

    ns.print("══════════════════════════════════════════════════════════════════════════════");
    ns.print("VILLE        | ENTREPRISE                 | NIV. | DIFF. | RÉP. TOTALE | CASH");
    ns.print("─────────────┼────────────────────────────┼──────┼───────┼─────────────┼─────────");

    for (const r of results) {
        // Code couleur visuel selon la difficulté
        let diffIcon = "🟢"; // Facile (< 1.5)
        if (r.difficulty >= 2.2) diffIcon = "🔴"; // Très dur / Risqué
        else if (r.difficulty >= 1.5) diffIcon = "🟡"; // Moyen

        const cityStr = r.city.padEnd(12);
        const nameStr = r.name.padEnd(26);
        const lvlStr = String(r.levels).padStart(4);
        const diffStr = `${diffIcon}${r.difficulty.toFixed(2)}`.padStart(6);
        const repStr = ns.format.number(r.rep, 2).padStart(11);
        const cashStr = ("$" + ns.format.number(r.cash, 2)).padStart(9);

        ns.print(`${cityStr} | ${nameStr} | ${lvlStr} | ${diffStr} | ${repStr} | ${cashStr}`);
    }
    ns.print("══════════════════════════════════════════════════════════════════════════════");
    ns.print("💡 Conseil : Vise les lignes avec 🟢 (< 1.50) pour farmer vite sans mourir.");
}
