/** @param {NS} ns */
export async function main(ns) {
  
  let servers = ns.cloud.getServerNames();

  for (let node of servers) {
    if(ns.cloud.deleteServer(node)) {
      ns.tprint(node, "removed");
    } else {
      ns.tprint(node, "error");
    }
  }
}