const assert = require("node:assert/strict");
const { ethers } = require("hardhat");

describe("ArenaChain", function () {
  let c, owner, a, b, fan;
  const create = () => c.createTournament("Зимний кубок", "Dota 2", 100, 2);
  const join = (player, value = 100n, id = 0) => c.connect(player).join(id, { value });
  const donate = (player, value = 50n) => c.connect(player).sponsor(0, { value });
  const info = async () => (await c.getAllTournaments())[0];
  beforeEach(async () => {
    [owner, a, b, fan] = await ethers.getSigners();
    c = await ethers.deployContract("ArenaChain");
    await create();
  });
  async function event(tx, name, args) {
    const receipt = await (await tx).wait();
    const log = c.interface.parseLog(receipt.logs[0]);
    assert.equal(log.name, name);
    assert.deepEqual([...log.args], args);
  }
  it("организатор, начальный статус и нумерация", async () => {
    assert.equal(await c.owner(), owner.address);
    assert.equal((await info()).state, 0n);
    await event(create(), "Created", [1n, "Зимний кубок", 100n, 2n]);
  });
  it("права организатора проверяются в контракте", async () => {
    const user = c.connect(a);
    for (const action of [
      () => user.createTournament("A", "B", 1, 2),
      () => user.withdraw(),
      () => user.award(0, a.address),
      () => user.cancel(0),
    ])
      await assert.rejects(action(), /Only owner/);
  });
  it("неверные параметры турнира", async () => {
    for (const bad of [
      ["", "B", 1, 2],
      ["A", "", 1, 2],
      ["A", "B", 0, 2],
      ["A", "B", 1, 1],
      ["A", "B", 1, 65],
    ])
      await assert.rejects(c.createTournament(...bad), /Empty field|Zero price|Bad capacity/);
  });
  it("точная сумма, событие и запись участника", async () => {
    await event(join(a), "Joined", [0n, a.address, 100n]);
    assert.equal(await c.registered(0, a.address), true);
    assert.equal((await info()).players[0], a.address);
    assert.equal((await info()).pool, 100n);
  });
  it("нет переплаты, недоплаты и повторной записи", async () => {
    for (const v of [99n, 101n]) await assert.rejects(join(a, v), /Wrong amount/);
    await join(a);
    await assert.rejects(join(a), /Already joined/);
  });
  it("лимит мест и неизвестный ID", async () => {
    await join(a);
    await join(b);
    await assert.rejects(join(fan), /Full/);
    await assert.rejects(join(a, 100n, 22), /Unknown tournament/);
  });
  it("спонсор не становится игроком", async () => {
    await assert.rejects(donate(fan, 0n), /Zero amount/);
    await event(donate(fan), "Sponsored", [0n, fan.address, 50n]);
    assert.equal(await c.registered(0, fan.address), false);
  });
  it("победитель должен быть одним из минимум двух игроков", async () => {
    await join(a);
    await assert.rejects(c.award(0, a.address), /Need two players/);
    await join(b);
    await assert.rejects(c.award(0, fan.address), /Not a player/);
  });
  it("приз перечисляется ровно один раз", async () => {
    await join(a);
    await join(b);
    await donate(fan);
    const before = await ethers.provider.getBalance(b.address);
    await event(c.award(0, b.address), "Awarded", [0n, b.address, 250n]);
    assert.equal(await ethers.provider.getBalance(b.address), before + 250n);
    assert.equal((await info()).winner, b.address);
    assert.equal((await info()).pool, 0n);
    await assert.rejects(c.award(0, a.address), /Closed/);
    await assert.rejects(c.cancel(0), /Closed/);
    await assert.rejects(donate(fan), /Closed/);
    await assert.rejects(c.connect(a).refund(0), /Not cancelled/);
  });
  it("вывод прямых платежей не затрагивает призовой фонд", async () => {
    await join(a);
    await assert.rejects(c.withdraw(), /Empty balance/);
    await event(fan.sendTransaction({ to: c.target, value: 9n }), "PaymentReceived", [fan.address, 9n]);
    assert.equal(await c.tips(), 9n);
    await event(c.withdraw(), "Withdrawn", [owner.address, 9n]);
    assert.equal(await c.getContractBalance(), 100n);
    assert.equal(await c.tips(), 0n);
  });
  it("возврат игроку и спонсору при отмене", async () => {
    await join(a);
    await donate(a);
    await donate(fan);
    await assert.rejects(c.connect(a).refund(0), /Not cancelled/);
    await event(c.cancel(0), "Cancelled", [0n]);
    await assert.rejects(join(b), /Closed/);
    await assert.rejects(c.award(0, a.address), /Closed/);
    await event(c.connect(a).refund(0), "Refunded", [0n, a.address, 150n]);
    await assert.rejects(c.connect(a).refund(0), /No refund/);
    await event(c.connect(fan).refund(0), "Refunded", [0n, fan.address, 50n]);
    assert.equal(await c.getContractBalance(), 0n);
  });
  it("деньги разных турниров учитываются отдельно", async () => {
    await create();
    await join(a);
    await join(a, 100n, 1);
    await c.cancel(0);
    await c.connect(a).refund(0);
    assert.equal(await c.getContractBalance(), 100n);
    assert.equal((await c.getAllTournaments())[1].pool, 100n);
  });
});
