/** @param {NS} ns */
export async function main(ns) {
    if (ns.args[0] === "loop") {
        while (true) {
            await ns.share();
        }
    }

    await ns.share();
}
