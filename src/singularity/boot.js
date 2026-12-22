/** @param {NS} ns */
export async function main(ns) {

    ns.run("/sys/cloud.js");
    ns.run("/sys/contracts.js");
    ns.run("/sys/gang-combat.js");
    ns.run("/sys/corporation.js");
    ns.run("/singularity/tor.js");
    ns.run("/singularity/hwgw.js", 1, ...ns.args);

}
