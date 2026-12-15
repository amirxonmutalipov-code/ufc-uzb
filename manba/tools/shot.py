import sys,json
from playwright.sync_api import sync_playwright
# usage: shot.py html w h  js1 out1 [js2 out2...]
a=sys.argv
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page(viewport={'width':int(a[2]),'height':int(a[3])});pg.on('console',lambda m:print('C',m.text[:600]));pg.on('pageerror',lambda e:print('ERR',str(e)[:900]))
    pg.goto('file://'+a[1]);pg.wait_for_function('window.ready',timeout=60000)
    for i in range(4,len(a),2):
        r=pg.evaluate(a[i]); 
        if r is not None: print(json.dumps(r)[:1500])
        if a[i+1]!='-': pg.screenshot(path=a[i+1],type='jpeg',quality=85)
    b.close()
