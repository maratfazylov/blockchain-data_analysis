const { ethers, network } = require("hardhat");
const assert = require("node:assert/strict");

async function main() {
  assert.equal(network.name, "hardhat");
  const [owner, player, sponsor] = await ethers.getSigners();
  const arena = await ethers.deployContract("ArenaChain");
  await arena.waitForDeployment();
  const fee = ethers.parseEther("0.01");
  const support = ethers.parseEther("0.005");
  const tips = ethers.parseEther("0.001");

  async function step(description, transaction, expected) {
    const receipt = await (await transaction).wait();
    const balance = await arena.getContractBalance();
    assert.equal(balance, expected);
    console.log(`Блок ${receipt.blockNumber} · ${description} · на контракте ${ethers.formatEther(balance)} ETH`);
  }

  await step("Открыт Кубок", arena.createTournament("Кубок", "Dota 2", fee, 4), 0n);
  await step("Первый игрок", arena.connect(player).join(0, { value: fee }), fee);
  await step("Спонсор", arena.connect(sponsor).sponsor(0, { value: support }), fee + support);
  await step("Перевод организатору", sponsor.sendTransaction({ to: await arena.getAddress(), value: tips }), fee + support + tips);
  await step("Второй игрок", arena.connect(owner).join(0, { value: fee }), 2n * fee + support + tips);
  await step("Организатор вывел прямой перевод", arena.withdraw(), 2n * fee + support);
  const before = await ethers.provider.getBalance(player.address);
  await step("Выплата победителю", arena.award(0, player.address), 0n);
  assert.equal((await ethers.provider.getBalance(player.address)) - before, 2n * fee + support);
  console.log("Победитель получил 0.025 ETH. Газ за вызов award оплатил организатор.");
  await step("Новый турнир", arena.createTournament("Лига", "CS2", fee, 2), 0n);
  await step("Взнос игрока", arena.connect(player).join(1, { value: fee }), fee);
  await step("Отмена турнира", arena.cancel(1), fee);
  await step("Игрок запросил возврат", arena.connect(player).refund(1), 0n);
  assert.equal(await arena.contributions(1, player.address), 0n);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
