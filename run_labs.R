# Из корня проекта запустите Rscript run_labs.R или source("run_labs.R")
run_lab <- function(folder, script, figure) {
  old <- setwd(folder)
  on.exit(setwd(old))
  message(">>> ", folder)
  source(script, local = new.env(), encoding = "UTF-8")
  stopifnot(file.size(figure) > 0)
  message("OK  ", folder, "/", figure)
}
if (!requireNamespace("maps", quietly = TRUE))
  stop('Для карты сначала выполните install.packages("maps") в консоли R')
run_lab("lab02", "lab02.R", "heritage_map.png")
run_lab("lab03", "analysis.R", "quality.png")
run_lab("lab04", "analysis.R", "terms.png")
