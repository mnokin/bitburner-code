/** @param {NS} ns */
export async function main(ns) {
    const target = ns.args[0]?.toString();
    if (!target) {
        ns.tprint("Usage: run /bin/ssh.js [server-name]");
        return;
    }

    const resetInfo = ns.getResetInfo();
    const hasSingularity = resetInfo.currentNode === 4 || (resetInfo.ownedSF.get(4) ?? 0) > 0;
    if (!hasSingularity) {
        ns.tprint("ERREUR : La connexion automatisée nécessite Singularity (BN4 ou SF4).");
        return;
    }

    const start = ns.singularity.getCurrentServer();
    const path = findPath(ns, start, target);
    if (path.length === 0) {
        ns.tprint(`ERREUR : Serveur '${target}' introuvable depuis '${start}'.`);
        return;
    }

    for (const host of path.slice(1)) {
        if (!ns.singularity.connect(host)) {
            ns.tprint(`ERREUR : Connexion impossible à '${host}'. Position actuelle : '${ns.singularity.getCurrentServer()}'.`);
            return;
        }
    }

    ns.tprint(`Connecté à '${target}'.`);
}

/**
 * @param {NS} ns
 * @param {string} start
 * @param {string} target
 * @returns {string[]}
 */
function findPath(ns, start, target) {
    /** @type {string[][]} */
    const queue = [[start]];
    const visited = new Set([start]);

    while (queue.length > 0) {
        const path = queue.shift();
        if (path === undefined) continue;

        const current = path[path.length - 1];
        if (current === target) return path;

        for (const neighbor of ns.scan(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push([...path, neighbor]);
            }
        }
    }
    return [];
}
