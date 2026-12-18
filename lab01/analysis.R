# Вариант 30. Запуск из lab01. Если access.log отсутствует, используем обезличенную копию.
input <- if (file.exists("access.log")) "access.log" else "access.log.gz"
lines30 <- readLines(input, encoding="UTF-8")
rx <- '^\\S+ - - \\[([0-9]+)/May/2015:([0-9]+):([0-9]+):([0-9]+) [+]04:00\\] "[A-Z]+ /([a-z]+)\\.phtml(?:[?]id_book=([0-9]+))? HTTP 1[.]1" 200 [0-9]+ (ID[0-9]+)$'
stopifnot(all(grepl(rx,lines30,perl=TRUE)))
fields <- strsplit(sub(rx, "\\1,\\2,\\3,\\4,\\5,\\6,\\7", lines30, perl=TRUE), ",", fixed=TRUE)
m <- do.call(rbind,fields)
# Секунды от начала мая в часовом поясе журнала
events <- data.frame(id=m[,7], sec=(((as.integer(m[,1])-1)*24+as.integer(m[,2]))*60+
                     as.integer(m[,3]))*60+as.integer(m[,4]), page=m[,5], book=as.integer(m[,6]))
stopifnot(all(events$sec>=0 & events$sec<31*86400),
          all((events$page=="addbasket")==!is.na(events$book)))
write.csv(events,"events.csv",row.names=FALSE,na="")
pages <- table(events$id)
hours <- unique(data.frame(id=events$id,hour=events$sec%/%3600))
hourly <- tabulate(hours$hour+1,31*24)
orders <- subset(events,page=="order")
daily <- tabulate(orders$sec%/%86400+1,31)
first <- tapply(events$sec,events$id,min)
wait <- orders$sec-as.numeric(first[orders$id])
stopifnot(all(wait>=0),!anyDuplicated(orders$id))
stats30 <- data.frame(visitors=length(pages), hourly=mean(hourly),buyers=length(unique(orders$id)),
  pages_avg=mean(pages),pages_min=min(pages),pages_max=max(pages),
  seconds_avg=mean(wait),seconds_min=min(wait),seconds_max=max(wait),orders_daily=mean(daily))
print(stats30)
write.csv(stats30,"summary.csv",row.names=FALSE)
write.csv(data.frame(day=1:31,orders=daily),"daily.csv",row.names=FALSE)
png("orders.png",width=1500,height=650,res=150)
par(mar=c(4,4,2,1))
barplot(daily,names.arg=1:31,col="#186865",border=NA,xlab="Май 2015, день месяца",
        ylab="Заказы",las=1,cex.names=0.8,ylim=c(0,max(daily)*1.12))
abline(h=mean(daily),col="#CD532B",lwd=2,lty=2)
dev.off()
adds <- unique(subset(events,page=="addbasket",select=c(id,book)))
baskets <- split(as.character(adds$book),adds$id)
print(c(baskets=length(baskets),books=length(unique(adds$book)),max_size=max(lengths(baskets))))
suppressPackageStartupMessages(library(arules))
tr <- as(baskets,"transactions")
rules30 <- apriori(tr,parameter=list(support=.01,confidence=.6,minlen=2,
                   maxlen=max(lengths(baskets))),control=list(verbose=FALSE))
rules30 <- rules30[quality(rules30)$support>.01 & quality(rules30)$confidence>.6]
rules30 <- sort(rules30,by="confidence")
out30 <- data.frame(rule=labels(rules30),quality(rules30))
print(out30)
write.csv(out30,"rules.csv",row.names=FALSE)
