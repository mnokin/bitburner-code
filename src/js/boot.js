/** @param {NS} ns */
export async function main(ns) {

    ns.run("/sys/cloud.js");
    ns.run("/sys/contracts.js");
    //ns.run("/sys/gang.js");
    ns.run("/sys/corporation.js");
    ns.run("/sys/hwgw.js", 1, ...ns.args);

}
