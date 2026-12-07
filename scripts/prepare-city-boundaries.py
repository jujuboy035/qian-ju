"""Build an offline Japanese city lookup from public MLIT administrative areas.
Input: full-country GeoJSON from smartnews-smri/japan-topography (2021).
No user locations are sent to any external service.
"""
import json,sys,os
source=json.load(open(sys.argv[1]))
rows=[];cities={}
for feature in source['features']:
 p=feature['properties'];code=p.get('N03_007')
 if not code: continue
 pref=p['N03_001'];city=p.get('N03_003') if (p.get('N03_003') or '').endswith('市') else p.get('N03_004')
 if not city: continue
 key='JP:'+code[:2]+':'+city
 if pref=='東京都' and code[:3]=='131': city='東京';key='JP:13:tokyo'
 cities[key]={'key':key,'name':city,'prefecture':pref}
 polygons=[feature['geometry']['coordinates']] if feature['geometry']['type']=='Polygon' else feature['geometry']['coordinates']
 for polygon in polygons:
  rings=[[[round(pt[0],5),round(pt[1],5)] for pt in ring] for ring in polygon]
  pts=[pt for ring in rings for pt in ring]
  bounds=[min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)]
  rows.append([key,bounds,rings])
os.makedirs('lib/data',exist_ok=True)
for name,data in [('japan-city-boundaries',rows),('japan-cities',cities)]:
 with open('lib/data/'+name+'.json','w') as out: json.dump(data,out,ensure_ascii=False,separators=(',',':'))
print(len(rows),'polygons;',len(cities),'cities;',os.path.getsize('lib/data/japan-city-boundaries.json'),'bytes')
