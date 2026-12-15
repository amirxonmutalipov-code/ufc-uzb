import sys,json
from playwright.sync_api import sync_playwright
# play.py w h  js out ...   ( G = game, run(s) = s soniya o'tkazish, R() = chizish )
a=sys.argv
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
    pg=b.new_page(viewport={'width':int(a[1]),'height':int(a[2])});pg.on('console',lambda m:('GPU stall' in m.text) or print('C',m.text[:900]));pg.on('pageerror',lambda e:print('ERR',str(e.stack)[:900]))
    pg.add_init_script("window.requestAnimationFrame=(o=>f=>window.__stop?0:o(f))(window.requestAnimationFrame)")
    pg.goto('file:///home/claude/mma/dist/index.html');pg.wait_for_function('window.ready',timeout=90000)
    pg.evaluate("window.__stop=1;window.G=__game;G.noRender=true;window.run=(s,until)=>{for(let i=0;i<s*60;i++){G.ses?G.ses.frame(1/60):G.frame(1/60);if(until&&until())return i/60}return s};window.R=()=>{G.ren.render(G.scene,G.W.cam.cam)}")
    for i in range(3,len(a),2):
        r=pg.evaluate(a[i])
        if r is not None: print(json.dumps(r)[:2500])
        if a[i+1]!='-': pg.evaluate('R()'); pg.screenshot(path=a[i+1],type='jpeg',quality=85)
    b.close()
