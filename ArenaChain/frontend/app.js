"use strict";
const $ = (id) => document.getElementById(id);
const wallet = window.ethereum;
const short = (addr) => addr.slice(0, 6) + "…" + addr.slice(-4);
const eth = (wei) => ethers.formatEther(wei) + " ETH";
let deployment,
  provider,
  contract,
  signer,
  account,
  owner,
  busy = false,
  mine = false;
function message(text, error = false) {
  $("status").classList.toggle("error", error);
  $("status").textContent = text;
}
function explain(e) {
  if (e.code === "ACTION_REJECTED" || e.code === 4001 || e.info?.error?.code === 4001)
    return "Вы отклонили запрос в MetaMask.";
  const errors = {
    "Only owner": "Доступно только владельцу.",
    "Wrong amount": "Сумма должна точно совпадать с ценой.",
    "Empty balance": "Нет средств для вывода.",
    "Transfer failed": "Получатель не принял ETH.",
    "insufficient funds": "Недостаточно ETH для суммы и комиссии.",
    "could not coalesce error": "Проверьте сеть и аккаунт в MetaMask.",
    "Failed to fetch": "Проверьте запуск локальной сети и деплой.",
    "Already joined": "Вы уже зарегистрированы.",
    Full: "Все места заняты.",
    Closed: "Турнир закрыт.",
    "No refund": "Возврат недоступен.",
    "Not a player": "Нет такого игрока.",
    "Need two players": "Нужно не менее двух участников.",
    "Unknown tournament": "Нет такого турнира.",
  };
  const raw = [e.reason, e.info?.error?.message, e.message].join(" ");
  for (const [part, text] of Object.entries(errors)) if (raw.includes(part)) return text;
  if (e.code === "CALL_EXCEPTION")
    return "Контракт отклонил операцию. Обновите страницу и проверьте условия.";
  return (e.shortMessage || e.message || "Ошибка операции").slice(0, 220);
}
function amount(input) {
  const s = input.trim().replace(",", ".");
  if (!/^\d{1,40}(\.\d{1,18})?$/.test(s) || ethers.parseEther(s) <= 0n)
    throw Error("Введите положительную сумму в ETH с точностью до 18 знаков.");
  return ethers.parseEther(s);
}
function node(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
function action(text, fn, cls = "") {
  const button = node("button", text, cls);
  button.type = "button";
  button.onclick = fn;
  return button;
}
function line(...parts) {
  const row = node("div", "", "line");
  row.append(...parts);
  return row;
}
function connected() {
  if (signer && contract) return true;
  message(
    wallet
      ? "Сначала подключите MetaMask к нужной сети."
      : "Для платежей установите MetaMask и обновите страницу.",
    true,
  );
  return false;
}
async function send(makeTx, form) {
  if (!connected() || busy) return;
  busy = true;
  let confirmed = false;
  try {
    message("Ожидание подтверждения в MetaMask…");
    const tx = await makeTx();
    message("Транзакция отправлена · " + short(tx.hash));
    const receipt = await tx.wait();
    confirmed = true;
    form?.reset();
    message("Транзакция подтверждена · блок №" + receipt.blockNumber + " · " + short(tx.hash));
    await refresh();
  } catch (e) {
    message(
      (confirmed ? "Платёж или действие подтверждено. Ошибка обновления. " : "") + explain(e),
      true,
    );
  } finally {
    busy = false;
  }
}

async function start(request = false) {
  try {
    if (!window.ethers) throw Error("Сначала выполните локальный деплой, затем обновите страницу.");
    const response = await fetch("deployment.json", { cache: "no-store" });
    if (!response.ok) throw Error("Нет deployment.json. Выполните npm run deploy:localhost.");
    deployment = await response.json();
    $("address").textContent = deployment.address;
    $("network").textContent = deployment.network + " · ID " + deployment.chainId;
    if (wallet) {
      const accounts = await wallet.request({
        method: request ? "eth_requestAccounts" : "eth_accounts",
      });
      const id = Number(await wallet.request({ method: "eth_chainId" }));
      if (id !== deployment.chainId) {
        $("network").textContent = "Текущая сеть · ID " + id;
        throw Error(
          "Выбрана сеть " +
            id +
            ". Переключите MetaMask на " +
            deployment.network +
            " (" +
            deployment.chainId +
            ").",
        );
      }
      provider = new ethers.BrowserProvider(wallet, "any", { cacheTimeout: -1 });
      if (accounts.length) {
        signer = await provider.getSigner(accounts[0]);
        account = await signer.getAddress();
        $("account").textContent = account;
        $("connect").textContent = short(account);
      }
    } else if (deployment.chainId === 31337) {
      provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545", 31337, {
        staticNetwork: true,
        batchMaxCount: 1,
      });
    } else throw Error("Для работы с Sepolia установите MetaMask.");
    const code = await provider.getCode(deployment.address);
    if (ethers.keccak256(code) !== deployment.codeHash)
      throw Error("В этой сети нет ожидаемого контракта. Повторите деплой и обновите страницу.");
    contract = new ethers.Contract(deployment.address, deployment.abi, signer || provider);
    owner = await contract.owner();
    $("admin").hidden = account !== owner;
    $("role").textContent = !account ? "Гость" : account === owner ? "Владелец" : "Пользователь";
    await refresh();
    message(
      account
        ? "Кошелёк подключён · " + $("network").textContent
        : wallet
          ? "Подключите MetaMask для участия."
          : "MetaMask не установлен. Доступен просмотр локального контракта.",
    );
  } catch (e) {
    message(explain(e), true);
  }
}
async function refresh() {
  const balance = await contract.getContractBalance();
  $("funds").textContent = eth(balance);
  if (account) $("balance").textContent = eth(await provider.getBalance(account));
  if (account === owner)
    $("available").textContent = "Доступно организатору · " + eth(await contract.tips());
  await catalog();
  try {
    const end = Number(await provider.send("eth_blockNumber", []));
    const start = Math.max(deployment.fromBlock, end - 499);
    const logs = await contract.queryFilter("*", start, end);
    $("events").replaceChildren();
    for (const log of logs.reverse().slice(0, 12)) {
      const row = node("div", "", "event");
      row.append(
        node("span", describe(log)),
        node("code", "Блок " + log.blockNumber + " · " + short(log.transactionHash)),
      );
      $("events").append(row);
    }
    if (!logs.length) $("events").textContent = "За последние 500 блоков событий нет.";
  } catch {
    $("events").textContent =
      "Не удалось получить события. Проверьте ограничения узла и обновите список.";
  }
}
function describe(log) {
  const [a, b, c] = log.args;
  switch (log.eventName) {
    case "PaymentReceived":
      return "Прямой платёж · " + short(a) + " · " + eth(b);
    case "Withdrawn":
      return "Вывод средств · " + short(a) + " · " + eth(b);
    case "Created":
      return "Создан турнир №" + a + " · " + b;
    case "Joined":
      return "Регистрация №" + a + " · " + short(b) + " · " + eth(c);
    case "Sponsored":
      return "Пополнение фонда №" + a + " · " + short(b) + " · " + eth(c);
    case "Awarded":
      return "Приз №" + a + " · " + short(b) + " · " + eth(c);
    case "Cancelled":
      return "Отменён турнир №" + a;
    case "Refunded":
      return "Возврат №" + a + " · " + short(b) + " · " + eth(c);
    default:
      return log.eventName;
  }
}
$("connect").onclick = () => {
  if (!wallet) return message("Установите расширение MetaMask и перезагрузите страницу.", true);
  if (account) return $("wallet").scrollIntoView();
  start(true);
};
$("reload").onclick = async () => {
  if (!contract) return start();
  try {
    await refresh();
    message("Данные обновлены.");
  } catch (e) {
    message(explain(e), true);
  }
};
$("filter").onclick = async () => {
  if (!connected()) return;
  mine = !mine;
  $("filter").textContent = mine ? "Все турниры" : "Мои турниры";
  try {
    await catalog();
  } catch (e) {
    message(explain(e), true);
  }
};
$("check").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const addr = e.target.elements.address.value.trim();
    if (!ethers.isAddress(addr)) throw Error("Проверьте Ethereum-адрес.");
    if (!provider) throw Error("Проверьте сеть.");
    $("answer").textContent = short(addr) + " · " + eth(await provider.getBalance(addr));
  } catch (e) {
    $("answer").textContent = explain(e);
  }
};
$("pay").onsubmit = (e) => {
  e.preventDefault();
  send(
    () =>
      signer.sendTransaction({ to: deployment.address, value: amount(e.target.elements.amount.value) }),
    e.target,
  );
};
$("withdraw").onclick = () => send(() => contract.withdraw());
$("create").onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  send(() => {
    const title = data.get("title").trim(),
      detail = data.get("detail").trim();
    if (!title || !detail) throw Error("Заполните все поля.");
    return contract.createTournament(
      title,
      detail,
      amount(data.get("price")),
      Number(data.get("slots")),
    );
  }, e.target);
};
if (wallet?.on) {
  wallet.on("accountsChanged", () => location.reload());
  wallet.on("chainChanged", () => location.reload());
}
start();

