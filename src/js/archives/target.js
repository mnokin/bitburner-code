/** @param {NS} ns */
export async function main(ns) {
    const visited = new Set(["home"]);
    const queue = ["home"];
    const targets = [];

    // 1. Crawl the network
    while (queue.length > 0) {
        const current = queue.shift();
        for (const neighbor of ns.scan(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push(neighbor);
            }
        }
    }

    // 2. Filter and score
    const myHackLevel = ns.getHackingLevel();
    for (const server of visited) {
        const maxMoney = ns.getServerMaxMoney(server);
        const minSec = ns.getServerMinSecurityLevel(server);
        const reqHack = ns.getServerRequiredHackingLevel(server);

        if (ns.hasRootAccess(server) && maxMoney > 0 && reqHack <= myHackLevel / 2) {
            targets.push({
                name: server,
                score: maxMoney / minSec,
                maxMoney: maxMoney
            });
        }
    }

    // 3. Sort highest score first
    targets.sort((a, b) => b.score - a.score);

    ns.tprint("--- TOP HACK TARGETS ---");
    targets.slice(0, 5).forEach((t, i) => {
        ns.tprint(`${i + 1}. ${t.name} | Max: $${ns.format.number(t.maxMoney)} | Score: ${ns.format.number(t.score)}`);
    });
}