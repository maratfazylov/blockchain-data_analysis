const $ = (s) => document.querySelector(s),
  icon = (k) => icons[k],
  dlg = $("dialog");
const actions = {
  buy: "Покупка",
  list: "Выставление",
  cancel: "Снятие с продажи",
};
const wears = {
  FN: "Прямо с завода",
  MW: "Немного поношенное",
  FT: "После полевых испытаний",
  WW: "Поношенное",
  BS: "Закалённое в боях",
};
let state,
  data,
  all,
  me = 0,
  slide = 0,
  category = "Все",
  liked = false,
  page,
  busy = false;
let fav = new Set(JSON.parse(localStorage.emberFav || "[]"));
const short = (s) => s.slice(0, 6) + "…" + s.slice(-4);
const money = (n) => n + " ETH";
const find = (id) => all.find((x) => x.id === id);
const btn = (a, t, c = "") =>
  `<button class="${c}" data-cmd="${a}">${t}</button>`;
document
  .querySelectorAll("[data-icon]")
  .forEach((x) => x.insertAdjacentHTML("afterbegin", icon(x.dataset.icon)));
const json = async (path, opt) => {
  const r = await fetch(path, opt);
  const j = await r.json();
  if (!r.ok || j.error) throw Error(j.error || "Ошибка сервера");
  return j;
};
function render() {
  all = data.map((x) => ({ ...x, ...state.items.find((i) => i.id === x.id) }));
  page = ["market", "inventory", "history"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "market";
  document
    .querySelectorAll("nav a")
    .forEach((a) => a.classList.toggle("active", a.hash === "#" + page));
  $("#account").innerHTML =
    icon("wallet") + short(state.accounts[me].address) + icon("chevron-down");
  $("h1").textContent = {
    market: "Маркет скинов",
    inventory: "Мой инвентарь",
    history: "История операций",
  }[page];
  $("#tools").hidden = page === "history";
  const picks = all.filter((x) => +x.price && x.owner !== me);
  const hero = $("#hero");
  hero.hidden = page !== "market" || !picks.length;
  if (!hero.hidden) {
    const x = picks[slide % picks.length];
    hero.innerHTML = `<div class="art"></div><img class="${x.category === "Винтовки" ? "long" : "short"}" src="images/${x.id}.png" alt="${x.weapon}" data-cmd="open:${x.id}"><div class="intro"><strong>${icon("flame")} В ЦЕНТРЕ ВНИМАНИЯ</strong><h2>${x.weapon} <em>/</em> ${x.name}</h2><p>${wears[x.wear]} <b>·</b> CS2</p><div class="offer">${btn("open:" + x.id, "Купить скин " + icon("arrow-up-right"), "primary")}${money(x.price)}</div></div><div class="arrows">${btn("prev", icon("chevron-left") + "<span>Предыдущий</span>")}${btn("next", icon("chevron-right") + "<span>Следующий</span>")}</div>`;
  }
  grid();
}
function grid() {
  const area = $("#grid");
  area.classList.toggle("history", page === "history");
  if (page === "history") {
    $("#count").textContent = state.history.length;
    area.innerHTML =
      state.history
        .map(
          (t) =>
            `<article><img src="images/${t.id}.png" alt=""><div><b>${actions[t.action]} · ${find(t.id).weapon} | ${find(t.id).name}</b><p>Блок №${t.block} · ${short(state.accounts[t.account].address)}</p></div><div>${money(t.price)}<p>Хеш ${short(t.hash)}</p></div>${btn("tx:" + t.hash, "Детали")}</article>`,
        )
        .join("") ||
      "<p>Здесь появятся подтверждённые операции обоих кошельков.</p>";
    return;
  }
  $("#cats").innerHTML = ["Все", "Винтовки", "Ножи", "Перчатки", "Пистолеты"]
    .map((c) => btn("cat:" + c, c, c === category ? "on" : ""))
    .join("");
  $("#likes").classList.toggle("saved", liked);
  const q = $("input[type=search]").value.toLowerCase().trim();
  const list = all
    .filter(
      (x) =>
        (page === "inventory" ? x.owner === me : +x.price > 0) &&
        (category === "Все" || x.category === category) &&
        (!liked || fav.has(x.id)) &&
        (x.weapon + " " + x.name).toLowerCase().includes(q),
    )
    .sort((a, b) => (a.price - b.price) * $("select").value);
  $("#count").textContent = list.length;
  area.innerHTML =
    list
      .map(
        (x) =>
          `<div class="card" style="--tone:${x.color}"><button class="product" data-cmd="open:${x.id}"><small>${x.wear} ${x.owner === me && +x.price ? "· В продаже" : ""}</small><img src="images/${x.id}.png" alt=""><span>${x.weapon}</span><b>${x.name}</b><div class="bottom">${+x.price ? money(x.price) : "Продать"}<i>${icon(x.owner === me ? "tag" : "shopping-cart")}</i></div></button>${btn("fav:" + x.id, icon("heart") + "<span>Избранное</span>", "like " + (fav.has(x.id) ? "saved" : ""))}</div>`,
      )
      .join("") ||
    '<p class="empty">Скинов по этим условиям нет. ' +
      btn("reset", "Сбросить фильтры") +
      "</p>";
}
function modal(title, body) {
  dlg.innerHTML =
    btn("close", icon("x") + "<span>Закрыть</span>", "close") +
    "<h3>" +
    title +
    "</h3>" +
    body +
    '<p id="error"></p>';
  if (!dlg.open) dlg.showModal();
}
function detail(x) {
  const action = x.owner !== me ? "buy" : +x.price ? "cancel" : "list";
  const text = {
    buy: "Оплатить " + money(x.price),
    list: "Выставить на продажу",
    cancel: "Снять с продажи",
  }[action];
  modal(
    x.weapon + " / " + x.name,
    `<img class="preview" src="images/${x.id}.png" alt=""><p>${wears[x.wear]} · Предмет №${x.id}</p><p>Владелец · ${short(state.accounts[x.owner].address)}</p>${action === "list" ? '<label>Цена в ETH <input id="price" inputmode="decimal" value="' + data[x.id - 1].price + '"></label>' : "<h3>" + money(x.price) + "</h3>"}<p>Локальная сеть Hardhat. Только тестовые ETH и учебные предметы. Газ оплачивается отдельно.</p>${btn(action + ":" + x.id, text, "primary")}`,
  );
}
function reset() {
  category = "Все";
  liked = false;
  $("input[type=search]").value = "";
  $("select").value = "0";
  slide = 0;
  render();
}
function receipt(t) {
  modal(
    {
      buy: "Покупка подтверждена",
      list: "Лот выставлен",
      cancel: "Лот снят с продажи",
    }[t.action],
    `<p>${find(t.id).weapon} / ${find(t.id).name} · ${money(t.price)}</p><p>Кошелёк · ${state.accounts[t.account].address}</p><p>Блок №${t.block} · Хеш транзакции</p><code>${t.hash}</code><p>Контракт · ${state.contract}</p>${btn("close", "Готово", "primary")}`,
  );
}
document.onclick = async (e) => {
  const el = e.target.closest("button,[data-cmd]");
  if (!el || busy) return;
  const [cmd, arg] = (el.dataset.cmd || el.id).split(":"),
    id = Number(arg);
  if (cmd === "close") dlg.close();
  if (cmd === "account")
    modal(
      "Тестовый кошелёк",
      state.accounts
        .map((a, i) =>
          btn(
            "switch:" + i,
            `№${i + 1} · ${short(a.address)} · ${Number(a.balance).toFixed(5)} ETH ${i === me ? "✓" : ""}`,
            "acct",
          ),
        )
        .join("") +
        "<p>Смена кошелька переключает участника локальной сделки.</p>",
    );
  if (cmd === "switch") {
    me = id;
    dlg.close();
    reset();
  }
  if (cmd === "help")
    modal(
      "Как это работает?",
      "<p>Выберите скин и подтвердите оплату в тестовых ETH. Смарт-контракт переводит сумму продавцу и меняет владельца предмета.</p><p>В инвентаре можно назначить цену или снять лот. Для покупки своего лота переключитесь на второй кошелёк в шапке.</p><p>История хранит хеши сделок до перезапуска сервера. Инвентарь Steam не затрагивается.</p><code>" +
        state.contract +
        "</code>",
    );
  if (cmd === "reset") reset();
  if (cmd === "cat") {
    category = arg;
    grid();
  }
  if (cmd === "likes") {
    liked = !liked;
    grid();
  }
  if (cmd === "fav") {
    fav.has(id) ? fav.delete(id) : fav.add(id);
    localStorage.emberFav = JSON.stringify([...fav]);
    grid();
  }
  if (cmd === "open") detail(find(id));
  if (cmd === "tx") receipt(state.history.find((t) => t.hash === arg));
  if (cmd === "next" || cmd === "prev") {
    slide +=
      cmd === "next"
        ? 1
        : all.filter((x) => +x.price && x.owner !== me).length - 1;
    render();
  }
  if (Object.hasOwn(actions, cmd)) {
    const price =
      cmd === "list"
        ? $("#price").value.trim().replace(",", ".")
        : find(id).price;
    if (cmd === "list" && (!/^\d+(\.\d{1,18})?$/.test(price) || +price <= 0))
      return ($("#error").textContent = "Введите положительную цену в ETH");
    busy = true;
    el.disabled = true;
    try {
      state = await json("/api/trade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: me, action: cmd, id, price }),
      });
      render();
      receipt(state.history[0]);
    } catch (err) {
      $("#error").textContent = err.message;
      el.disabled = false;
    } finally {
      busy = false;
    }
  }
};
dlg.oncancel = (e) => {
  if (busy) e.preventDefault();
};
$("input").oninput = grid;
$("select").onchange = grid;
window.onhashchange = () => {
  if (state) reset();
};
Promise.all([json("/items.json"), json("/api/state")])
  .then(([d, s]) => {
    data = d;
    state = s;
    render();
  })
  .catch(
    () =>
      ($("#grid").textContent =
        "Сервер недоступен. Запустите npm start и обновите страницу."),
  );