function sponsorForm(t) {
  const form = node("form", "");
  const input = node("input", "");
  input.placeholder = "Сумма, ETH";
  input.setAttribute("aria-label", "Поддержка призового фонда в ETH");
  input.inputMode = "decimal";
  input.required = true;
  form.append(input, node("button", "В призовой фонд", "soft"));
  form.onsubmit = (e) => {
    e.preventDefault();
    send(() => contract.sponsor(t.id, { value: amount(input.value) }), form);
  };
  return form;
}
function awardForm(t) {
  const form = node("form", "");
  const select = node("select", "");
  select.setAttribute("aria-label", "Победитель");
  for (const player of t.players) select.add(new Option(short(player), player));
  form.append(select, node("button", "Выдать приз"));
  form.onsubmit = (e) => {
    e.preventDefault();
    if (confirm("Выплатить " + eth(t.pool) + " игроку " + select.value + "?"))
      send(() => contract.award(t.id, select.value));
  };
  return form;
}
async function catalog() {
  const tournaments = await contract.getAllTournaments();
  const cards = [];
  for (const t of tournaments) {
    const joined = t.players.includes(account);
    if (mine && !joined) continue;
    const card = node("article", "");
    const full = BigInt(t.players.length) >= t.capacity;
    const status =
      t.state === 2n ? "Отменён" : t.state === 1n ? "Завершён" : full ? "Мест нет" : "Идёт набор";
    const cover = node("div", "", "cover art" + (t.id % 3n));
    cover.append(node("span", t.game), node("span", "№ " + t.id));
    card.append(
      cover,
      line(node("h3", t.title), node("small", status)),
      line(node("p", "Участники"), node("strong", t.players.length + " / " + t.capacity)),
      line(node("p", "Взнос"), node("strong", eth(t.fee))),
    );
    if (t.state !== 1n)
      card.append(
        line(
          node("p", t.state === 2n ? "К возврату" : "Призовой фонд"),
          node("strong", eth(t.pool), "good"),
        ),
      );
    if (t.state === 0n) {
      if (joined) card.append(node("strong", "Вы участвуете", "good"));
      else if (!full)
        card.append(action("Участвовать", () => send(() => contract.join(t.id, { value: t.fee }))));
      card.append(sponsorForm(t));
      if (account === owner) {
        if (t.players.length >= 2) card.append(awardForm(t));
        else card.append(node("p", "Для выдачи приза нужны два участника.", "cardsmall"));
        card.append(
          action(
            "Отменить турнир",
            () => {
              if (confirm("Отменить турнир и открыть возвраты?")) send(() => contract.cancel(t.id));
            },
            "soft",
          ),
        );
      }
    } else if (t.state === 1n) {
      card.append(node("strong", "Победитель · " + short(t.winner), "good"));
    } else if (account) {
      const value = await contract.contributions(t.id, account);
      if (value) card.append(action("Вернуть " + eth(value), () => send(() => contract.refund(t.id))));
    }
    cards.push(card);
  }
  $("count").textContent = cards.length;
  $("cards").replaceChildren(
    ...(cards.length
      ? cards
      : [
          node(
            "p",
            mine ? "Вы ещё не зарегистрированы." : "Организатор пока не создал турниры.",
            "empty",
          ),
        ]),
  );
}
