const $ = (id) => document.getElementById(id);
const shapes = {
  book: "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15",
  heart: "M12 21 3.8 13A5.9 5.9 0 0 1 12 4.7 5.9 5.9 0 0 1 20.2 13Z",
  bag: "M4 7h16l1 14H3L4 7zM8 9V6a4 4 0 0 1 8 0v3",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l6 6",
  filter:
    "M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
  sort: "M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4",
  down: "M6 9l6 6 6-6",
  plus: "M4 12h16M12 4v16",
  x: "M5 5l14 14M19 5 5 19",
  yes: "M4 12l5 5L20 6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  bowl: "M2 10h20q-1 10-10 10T2 10ZM8 21h8M8 6q-2-1 0-4m5 4q-2-1 0-4m4 5 5-5",
  plate: "M2 19h20M3 16a9 9 0 0 1 18 0ZM12 7V4m-2 0h4",
  leaf: "M20 3C14 6 4 2 4 13c0 11 19 9 16-10ZM2 22 15 10",
  cup: "M5 7h14l-2 15H7ZM13 7l2-5h5M7 12h11",
  cake: "M2 11l13-8q6 2 7 8v9H2zM2 11h20M2 16q3-3 6 0t6 0 8 0",
  sandwich:
    "M2 10a10 7 0 0 1 20 0ZM2 14q3-2 6 0t6 0 8 0M3 18h18q0 3-4 3H7q-4 0-4-3Z",
  fork: "M6 3v6m-4-6v5q0 4 4 4t4-4V3M6 12v9m13 0V3q-6 3-5 11h5",
};
function icon(n, w = 19) {
  return (
    '<svg aria-hidden="true" width="' +
    w +
    '" height="' +
    w +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    shapes[n] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("[data-i]")
  .forEach(
    (x) => (x.outerHTML = icon(x.dataset.i, x.dataset.i == "down" ? 14 : 20)),
  );
const pictures = {
  Курица: "poultry_leg",
  Яйца: "egg",
  Помидоры: "tomato",
  Паста: "spaghetti",
  Авокадо: "avocado",
  Картофель: "potato",
  Огурцы: "cucumber",
  Брокколи: "broccoli",
  Моцарелла: "cheese_wedge",
  Фета: "cheese_wedge",
  Пармезан: "cheese_wedge",
  Базилик: "herb",
  Чеснок: "garlic",
  Лук: "onion",
  Говядина: "cut_of_meat",
  Молоко: "glass_of_milk",
  Рис: "cooked_rice",
  Морковь: "carrot",
  Капуста: "leafy_green",
  Грибы: "mushroom",
  Креветки: "shrimp",
  Лимон: "lemon",
  Хлеб: "bread",
  Бананы: "banana",
  Манго: "mango",
  Ананас: "pineapple",
  Шоколад: "chocolate_bar",
  "Сливочное масло": "butter",
  "Болгарский перец": "bell_pepper",
};
const cats = {
  Все: "grid",
  Горячее: "plate",
  Салаты: "leaf",
  Супы: "bowl",
  Закуски: "sandwich",
  Десерты: "cake",
  Напитки: "cup",
};
const pic = (k) =>
  pictures[k] ? '<img alt="" src="icons/' + pictures[k] + '.png">' : "";
const modal = $("modal"),
  query = $("query"),
  suggest = $("suggest");
let ranking = [],
  pantry = [],
  favorites = [],
  cart = [],
  catalog = [],
  products = [],
  category = "",
  minutes = 0,
  exclude = "",
  ready = false,
  saved = false,
  serial = 0,
  notice,
  chain = Promise.resolve();
const dish = (id) => catalog.find((x) => x.id === id);
const diff = (r) =>
  Object.keys(r.ingredients).filter((k) => !pantry.includes(k));
function toggle(a, k) {
  if (a.includes(k)) a.splice(a.indexOf(k), 1);
  else a.push(k);
}
function toast(t) {
  clearTimeout(notice);
  $("toast").textContent = t;
  notice = setTimeout(() => ($("toast").textContent = ""), 2800);
}
async function api(url, data) {
  const r = await fetch(
    "/api/" + url,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!r.ok) throw Error("API " + r.status);
  return r.json();
}
function persist() {
  const state = JSON.parse(JSON.stringify({ pantry, favorites, cart }));
  chain = chain
    .then(() => api("store", state))
    .catch(() => toast("Не удалось сохранить. Проверьте сервер."));
  render();
}
function reset() {
  minutes = 0;
  exclude = "";
  ready = false;
  category = "";
  $("order").value = "match";
}
function navigate(f) {
  saved = f;
  reset();
  render();
  window.scrollTo(0, 0);
}
function home() {
  navigate(false);
}
function fav(id, inside = false) {
  toggle(favorites, id);
  persist();
  if (inside) render().then(() => detail(id));
}
function heart(id, inside = false) {
  const liked = favorites.includes(id);
  return (
    '<button class="heart ' +
    (liked ? "liked" : "") +
    '" aria-label="' +
    (liked ? "Убрать из избранного" : "В избранное") +
    '" onclick="fav(' +
    id +
    "," +
    inside +
    ')">' +
    icon("heart", 21) +
    "</button>"
  );
}
function tag(k, quick = false) {
  let on = pantry.includes(k);
  return `<button class="tag ${on ? "on" : ""}" aria-pressed="${on}" onclick="choose('${k}')">${pic(k)}${k}${on ? icon("x", 14) : ""}</button>`;
}
function choose(k) {
  toggle(pantry, k);
  cart = cart.filter((x) => !pantry.includes(x));
  query.value = "";
  suggest.hidden = true;
  persist();
  if ($("picklist")) listPicker();
}
function clearFood() {
  pantry = [];
  persist();
  if ($("picklist")) listPicker();
}
async function render() {
  const token = ++serial;
  $("nf").textContent = favorites.length || "";
  $("nc").textContent = cart.length;
  $("mainNav").classList.toggle("active", !saved);
  $("favNav").classList.toggle("active", saved);
  $("quick").innerHTML = Object.keys(pictures)
    .slice(0, 5)
    .map((k) => tag(k, true))
    .join("");
  $("chosen").hidden = !pantry.length;
  $("chosen").innerHTML =
    "<strong>В наличии</strong>" +
    pantry.map((k) => tag(k)).join("") +
    '<button onclick="clearFood()">Очистить</button>';
  $("heading").textContent = saved
    ? "Избранное"
    : pantry.length
      ? "Подборка для вас"
      : "Все рецепты";
  $("tabs").innerHTML = Object.entries(cats)
    .map(
      ([name, i]) =>
        `<button class="${name === (category || "Все") ? "active" : ""}" onclick="category='${name === "Все" ? "" : name}';render()">${icon(i, 17)}${name}</button>`,
    )
    .join("");
  $("nFilters").textContent =
    [ready, minutes, exclude].filter(Boolean).length || "";
  try {
    let rows = await api("pick", {
      pantry,
      favorites,
      category,
      minutes,
      exclude,
      ready,
      saved,
      order: $("order").value,
    });
    if (token !== serial) return;
    ranking = rows;
    $("count").textContent = rows.length;
    $("grid").innerHTML =
      rows
        .map((x) => {
          const r = dish(x.id),
            n = Object.keys(r.ingredients).length;
          return `<article class="card"><img class="food" src="photos/${r.id}.webp" alt=""><div class="time">${icon("clock", 15)}${r.minutes} мин</div><div class="info"><button class="open" onclick="detail(${r.id})">${r.title}</button><div class="meta">${icon("fork", 15)}${r.category}<span>·</span>${pantry.length ? (x.missing.length ? "Есть " + x.found + " из " + n : "<strong>Всё есть</strong>") : n + " " + (n < 5 ? "продукта" : "продуктов")}</div></div>${heart(r.id)}</article>`;
        })
        .join("") || empty();
  } catch (e) {
    toast("Нет связи с программой. Запустите START.bat");
  }
}
function empty() {
  const none = saved && !favorites.length;
  return (
    '<div class="empty"><h3>' +
    (none ? "В избранном пока пусто" : "Нет подходящих блюд") +
    "</h3><p>" +
    (none
      ? "Нажмите на сердечко на карточке рецепта."
      : "Снимите ограничения или добавьте продукты.") +
    '</p><button class="green" onclick="' +
    (none ? "home()" : "reset();render()") +
    '">' +
    (none ? "К рецептам" : "Сбросить фильтры") +
    "</button></div>"
  );
}
function matches(v) {
  const norm = (s) => s.toLowerCase().replaceAll("ё", "е").trim();
  const aliases = {
    томат: "Помидоры",
    курин: "Курица",
    куриц: "Курица",
    яйц: "Яйца",
    макарон: "Паста",
    картош: "Картофель",
    огур: "Огурцы",
    помидор: "Помидоры",
    сыр: "Моцарелла Пармезан Фета",
    филе: "Курица",
    спагет: "Паста",
    орех: "",
    рис: "Рис",
  };
  const q = norm(v);
  return products.filter(
    (k) =>
      norm(k).includes(q) ||
      Object.entries(aliases).some(
        ([a, v]) => q.includes(a) && v.split(" ").includes(k),
      ),
  );
}
function search() {
  let options = matches(query.value).slice(0, 6);
  suggest.hidden = false;
  suggest.innerHTML =
    options
      .map(
        (k) =>
          `<button onclick="choose('${k}')">${pic(k)}${k}${icon(pantry.includes(k) ? "yes" : "plus", 16)}</button>`,
      )
      .join("") || "Такого продукта в каталоге пока нет";
}
query.oninput = query.onfocus = search;
query.onkeydown = (e) => {
  if (e.key === "Enter" && query.value.trim())
    suggest.querySelector("button")?.click();
  if (e.key === "Escape") suggest.hidden = true;
};
document.addEventListener("click", (e) => {
  if (e.target !== query) suggest.hidden = true;
});
$("order").onchange = render;
function show(html) {
  modal.innerHTML =
    '<button class="close" aria-label="Закрыть" onclick="modal.close()">' +
    icon("x") +
    "</button>" +
    html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
modal.addEventListener("click", (e) => {
  if (e.target === modal) {
    const b = modal.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      modal.close();
  }
});
modal.onclose = () => (modal.innerHTML = "");
function picker() {
  show(
    '<div class="pad"><h2>Мои продукты</h2><p>Отметьте, что есть дома. Масло для жарки, вода, соль и перец считаются базовыми продуктами.</p><input id="find" placeholder="Поиск по продуктам" oninput="listPicker()"><div class="options" id="picklist"></div><div class="row"><button onclick="clearFood()">Очистить</button><button class="green" id="apply" onclick="modal.close()">Готово</button></div></div>',
  );
  listPicker();
  $("find").focus();
}
function listPicker() {
  $("picklist").innerHTML =
    matches($("find").value)
      .map((k) => tag(k))
      .join("") || "Ничего не найдено";
  $("apply").textContent = "Готово · " + pantry.length;
}
function filters() {
  show(
    `<div class="pad"><h2>Фильтры</h2><label for="limit">Время приготовления</label><select id="limit"><option value="0">Любое</option>${[10, 15, 20, 30, 40, 60].map((n) => '<option value="' + n + '">До ' + n + " минут</option>").join("")}</select><label for="except">Исключить продукт</label><select id="except"><option value="">Без исключений</option>${products.map((k) => "<option>" + k + "</option>").join("")}</select><label><input id="ready" type="checkbox"> Только из моих продуктов</label><p>Проверяем основной состав без учёта количества. Для проверки аллергенов уточняйте состав всех продуктов.</p><div class="row"><button onclick="reset();modal.close();render()">Сбросить</button><button class="green" onclick="minutes=+$('limit').value;exclude=$('except').value;ready=$('ready').checked;modal.close();render()">Применить</button></div></div>`,
  );
  $("limit").value = minutes;
  $("except").value = exclude;
  $("ready").checked = ready;
}
function why(id) {
  const x = ranking.find((a) => a.id === id);
  if (!x || (!pantry.length && !favorites.length)) return "";
  return `<details><summary>Почему этот рецепт? · ${x.score.toFixed(2).replace(".", ",")} из 100</summary>
 <p>Совпадение продуктов — ${((80 * x.found) / (x.found + x.missing.length)).toFixed(1)} из 80 баллов. Сходство с избранным — ${x.affinity} из 10. Быстрота — ${x.speed} из 10. В режиме рекомендаций блюда без покупок идут первыми.</p></details>`;
}
function detail(id) {
  let r = dish(id),
    missing = diff(r),
    need = missing.filter((k) => !cart.includes(k)),
    has = Object.keys(r.ingredients).length - missing.length;
  show(`<img class="cover" alt="" src="photos/${id}.webp"><div class="pad"><div class="row" style="margin-top:0"><h2>${r.title}</h2>${heart(id, true)}</div>
 <p>${r.category} · ${r.minutes} мин · 2 порции</p>
 <strong>${missing.length ? "В наличии " + has + " из " + Object.keys(r.ingredients).length : "Всё есть, можно готовить!"}</strong>
 ${why(id)}<p class="muted">Отмечайте продукты по мере покупки. Вода, растительное масло, соль и перец — по необходимости.</p>
 ${Object.entries(r.ingredients)
   .map(
     ([k, v]) =>
       `<div class="item"><button class="${missing.includes(k) ? "" : "tick"}" onclick="mark('${k}')">${icon(missing.includes(k) ? "plus" : "yes", 16)}${k}</button><span>${v}</span></div>`,
   )
   .join("")}
 ${missing.length ? (need.length ? `<button class="orange wide" onclick="addMissing(${id})">${icon("bag")} В покупки · ${need.length}</button>` : '<button class="green wide" onclick="shopping()">Всё недостающее в списке</button>') : ""}
 <h3>Как приготовить</h3><ol>${r.steps.map((t) => "<li>" + t + "</li>").join("")}</ol>
 <p class="muted">Время ориентировочное. По мотивам DummyJSON Recipes, № ${id}.</p></div>`);
  window.mark = (k) => {
    let y = modal.scrollTop;
    choose(k);
    render().then(() => {
      detail(id);
      modal.scrollTop = y;
    });
  };
}
function addMissing(id) {
  cart = [...new Set([...cart, ...diff(dish(id))])];
  persist();
  shopping();
}
function shopping() {
  show(
    `<div class="pad"><h2>Список покупок</h2>${cart.length ? "<p>Нажмите на купленный продукт, чтобы перенести его в «В наличии». Количество уточняйте в рецепте.</p>" + cart.map((k) => `<div class="item"><button onclick="choose('${k}');shopping()">${icon("yes", 17)}${k}</button><button aria-label="Удалить ${k}" onclick="toggle(cart,'${k}');persist();shopping()">${icon("x", 16)}</button></div>`).join("") + '<button class="green wide" onclick="buy()">Всё куплено</button>' : '<p>Здесь появятся продукты, которые вы добавите из рецептов.</p><button class="green wide" onclick="modal.close()">К рецептам</button>'}</div>`,
  );
}
function buy() {
  pantry = [...new Set([...pantry, ...cart])];
  cart = [];
  persist();
  modal.close();
  toast("Продукты добавлены. Подборка обновлена");
}
function about() {
  show(
    '<div class="pad"><h2>Как работает подбор?</h2><p>Отметьте продукты через поиск или кнопку «+». Сначала появятся блюда, для которых есть всё необходимое.</p><p>В каждой группе до 80 баллов даёт доля доступных продуктов, до 10 — сходство состава с избранным, ещё до 10 — скорость приготовления. Пока вы ничего не выбрали, показываем исходную подборку.</p><p>Рецепты адаптированы на две порции. Проверьте количество ингредиентов перед готовкой.</p><button class="green wide" onclick="modal.close()">Понятно</button></div>',
  );
}
api("start")
  .then(({ catalog: c, state: s }) => {
    catalog = c;
    products = [...new Set(c.flatMap((r) => Object.keys(r.ingredients)))].sort(
      (a, b) => a.localeCompare(b, "ru"),
    );
    pantry = s.pantry || [];
    favorites = s.favorites || [];
    cart = s.cart || [];
    render();
  })
  .catch(() => toast("Запустите программу через START.bat"));
