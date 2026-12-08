/** @param {NS} ns */
export async function main(ns) {
    const target = ns.args[0];
    if (!target) {
        ns.tprint("Usage: run find-path.js [server-name]");
        return;
    }

    const visited = new Set(["home"]);
    /** @type {string[][]} */
    const queue = [["home"]];

    while (queue.length > 0) {
        const path = queue.shift();
        if (path === undefined) continue;

        const current = path[path.length - 1];

        if (current === target) {
            const connectCommand = path.slice(1).map(node => `connect ${node}`).join("; ");
            ns.tprint(`\nPath found:\n${connectCommand}`);
            return;
        }

        for (const neighbor of ns.scan(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push([...path, neighbor]);
            }
        }
    }

    ns.tprint(`Server '${target}' not found.`);
}
