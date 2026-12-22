/** @param {NS} ns */
export async function main(ns) {
    const target = ns.args[0]?.toString();
    const delay = Number.parseInt(ns.args[1]?.toString()) || 0;
    const influenceStock = ns.args[2] === true;
    if (delay > 0) await ns.sleep(delay);
    await ns.grow(target, { stock: influenceStock });
}
