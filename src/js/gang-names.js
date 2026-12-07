/** @param {NS} ns */
export async function main(ns) {

  const names = [
    "Shiro",
    "Haku",
    "Nezuko",
    "Renji",
    "Mei",
    "Sora",
    "Kaede",
    "Taro",
    "Akira",
    "Hinata",
    "Kaito",
    "Yuna"
  ];

  let members = ns.gang.getMemberNames();

  for (let i = 0; i < members.length; i++) {
    if (members[i] != names[i]) {
      ns.gang.renameMember(members[i], names[i]);
    }
  }
  
}