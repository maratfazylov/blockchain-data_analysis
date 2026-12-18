WITH visitors AS (
  SELECT id, COUNT(*) AS pages, MIN(sec) AS entered,
         MIN(CASE WHEN page='order' THEN sec END) AS ordered
  FROM events GROUP BY id
)
SELECT COUNT(*) AS visitors,
 (SELECT COUNT(*) FROM (SELECT DISTINCT id,sec/3600 FROM events))/744.0 AS hourly,
 COUNT(ordered) AS buyers, AVG(pages) AS pages_avg, MIN(pages) AS pages_min,
 MAX(pages) AS pages_max, AVG(ordered-entered) AS seconds_avg,
 MIN(ordered-entered) AS seconds_min, MAX(ordered-entered) AS seconds_max,
 (SELECT COUNT(*) FROM events WHERE page='order')/31.0 AS orders_daily
FROM visitors;

WITH items AS (SELECT DISTINCT id,book FROM events WHERE page='addbasket'),
freq AS (SELECT book, COUNT(*) AS n FROM items GROUP BY book),
total AS (SELECT COUNT(DISTINCT id) AS n FROM items),
pairs AS (
 SELECT a.book AS x,b.book AS y,COUNT(*) AS n FROM items a
 JOIN items b ON a.id=b.id AND a.book<>b.book GROUP BY a.book,b.book
)
SELECT printf('{%d} => {%d}',x,y) AS rule, p.n*1.0/t.n AS support,
 p.n*1.0/a.n AS confidence, a.n*1.0/t.n AS coverage,
 p.n*1.0*t.n/a.n/b.n AS lift,p.n AS count
FROM pairs p JOIN freq a ON a.book=x JOIN freq b ON b.book=y CROSS JOIN total t
WHERE p.n*100>t.n AND p.n*5>a.n*3 ORDER BY confidence DESC;
