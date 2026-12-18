const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { ethers, network } = require("hardhat");

const port = 8081;
const types = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".ttf": "font/ttf", ".woff2": "font/woff2", ".ico": "image/x-icon"
};

function eth(value) {
  return value === 0n ? "0" : ethers.formatEther(value);
}

class InputError extends Error {}
function amount(price) {
  if (!/^\d{1,24}(\.\d{1,18})?$/.test(String(price)) || ethers.parseEther(String(price)) <= 0n)
    throw new InputError("Укажите положительную цену в ETH, до 18 знаков после точки.");
  return ethers.parseEther(String(price));
}

async function createMarket(catalog) {
  if (network.name !== "hardhat") throw Error("Нужна встроенная сеть Hardhat.");
  if (catalog.length !== 18 || !catalog.every((item, i) => item.id === i + 1))
    throw Error("Ожидается каталог с номерами от 1 до 18.");
  const users = (await ethers.getSigners()).slice(0, 2);
  const prices = catalog.map(({ id, price }) => id <= 15 ? amount(price) : 0n);
  const market = await ethers.deployContract("EmberMarket", [users[1].address, prices]);
  await market.waitForDeployment();
  const contract = await market.getAddress();
  const history = [];

  async function state() {
    const accounts = await Promise.all(users.map(async ({ address }) => ({
      address, balance: eth(await ethers.provider.getBalance(address))
    })));
    const items = await Promise.all(catalog.map(async ({ id }) => {
      const { owner, price } = await market.items(id);
      return { id, owner: users.findIndex(u => u.address === owner), price: eth(price) };
    }));
    return { accounts, contract, items, history: history.slice() };
  }

  async function trade(input) {
    const { action, account, id, price } = input || {};
    if (![0, 1].includes(account) || !Number.isInteger(id) || id < 1 || id > catalog.length)
      throw new InputError("Неизвестный аккаунт или предмет.");
    const actor = market.connect(users[account]);
    const item = await market.items(id);
    const mine = item.owner === users[account].address;
    let tx;
    if (action === "buy") {
      if (mine) throw new InputError("Нельзя купить свой предмет.");
      if (!item.price) throw new InputError("Предмет уже снят с продажи.");
      if (price != null && amount(price) !== item.price) throw new InputError("Цена изменилась. Обновите страницу.");
      if (item.price >= await ethers.provider.getBalance(users[account].address))
        throw new InputError("Недостаточно ETH для покупки.");
      tx = await actor.buy(id, { value: item.price });
    } else if (action === "list" || action === "cancel") {
      if (!mine) throw new InputError("Только владелец может изменить объявление.");
      if (action === "list") {
        if (item.price) throw new InputError("Предмет уже выставлен.");
        tx = await actor.list(id, amount(price));
      } else {
        if (!item.price) throw new InputError("Предмет не выставлен.");
        tx = await actor.cancel(id);
      }
    } else throw new InputError("Неизвестная операция.");
    const receipt = await tx.wait();
    const event = market.interface.parseLog(receipt.logs[0]);
    history.unshift({ action, id, account, price: eth(event.args.price), hash: receipt.hash, block: receipt.blockNumber });
    return state();
  }
  return { state, trade };
}

function createServer(market) {
  // Состояние и история должны соответствовать одной и той же высоте блока.
  let queue = Promise.resolve();
  function schedule(task) {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }
  return http.createServer(async (req, res) => {
    const json = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control", "no-store");
    try {
      const host = req.headers.host;
      const hosts = [`localhost:${req.socket.localPort}`, `127.0.0.1:${req.socket.localPort}`];
      if (!hosts.includes(host) || (req.headers.origin && req.headers.origin !== "http://" + host))
        return json(403, { error: "Разрешён только локальный доступ." });
      const url = req.url.split("?")[0];
      if (req.method === "GET" && url === "/api/state")
        return json(200, await schedule(market.state));
      if (req.method === "POST" && url === "/api/trade") {
        if (req.headers["content-type"]?.split(";")[0] !== "application/json")
          return json(415, { error: "Ожидается JSON." });
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) return json(413, { error: "Запрос слишком большой." });
        }
        let input;
        try { input = JSON.parse(body); } catch { throw new InputError("Некорректный JSON."); }
        return json(200, await schedule(() => market.trade(input)));
      }
      const file = url === "/" ? "/index.html" : url;
      const type = types[path.extname(file)];
      if (req.method !== "GET" || !type || !/^\/[\w./-]+$/.test(file) || file.includes(".."))
        return json(404, { error: "Нет такой страницы." });
      const data = await fs.readFile(path.join(__dirname, "public", file));
      res.writeHead(200, { "Content-Type": type });
      res.end(data);
    } catch (e) {
      if (e instanceof InputError) return json(400, { error: e.message });
      if (e.code === "ENOENT") return json(404, { error: "Файл не найден." });
      console.error(e);
      json(500, { error: "Не удалось выполнить операцию. Проверьте баланс и обновите страницу." });
    }
  });
}

if (require.main === module) {
  createMarket(require("./public/items.json")).then(market => {
    createServer(market).listen(port, "127.0.0.1", () => console.log("Ember · http://127.0.0.1:8081/"));
  }).catch(e => { console.error(e); process.exitCode = 1; });
}
module.exports = { createMarket, createServer };
