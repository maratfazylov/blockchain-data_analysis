# install.packages("maps")
library(maps)
# Первая таблица из статьи. Разбиваем текст по
# началу новой строки объекта, сохраняя переносы внутри ячеек.
file <- "heritage_2022.csv"
text <- paste(readLines(file, encoding = "UTF-8"),
              collapse = "\n")
start <- '\n(?="[^"\n]+","",")'
rows <- strsplit(text, start, perl = TRUE)[[1]][-1]
name <- sub('(?s)^"([^"]+)".*$', "\\1", rows, perl = TRUE)
# В ручной выгрузке могут встречаться остатки разметки.
# Ищем десятичную пару «широта; долгота» в строке объекта.
num <- "[+-]?[0-9]+(?:[.][0-9]+)?"
pattern <- paste0("(", num, ")\\s*;\\s*(", num, ")")
pairs <- regmatches(rows, regexec(pattern, rows, perl = TRUE))
stopifnot(all(lengths(pairs) == 3))
latitude <- as.numeric(vapply(pairs, `[`, "", 2))
longitude <- as.numeric(vapply(pairs, `[`, "", 3))
# Тип берём по маркеру в исходном поле Criteria.
type <- '"(Cultural|Natural)\\s*:'
kind <- regmatches(rows, regexec(type, rows, perl = TRUE))
stopifnot(all(lengths(kind) == 2))
kind <- vapply(kind, `[`, "", 2)
kind <- ifelse(kind == "Cultural", "Культурные", "Природные")
sites <- data.frame(name, kind, latitude, longitude)
stopifnot(!anyDuplicated(sites$name),
          all(abs(latitude) <= 90), all(abs(longitude) <= 180))
stopifnot(nrow(sites) == 52, sum(latitude > 0) == 45, sum(latitude < 0) == 7,
          sum(kind == "Культурные") == 36, sum(kind == "Природные") == 16)
counts <- table(sites$kind)
print(cbind(n = counts, percent = round(100 * prop.table(counts), 1)))
cat("Северное полушарие", sum(latitude > 0), "Южное полушарие", sum(latitude < 0), "\n")
write.csv(sites, "heritage_coordinates.csv", row.names = FALSE,
          fileEncoding = "UTF-8")
# Долгота задаёт X, широта задаёт Y.
shape <- ifelse(sites$kind == "Культурные", 17, 16)
ink <- ifelse(shape == 17, "#263D4E", "#297A72")
png("heritage_map.png", width = 2100, height = 1180,
    res = 260, type = if (capabilities("cairo")) "cairo" else getOption("bitmapType"))
par(mar = c(4.1, 5.2, 1.0, 1.0), family = "serif",
    mgp = c(2.1, 0.65, 0), las = 1)
plot(NA, xlim = c(-180, 180), ylim = c(-82, 83), asp = 1,
     axes = FALSE, xlab = "", ylab = "")
map("world", add = TRUE, fill = TRUE,
    col = "#E7E8E6", border = NA)
abline(v = seq(-180, 180, 60), h = seq(-60, 60, 30),
       col = "#CFD6D7", lty = 3)
points(sites$longitude, sites$latitude, pch = shape,
       col = ink, cex = 0.95)
axis(1, at = seq(-180, 180, 60), cex.axis = 0.85)
axis(2, at = seq(-60, 60, 30), cex.axis = 0.85)
box(col = "#647177")
mtext("Долгота, градусы", side = 1, line = 2.4)
mtext("Широта, градусы", side = 2, line = 3.4, las = 0)
legend("bottomleft", c("Культурные", "Природные"),
       pch = c(17, 16), col = c("#263D4E", "#297A72"),
       bg = "white", box.col = "#B7C1C5", cex = 0.9)
dev.off()
