# Запуск из папки скрипта. Зависимости устанавливаются один раз:
# install.packages(c("XML", "tm", "SnowballC"))

options(timeout = 240)
Sys.setlocale("LC_TIME", "C")
classes <- c("Спорт", "Экономика", "Наука и техника")
# Кэш признаков позволяет повторить расчёт без исходных статей.
if (file.exists("features.rds")) {
  state <- readRDS("features.rds")
} else {
  library(XML)
  library(tm)
  library(SnowballC)
  dir.create("rss", showWarnings = FALSE)
  topics <- c("sport", "economics", "science")
  base <- "https://lenta.ru/rss/google-newsstand/"
  node_text <- function(n, path) {
    paste(xpathSApply(n, path, xmlValue), collapse = " ")
  }
  parts <- lapply(topics, function(topic) {
    file <- paste0("rss/", topic, ".xml")
    if (!file.exists(file)) {
      temporary <- tempfile(tmpdir = "rss")
      download.file(paste0(base, topic, "/"), temporary,
                    method = "libcurl", mode = "wb")
      stopifnot(file.rename(temporary, file))
      Sys.sleep(2)
    }
    doc <- xmlParse(file, encoding = "UTF-8")
    nodes <- getNodeSet(doc, "//item")
    stopifnot(length(nodes) > 0)
    do.call(rbind, lapply(nodes, function(n) {
      html <- node_text(n, './*[local-name()="encoded"]')
      page <- htmlParse(paste0("<html><body>", html,
                         "</body></html>"), asText = TRUE,
                        encoding = "UTF-8")
      body <- node_text(page, "//body//p")
      stopifnot(nchar(body) > 0)
      data.frame(url = node_text(n, "./link"),
        category = node_text(n, "./category"),
        published = node_text(n, "./pubDate"),
        text = paste(node_text(n, "./title"), body))
    }))
  })
  d <- do.call(rbind, parts)
  n_raw <- nrow(d)
  d$text <- gsub("https?://[^[:space:]]+", " ", d$text)
  d$text <- chartr("ё", "е", tolower(d$text))
  d$text <- gsub("[^а-я ]", " ", d$text)
  d$text <- trimws(gsub(" +", " ", d$text))
  d <- d[!duplicated(d$url) & !duplicated(d$text), ]
  d <- d[nchar(d$text) > 0 & d$category %in% classes, ]
  d$time <- as.POSIXct(d$published, tz = "UTC",
                       format = "%a, %d %b %Y %H:%M:%S %z")
  stopifnot(!anyNA(d$time))
  sw <- unique(chartr("ё", "е", stopwords("russian")))
  tokens <- lapply(strsplit(d$text, " "), function(w) {
    w <- w[nchar(w) >= 3 & !w %in% sw]
    wordStem(w, language = "russian")
  })
  d$tokens <- lengths(tokens)
  stopifnot(all(d$tokens > 0))
  # Новейшие 20% каждой рубрики — тест, остальные — обучение.
  test <- unlist(lapply(classes, function(cl) {
    ii <- which(d$category == cl)
    ii <- ii[order(d$time[ii], d$url[ii], decreasing = TRUE)]
    head(ii, ceiling(length(ii) * 0.2))
  }))
  stopifnot(all(table(factor(d$category, classes)) >= 5))
  train <- setdiff(seq_len(nrow(d)), test)
  df <- table(unlist(lapply(tokens[train], unique)))
  vocab <- sort(names(df)[df >= 2 & df <= 0.9 * length(train)])
  corpus <- VCorpus(VectorSource(vapply(tokens, paste, "",
                                        collapse = " ")))
  dtm <- DocumentTermMatrix(corpus, control = list(
    dictionary = vocab, wordLengths = c(1, Inf),
    weighting = weightTf))
  X <- as.matrix(dtm)
  d$text <- NULL
  d$sample <- ifelse(seq_len(nrow(d)) %in% test, "test", "train")
  state <- list(d = d, X = X, train = train, test = test,
                n_raw = n_raw, n_stop = length(sw))
  saveRDS(state, "features.rds", version = 3)
}
d <- state$d; X <- state$X
train <- state$train; test <- state$test
stopifnot(length(train) > 0, length(test) > 0)
# Мультиномиальный наивный Байес, сглаживание Лапласа alpha=1.
counts <- t(vapply(classes, function(cl) {
  colSums(X[train[d$category[train] == cl], , drop = FALSE])
}, numeric(ncol(X))))
prob <- (counts + 1) / (rowSums(counts) + ncol(X))
prior <- as.numeric(table(factor(d$category[train], classes)))
prior <- prior / sum(prior)
scores <- X[test, , drop = FALSE] %*% t(log(prob))
scores <- sweep(scores, 2, log(prior), "+")
pred <- classes[max.col(scores, ties.method = "first")]
truth <- d$category[test]
cm <- table(Факт = factor(truth, classes),
            Прогноз = factor(pred, classes))
