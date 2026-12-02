import { solveContract } from "/js/contracts/solvers.js";

/** @param {NS} ns */
export async function main(ns) {
    ns.disableLog("ALL");

    while (true) {
        const servers = scanAllServers(ns);

        for (const server of servers) {
            const files = ns.ls(server, ".cct");
            for (const file of files) {
                const type = ns.codingcontract.getContractType(file, server);
                const data = ns.codingcontract.getData(file, server);
                const answer = solveContract(type, data);

                if (answer !== null) {
                    const reward = ns.codingcontract.attempt(answer, file, server);
                    if (reward) {
                        ns.tprint(`✅ [Contrat] ${type} (${server}) -> ${reward}`);
                    } else {
                        ns.tprint(`❌ [Échec] ${type} (${server})`);
                    }
                } else {
                    ns.tprint(`⚠️ [Non géré] ${type} (${server})`);
                }
            }
        }

        // Attente de 10 minutes avant le prochain scan
        await ns.sleep(600000);
    }
}

function scanAllServers(ns) {
    const visited = new Set(["home"]);
    const queue = ["home"];
    const purchased = new Set(ns.cloud.getServerNames());

    while (queue.length > 0) {
        const current = queue.shift();
        for (const neighbor of ns.scan(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                if (!purchased.has(neighbor)) {
                    queue.push(neighbor);
                }
            }
        }
    }
    return Array.from(visited);
}
