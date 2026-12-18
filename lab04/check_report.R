# Только арифметическая проверка таблицы 1 из отчёта. Модель не обучается.
classes <- c("Спорт", "Экономика", "Наука и техника")
cm <- matrix(c(20, 0, 0,
               0, 18, 2,
               1, 1, 18), byrow = TRUE, nrow = 3,
             dimnames = list(Факт = classes, Прогноз = classes))
precision <- diag(cm) / colSums(cm)
recall <- diag(cm) / rowSums(cm)
f1 <- 2 * precision * recall / (precision + recall)
accuracy <- sum(diag(cm)) / sum(cm)
print(cm)
print(round(cbind(precision, recall, f1), 3))
print(c(accuracy = accuracy, macro_F1 = mean(f1),
        baseline = max(rowSums(cm)) / sum(cm)))
stopifnot(sum(diag(cm)) == 56, sum(cm) == 60, round(mean(f1), 3) == 0.933)
