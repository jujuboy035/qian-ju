# Offline Japanese municipality lookup

Source: 国土数値情報（行政区域データ）, 国土交通省, 2021-01-01.
https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-v3_1.html

GeoJSON prepared/simplified by SmartNews Media Research Institute:
https://github.com/smartnews-smri/japan-topography
Original file: data/municipality/geojson/s0010/N03-21_210101.json
Terms and attribution: https://nlftp.mlit.go.jp/ksj/other/agreement.html

Further processed for 朝夕小记: coordinates rounded to five decimals,
bounding boxes added, designated-city wards grouped by parent city, and
Tokyo's 23 special wards grouped as 東京. Other Tokyo municipalities remain
separate. Dataset has simplified borders; coastal points, points on islands
missing from the source, overseas points or uncertain matches remain unresolved.
No nearest-city approximation and no external coordinate queries are performed.
No coordinates are retained in derived place-city records.

Rebuild with `python scripts/prepare-city-boundaries.py /path/to/N03-21_210101.json`.
