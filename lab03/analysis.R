# Запуск из папки со скриптом. install.packages("XML")
if ("--collect" %in% commandArgs(trailingOnly=TRUE)) {
library(XML)
options(timeout = 60)
dir.create("html", showWarnings = FALSE)
base <- "https://auto.drom.ru/kia/rio/"
query <- "?minyear=2012&maxyear=2016&fueltype=1&unsold=1"
urls <- paste0(base, c("", paste0("page", 2:6, "/")), query)
# Кэш сохраняет исходную выборку для повторного расчёта.
field <- function(node, key) {
  path <- sprintf('.//*[@data-ftid="%s"]', key)
  paste(xpathSApply(node, paste0(path, '//text()[not(',
    'ancestor::style or ancestor::script)]'), xmlValue),
    collapse = " ")
}
extract <- function(x, pattern) {
  z <- regmatches(x, regexec(pattern, x, perl = TRUE))[[1]]
  if (length(z) > 1) z[2] else NA_character_
}
digits <- function(x) as.numeric(gsub("[^0-9]", "", x))
parse_card <- function(node) {
  title <- field(node, "bull_title")
  desc <- field(node, "component_inline-bull-description")
  link <- xpathSApply(node, './/*[@data-ftid="bull_title"]/@href')
  alt <- xpathSApply(node, './/img/@alt')
  data.frame(url = if(length(link)) link[1] else NA_character_,
    title, description = desc,
    image_alt = if(length(alt)) alt[1] else "",
    year = as.numeric(extract(title, ", ([0-9]{4})")),
    price = digits(field(node, "bull_price")),
    km = digits(extract(desc, "([0-9 ]+) км")),
    engine = as.numeric(extract(desc, "([0-9]+[.][0-9]+) л")),
    automatic = if(grepl("автомат|АКПП", desc)) 1 else
      if(grepl("механика", desc)) 0 else NA_real_,
    location = field(node, "bull_location"))
}
parts <- lapply(seq_along(urls), function(i) {
  file <- sprintf("html/page_%02d.html", i)
  if (!file.exists(file)) {
    tmp <- paste0(file, ".part")
    download.file(urls[i], tmp, mode = "wb", method = "libcurl")
    stopifnot(file.rename(tmp, file))
    Sys.sleep(2)
  }
  doc <- htmlParse(file, encoding = "windows-1251")
  nodes <- getNodeSet(doc, '//*[@data-ftid="bulls-list_bull"]')
  stopifnot(length(nodes) > 0)
  do.call(rbind, lapply(nodes, parse_card))
})
raw <- do.call(rbind, parts)
write.csv(raw, "raw.csv", row.names = FALSE, fileEncoding = "UTF-8")
unique_ads <- raw[!is.na(raw$url) & !duplicated(raw$url), ]
keep <- with(unique_ads, grepl("^Kia Rio,", title) &
  grepl("^Седан Kia Rio", image_alt) &
  grepl("бензин", description) & grepl("передний", description) &
  year >= 2012 & year <= 2016 & engine %in% c(1.4, 1.6) &
  price > 0 & km > 0 & !is.na(automatic))
d <- unique_ads[which(keep), ]
d <- d[complete.cases(d[c("year", "price", "km", "engine")]), ]
d <- d[order(d$url), ]
stopifnot(nrow(d) > 50)

  write.csv(d[c("url","year","price","km","engine","automatic")], "sample.csv", row.names=FALSE)
  cat("Карточки / уникальные / отобранные", nrow(raw), nrow(unique_ads), nrow(d), "\n")
}
d <- read.csv("sample.csv")
stopifnot(nrow(d)>50, !anyDuplicated(d$url), all(complete.cases(d)), all(d$year %in% 2012:2016),
          all(d$price>0), all(d$km>0), all(d$automatic %in% 0:1), all(d$engine %in% c(1.4,1.6)))
d <- d[order(d$url), ]
d$price_k <- d$price / 1000
d$km_k <- d$km / 1000
d$year_c <- d$year - 2014
d$engine16 <- as.integer(d$engine == 1.6)
set.seed(2026)
idx <- sample(seq_len(nrow(d)), floor(0.8 * nrow(d)))
train <- d[idx, ]
test <- d[-idx, ]
fit <- lm(price_k ~ year_c + km_k + automatic + engine16,
          data = train)
pred <- predict(fit, newdata = test)
score <- function(actual, pred) c(
  MAE = mean(abs(actual - pred)),
  RMSE = sqrt(mean((actual - pred)^2)),
  R2 = 1 - sum((actual - pred)^2) /
    sum((actual - mean(actual))^2))
metrics <- rbind(Regression = score(test$price_k, pred),
  Mean = score(test$price_k, rep(mean(train$price_k), nrow(test))))
example <- data.frame(year_c = 0, km_k = 150,
                      automatic = 1, engine16 = 1)
forecast <- predict(fit, example, interval = "prediction")
sink("results.txt")
cat("Число объявлений", nrow(d), "\n")
cat("Обучение / тест:", nrow(train), nrow(test), "\n")
print(summary(d[c("year", "price_k", "km_k")]))
print(table(d$automatic)); print(table(d$engine))
print(summary(fit)); print(metrics); print(forecast)
cat("Корреляции факторов:\n")
print(cor(train[c("year_c", "km_k", "automatic", "engine16")]))
cat("Максимум Cook / число выше 4/n:\n")
print(c(max(cooks.distance(fit)),
        sum(cooks.distance(fit) > 4 / nrow(train))))
print(sessionInfo())
sink()
d$sample <- ifelse(seq_len(nrow(d)) %in% idx, "train", "test")
write.csv(d, "cars.csv", row.names = FALSE, fileEncoding = "UTF-8")
write.csv(metrics, "metrics.csv")
write.csv(coef(summary(fit)), "coefficients.csv")
write.csv(forecast, "forecast.csv", row.names = FALSE)
write.csv(data.frame(test$url, actual = test$price_k, pred),
          "predictions.csv", row.names = FALSE)
# Два графика в одном рисунке для проверки качества.
png("quality.png", width = 2100, height = 1000, res = 220)
par(mfrow = c(1, 2), mar = c(4.5, 4.7, 2.2, 1), family = "serif")
lim <- range(c(test$price_k, pred))
plot(test$price_k, pred, xlim = lim, ylim = lim, pch = 16,
     xlab = "Цена объявления, тыс. руб.",
     ylab = "Прогноз, тыс. руб.", main = "Тестовая выборка")
abline(0, 1, lty = 2)
plot(fitted(fit), residuals(fit), pch = 16,
     xlab = "Прогноз, тыс. руб.", ylab = "Остаток, тыс. руб.",
     main = "Остатки на обучении")
abline(h = 0, lty = 2)
dev.off()
