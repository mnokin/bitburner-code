/** @param {NS} ns */
export async function main(ns) {
    const target = ns.args[0]?.toString() || "joesguns";
    while (true) {
        // weaken donne exactement la même XP que grow, mais maintient la sécurité au minimum (cycles ultra-rapides)
        await ns.weaken(target);
    }
}