precision <- ifelse(colSums(cm) > 0, diag(cm) / colSums(cm), 0)
recall <- diag(cm) / rowSums(cm)
f1 <- ifelse(precision + recall > 0,
             2 * precision * recall / (precision + recall), 0)
metrics <- data.frame(category = classes, precision, recall, f1)
accuracy <- mean(pred == truth)
baseline <- mean(truth == classes[which.max(prior)])
# Характерные основы: логарифм отношения вероятностей.
top <- lapply(seq_along(classes), function(k) {
  other <- colSums(counts[-k, , drop = FALSE])
  other <- (other + 1) / (sum(other) + ncol(X))
  value <- log(prob[k, ] / other)
  support <- colSums(X[train[d$category[train] == classes[k]],
                       , drop = FALSE] > 0)
  value[support < 3] <- -Inf
  head(sort(value[is.finite(value)], decreasing = TRUE), 4)
})
sink("results.txt", split = TRUE)
cat("Загружено / оставлено:", state$n_raw, nrow(d), "\n")
print(table(d$category, d$sample))
cat("Стоп-слов / признаков:", state$n_stop, ncol(X), "\n")
print(aggregate(time ~ category, d, function(x) format(range(x), tz = "UTC", usetz = TRUE)))
print(summary(d$tokens)); print(cm); print(metrics)
cat("Accuracy / macro-F1 / baseline:", accuracy, mean(f1), baseline)
cat("\nПустых тестовых векторов:", sum(rowSums(X[test, ]) == 0))
cat("\nПокрытие токенов теста:", sum(X[test, ]) / sum(d$tokens[test]))
cat("\nХарактерные основы:\n"); print(setNames(top, classes))
print(sessionInfo())
sink()
write.csv(d, "documents.csv", row.names = FALSE, fileEncoding = "UTF-8")
write.csv(as.matrix(cm), "confusion.csv", fileEncoding = "UTF-8")
write.csv(metrics, "metrics.csv", row.names = FALSE, fileEncoding = "UTF-8")
write.csv(data.frame(url = d$url[test], truth, pred),
          "predictions.csv", row.names = FALSE, fileEncoding = "UTF-8")
# Вклад основ в ошибочный выбор относительно истинного класса.
errors <- lapply(which(pred != truth), function(i) {
  delta <- X[test[i], ] * (log(prob[match(pred[i], classes), ]) -
                            log(prob[match(truth[i], classes), ]))
  z <- head(sort(delta[delta > 0], decreasing = TRUE), 5)
  paste(names(z), round(z, 2), collapse = ", ")
})
write.csv(data.frame(url = d$url[test][pred != truth],
                     evidence = as.character(unlist(errors, use.names = FALSE))),
          "errors.csv", row.names = FALSE, fileEncoding = "UTF-8")
png("terms.png", width = 2100, height = 1200, res = 220)
par(mfrow = c(3, 1), mar = c(3.8, 8, 2.1, 1), family = "serif")
for (k in seq_along(classes)) {
  z <- rev(top[[k]])
  barplot(z, horiz = TRUE, las = 1, col = "gray45", border = NA,
          main = classes[k], xlim = c(0, max(unlist(top)) * 1.05))
}
mtext("Логарифм отношения вероятностей основы", side = 1, line = 2.6)
dev.off()
