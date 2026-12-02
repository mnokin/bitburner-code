/** @param {NS} ns */
export async function main(ns) {
    const ramAvailable = 8;
    let i = ns.cloud.getServerNames().length;
    while (i < ns.cloud.getServerLimit()) {
        if (ns.getServerMoneyAvailable("home") > ns.cloud.getServerCost(ramAvailable)) {
            const hostname = ns.cloud.purchaseServer("node-" + i, ramAvailable);
            ++i;
        }
        await ns.sleep(1000);
    }
}
