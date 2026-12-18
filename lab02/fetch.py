"""Rebuild the compact CSV from the cited revision. Requires lxml."""
import csv
from pathlib import Path
from urllib.request import Request, urlopen

from lxml import html

url = "https://en.wikipedia.org/w/index.php?title=List_of_World_Heritage_in_Danger&oldid=1095521386"
request = Request(url, headers={"User-Agent": "HeritageLab/1.0 (https://github.com/maratfazylov/blockchain-data_analysis)"})
with urlopen(request, timeout=40) as response:
    page = html.fromstring(response.read(), parser=html.HTMLParser(encoding="utf-8"))
table = page.xpath('//table[contains(@class,"wikitable")]')[0]
rows = []
for tr in table.xpath(".//tr[td]"):
    cells = tr.xpath("./td|./th")
    name = cells[0].text_content().strip()
    coords, = cells[2].xpath('.//*[@class="geo"]/text()')
    criteria = cells[3].text_content().strip()
    rows.append((name, "", coords, criteria))
if len(rows) != 52:
    raise ValueError(f"Expected 52 sites, got {len(rows)}")
with Path(__file__).with_name("heritage_2022.csv").open("w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f, quoting=csv.QUOTE_ALL, lineterminator="\n")
    writer.writerow(("Name", "Image", "Location", "Criteria"))
    writer.writerows(rows)
