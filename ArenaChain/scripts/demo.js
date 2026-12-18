const { ethers } = require("hardhat");

async function main() {
  const d = require("../frontend/deployment.json");
  if (d.chainId !== 31337 || (await ethers.provider.getNetwork()).chainId !== 31337n)
    throw Error("Демо работает только в локальной сети.");
  const c = await ethers.getContractAt(d.name, d.address);
  if (ethers.keccak256(await ethers.provider.getCode(d.address)) !== d.codeHash)
    throw Error("Повторите npm run deploy:localhost");
  if ((await c.getAllTournaments()).length)
    throw Error("Каталог уже заполнен. Демо предназначено для нового контракта.");
  const items = [
    ["Зимний кубок", "Dota 2", "0.01", 8],
    ["Ночная лига", "CS2", "0.02", 4],
    ["Открытый финал", "Valorant", "0.005", 2],
  ];
  for (const [title, detail, price, slots] of items) {
    await (await c.createTournament(title, detail, ethers.parseEther(price), slots)).wait();
    console.log("Добавлено:", title);
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
