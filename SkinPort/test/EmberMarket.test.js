const assert = require("node:assert/strict");
const { ethers } = require("hardhat");
const { createMarket } = require("../server");
const catalog = require("../public/items.json");

describe("EmberMarket", function () {
  let buyer, seller, market;
  const price = ethers.parseEther("0.032");
  beforeEach(async function () {
    [buyer, seller] = await ethers.getSigners();
    market = await ethers.deployContract("EmberMarket", [seller.address, [price, 0n]]);
    await market.waitForDeployment();
  });
  it("продавец получает полную цену, контракт не удерживает ETH", async function () {
    const before = await ethers.provider.getBalance(seller.address);
    await (await market.buy(1, { value: price })).wait();
    assert.equal(await ethers.provider.getBalance(seller.address), before + price);
    assert.equal(await ethers.provider.getBalance(await market.getAddress()), 0n);
    assert.equal((await market.items(1)).owner, buyer.address);
    assert.equal((await market.items(1)).price, 0n);
  });
  it("нельзя покупать у себя", async function () {
    await assert.rejects(market.connect(seller).buy(1, { value: price }), /Own item/);
  });
  it("нельзя купить дважды или купить неизвестный предмет", async function () {
    await (await market.buy(1, { value: price })).wait();
    for (const id of [1, 99])
      await assert.rejects(market.buy(id, { value: price }), /Not listed/);
  });
  it("отклоняет недоплату и переплату", async function () {
    for (const value of [price - 1n, price + 1n])
      await assert.rejects(market.buy(1, { value }), /Wrong price/);
    assert.equal((await market.items(1)).owner, seller.address);
  });
  it("только владелец управляет продажей", async function () {
    await assert.rejects(market.cancel(1), /Not owner/);
    await assert.rejects(market.connect(seller).list(2, price), /Not owner/);
    await assert.rejects(market.list(99, price), /Not owner/);
  });
  it("нельзя выставить бесплатно или повторно", async function () {
    await assert.rejects(market.list(2, 0), /Zero price/);
    await assert.rejects(market.connect(seller).list(1, price), /Already listed/);
  });
  it("отмена сохраняет владельца и закрывает покупку", async function () {
    await (await market.connect(seller).cancel(1)).wait();
    assert.equal((await market.items(1)).owner, seller.address);
    await assert.rejects(market.buy(1, { value: price }), /Not listed/);
    await assert.rejects(market.connect(seller).cancel(1), /Not listed/);
  });
});

describe("Локальный каталог", function () {
  it("15 предложений, 3 предмета в инвентаре, перепродажа и журнал событий", async function () {
    const { state, trade } = await createMarket(catalog);
    const initial = await state();
    assert.equal(initial.items.filter(x => x.owner === 1 && x.price !== "0").length, 15);
    assert.equal(initial.items.filter(x => x.owner === 0 && x.price === "0").length, 3);
    await trade({ action: "buy", account: 0, id: 1 });
    await trade({ action: "list", account: 0, id: 1, price: "0.05" });
    const result = await trade({ action: "buy", account: 1, id: 1, price: "0.05" });
    assert.deepEqual(result.items[0], { id: 1, owner: 1, price: "0" });
    assert.deepEqual(result.history.map(x => x.action), ["buy", "list", "buy"]);
    assert.equal(result.history[0].price, "0.05");
    assert.match(result.history[0].hash, /^0x[a-f0-9]{64}$/);
  });
  it("отклоняет неверную цену и чужой аккаунт без записи в историю", async function () {
    const { state, trade } = await createMarket(catalog);
    await assert.rejects(trade({ action: "buy", account: 0, id: 1, price: "500" }), /Цена изменилась/);
    await assert.rejects(trade({ action: "cancel", account: 0, id: 1 }), /владелец/);
    await assert.rejects(trade({ action: "list", account: 0, id: 16, price: "-0.01" }), /положительную/);
    assert.equal((await state()).history.length, 0);
  });
});

describe("Локальный HTTP API", function () {
  it("покупка, выставление, отмена, перепродажа и защита от внешнего источника", async function () {
    const { createServer } = require("../server");
    const server = createServer(await createMarket(catalog));
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const url = "http://127.0.0.1:" + server.address().port;
      const send = (action, account, price, origin = url) => fetch(url + "/api/trade", {
        method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ action, id: 1, account, price })
      });
      assert.equal((await send("buy", 0, catalog[0].price, "https://example.org")).status, 403);
      for (const args of [["buy", 0, catalog[0].price], ["list", 0, "0.2"], ["cancel", 0], ["list", 0, "0.05"], ["buy", 1, "0.05"]]) {
        const response = await send(...args);
        assert.equal(response.status, 200);
        assert.equal((await response.json()).history[0].action, args[0]);
      }
      const data = await (await fetch(url + "/api/state")).json();
      assert.deepEqual(data.items[0], { id: 1, owner: 1, price: "0" });
      assert.equal(data.history.length, 5);
    } finally {
      server.close();
    }
  });
});
