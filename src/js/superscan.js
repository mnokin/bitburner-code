/** @param {NS} ns */
export async function main(ns) {
    const servers = scanNetwork(ns, "home");
    const orderedServers = [...servers.entries()]
        .sort((a, b) => a[1].depth - b[1].depth || a[0].localeCompare(b[0]));

    ns.tprint(`=== SUPER SCAN : ${orderedServers.length} serveurs depuis home ===`);
    ns.tprint("PROF | ACCÈS | SERVEUR                 | HACK REQUIS | RAM MAX | ARGENT MAX");
    ns.tprint("-----|-------|-------------------------|-------------|---------|-----------");

    for (const [server, info] of orderedServers) {
        const access = ns.hasRootAccess(server) ? "ROOT" : "NON";
        const requiredHack = ns.getServerRequiredHackingLevel(server);
        const maxRam = ns.format.ram(ns.getServerMaxRam(server));
        const maxMoney = ns.getServerMaxMoney(server);
        const money = maxMoney > 0 ? `${ns.format.number(maxMoney, 2)}$` : "-";
        const name = `${"  ".repeat(info.depth)}${server}`;

        ns.tprint(
            `${String(info.depth).padStart(4)} | ${access.padEnd(5)} | ${name.padEnd(23)} | ` +
            `${String(requiredHack).padStart(11)} | ${maxRam.padStart(7)} | ${money.padStart(10)}`
        );
    }

    ns.tprint("=== FIN DU SCAN ===");
}

/**
 * Parcourt tout le réseau sans limite de profondeur.
 * @param {NS} ns
 * @param {string} start
 * @returns {Map<string, {parent: string | null, depth: number}>}
 */
function scanNetwork(ns, start) {
    /** @type {Map<string, {parent: string | null, depth: number}>} */
    const servers = new Map([[start, { parent: null, depth: 0 }]]);
    const queue = [start];

    for (let index = 0; index < queue.length; index++) {
        const current = queue[index];
        const currentInfo = servers.get(current);
        if (currentInfo === undefined) {
            throw new Error(`Serveur absent des résultats du scan : ${current}`);
        }

        for (const neighbor of ns.scan(current)) {
            if (servers.has(neighbor)) continue;

            servers.set(neighbor, { parent: current, depth: currentInfo.depth + 1 });
            queue.push(neighbor);
        }
    }

    return servers;
}