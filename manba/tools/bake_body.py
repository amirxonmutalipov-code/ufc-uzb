# MakeHuman (CC0) bazaviy modelidan 12 jangchi tanasini tayyorlaydi -> src/data/bodies.json
import json,os,sys,base64,numpy as np
D='/home/claude/ext/makehuman/makehuman/data/'
V=[];VT=[];F=[];FT=[];G=[];g=''
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt': VT.append([float(x) for x in p[1:3]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f':
        a=[x.split('/') for x in p[1:]]
        F.append([int(x[0])-1 for x in a]);FT.append([int(x[1])-1 for x in a]);G.append(g)
V=np.array(V);VT=np.array(VT)
def tgt(n):
    d=np.zeros_like(V)
    for l in open(D+'targets/'+n+'.target'):
        if l[0]=='#' or not l.strip(): continue
        p=l.split(); d[int(p[0])]+=[float(x) for x in p[1:4]]
    return d
_c={}
def T(n):
    if n not in _c: _c[n]=tgt(n)
    return _c[n]
def sym(n): # chap+o'ng
    a,b=n.split('/'); return T(a+'/l-'+b)+T(a+'/r-'+b)
M='macrodetails/'
def body(b):
    P=V.copy()
    for k,w in b['race'].items(): P+=w*T(M+k+'-male-young')
    m=b.get('muscle',1.);w=b['weight']
    ws=[('averageweight',1-abs(w)),('maxweight' if w>0 else 'minweight',abs(w))]
    for mn,mw in (('maxmuscle',m),('averagemuscle',1-m)):
        for wn,ww in ws:
            c=mw*ww
            if c<1e-3: continue
            P+=c*T(M+f'universal-male-young-{mn}-{wn}')
            P+=c*b.get('ideal',.8)*T(M+f'proportions/male-young-{mn}-{wn}-idealproportions')
            h=b.get('hgt',.2)
            P+=c*abs(h)*T(M+f'height/male-young-{mn}-{wn}-'+('maxheight' if h>0 else 'minheight'))
    for k,w in b['face'].items():
        d=T(k) if os.path.exists(D+'targets/'+k+'.target') else sym(k)
        P+=w*d
    for k,w in b.get('ext',{}).items():
        p1=D+'targets/'+k+'.target'
        if os.path.exists(p1): P+=w*T(k)
        elif os.path.exists(D+'targets/'+k.replace('/','/l-')+'.target'): P+=w*sym(k)
        else: print('YOQ',k)
    bs=b.get('base',1);P+=bs*(.35*sym('armslegs/upperarm-shoulder-muscle-incr')+.3*T('torso/torso-muscle-dorsi-incr')+.25*T('torso/torso-muscle-pectoral-incr'))
    P+=.22*(T('expression/units/caucasian/eye-left-opened-up')+T('expression/units/caucasian/eye-right-opened-up'))
    ar=b.get('arm',0);P+=abs(ar)*(sym('armslegs/lowerarm-scale-vert-'+('incr' if ar>0 else 'decr'))+sym('armslegs/upperarm-scale-vert-'+('incr' if ar>0 else 'decr')))
    return P
rig=json.load(open(D+'rigs/default.mhskel'));W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
def jp(P,b,e='head'): return P[rig['joints'][rig['bones'][b][e]]].mean(0)
bones=['hips','spine','chest','neck','head']+[x+s for s in 'LR' for x in ('clav','uarmA','uarmB','farmA','farmB','hand','thighA','thighB','shin','foot','toe')]
def mapb(n):
    s=n[-1] if n[-2:] in('.L','.R') else ''
    b=n[:-2] if s else n
    if b in('root','pelvis','spine05'): return 'hips'
    if b in('spine04','spine03'): return 'spine'
    if b in('spine02','spine01','breast'): return 'chest'
    if b in('neck01','neck02'): return 'neck'
    r={'clavicle':'clav','shoulder01':'uarmA','upperarm01':'uarmA','upperarm02':'uarmB','lowerarm01':'farmA','lowerarm02':'farmB','wrist':'hand','upperleg01':'thighA','upperleg02':'thighB','lowerleg01':'shin','lowerleg02':'shin','foot':'foot'}
    if b in r: return r[b]+s
    if b.startswith('finger') or b.startswith('metacarpal'): return 'hand'+s
    if b.startswith('toe'): return 'toe'+s
    return 'head'
N=len(V);wm=np.zeros((N,len(bones)));shoulder=np.zeros((N,2))
fing=np.zeros(N)
for bn,l in W.items():
    i=bones.index(mapb(bn))
    for v,w in l:
        wm[v,i]+=w
        if bn.startswith('metacarpal') or (bn.startswith('finger') and '-1.' in bn) or bn.startswith('wrist'): fing[v]+=w
        if bn.startswith('lowerarm02'): fing[v]+=0
# shoulder01 yarmi clavga
for s in 'LR':
    for v,w in W['shoulder01.'+s]:
        wm[v,bones.index('uarmA'+s)]-=.4*w; wm[v,bones.index('clav'+s)]+=.4*w
keep=[i for i,x in enumerate(G) if x=='body' or x=='helper-upper-teeth']
teeth=set(v for i in keep if G[i]!='body' for v in F[i])
for v in teeth: wm[v]=0; wm[v,bones.index('head')]=1
used=sorted(set(v for i in keep for v in F[i])); idx={v:i for i,v in enumerate(used)}
# qo'l mushtga buklash
def rot(ax,a):
    ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def fist(P):
    Q=P.copy()
    for s in '.L','.R':
        w0=jp(P,'wrist'+s);k2=jp(P,'finger2-1'+s);k5=jp(P,'finger5-1'+s);k3=jp(P,'finger3-1'+s)
        across=(k5-k2);fwd=k3-w0;sg=1 if s=='.L' else -1
        # kaft tomoni: bosh barmoq yo'nalishi orqali emas, kross orqali
        palm=np.cross(fwd,across)*sg; palm/=np.linalg.norm(palm)
        X={};d3=jp(P,'finger3-1'+s,'tail')-k3
        for f in '2345':
            M4=np.eye(4);h=jp(P,f'finger{f}-1{s}');d=jp(P,f'finger{f}-1{s}','tail')-h;pr=lambda q:q-palm*(q@palm)
            a0,b0=pr(d),pr(d3);an=np.arctan2(np.cross(a0,b0)@palm,a0@b0)*1.05;M4[:3,:3]=rot(palm,an);M4[:3,3]=h-M4[:3,:3]@h
            for j,a in zip('123',(1.62,1.85,1.0)):
                b=f'finger{f}-{j}{s}';h=jp(P,b);d=jp(P,b,'tail')-h
                ax=np.cross(d,palm)
                ax=ax/np.linalg.norm(ax); R=rot(ax,a);m=np.eye(4);m[:3,:3]=R;m[:3,3]=h-R@h
                M4=M4@m; X[b]=M4.copy()
        M4=np.eye(4);t=jp(P,'finger1-1'+s);
        target=jp(P,'finger3-1'+s)+palm*.22*1.0+(-fwd/np.linalg.norm(fwd))*.1
        for j,a in zip('123',(.55,.6,.9)):
            b=f'finger1-{j}{s}';h=jp(P,b);d=jp(P,b,'tail')-h
            h2=M4[:3,:3]@h+M4[:3,3]; d2=M4[:3,:3]@d
            ax=np.cross(d2,target-h2);R=rot(ax,a);m=np.eye(4);m[:3,:3]=R;m[:3,3]=h2-R@h2
            M4=m@M4;X[b]=M4.copy()
        acc=np.zeros((N,3));tot=np.zeros(N)
        for b,m in X.items():
            for v,w in W[b]: acc[v]+=w*(m[:3,:3]@P[v]+m[:3,3]);tot[v]+=w
        Q=np.where(tot[:,None]>0,acc+(1-tot)[:,None]*P,Q) if False else np.where((tot>0)[:,None],acc+(1-tot)[:,None]*P,Q)
    return Q
A0=[set() for _ in range(N)]
for i in keep:
    f=F[i]
    for k in range(4): A0[f[k]].add(f[(k+1)%4]);A0[f[(k+1)%4]].add(f[k])
from scipy.sparse import csr_matrix,diags
_r=[(i,j) for i in used for j in A0[i]];_m=csr_matrix((np.ones(len(_r)),tuple(zip(*_r))),shape=(N,N));_m=diags(1/np.maximum(np.asarray(_m.sum(1)).ravel(),1))@_m
bw=wm[:,[bones.index(b) for b in bones if not any(k in b for k in('head','hand','foot','toe'))]].sum(1)
for _ in range(4): bw=_m@bw
def define(P,J,k):
    # mushak relyefini kuchaytirish: silliq sirtdan farqni oshirish + qorin mushaklari
    Q=P.copy()
    for _ in range(16): Q[used]=(_m@Q)[used]
    d=P-Q; l=np.linalg.norm(d,axis=1,keepdims=True); d*=np.minimum(1,.014/np.maximum(l,1e-9))
    P=P+d*k*bw[:,None]
    y0=J['hips'][1]+.075;y1=J['chest'][1]+.085;t=(P[:,1]-y0)/(y1-y0);x=np.abs(P[:,0]);zf=P[:,2]>J['chest'][2]+.04
    rows=np.abs(np.sin(np.pi*np.clip(t,0,1)**.92*3.5))**.55; col=np.clip(np.sin(np.pi*np.clip(x/.078,0,1)),0,1)**.6
    env=np.clip(t/.12,0,1)*np.clip((1-t)/.12,0,1)*zf*(wm[:,[bones.index('spine'),bones.index('chest'),bones.index('hips')]].sum(1)>.9)
    P[:,2]+=env*(rows*col-.45)*.0085*k
    return P
C,A,AF=({'caucasian':1},{'asian':1},{'african':1})
mix=lambda c,a,f:{'caucasian':c,'asian':a,'african':f}
B=json.load(open('tools/bodies_def.json'))
out={'bones':bones,'variants':{}}
def joints(P):
    J={'hips':(jp(P,'upperleg01.L')+jp(P,'upperleg01.R'))/2,'spine':jp(P,'spine04'),'chest':jp(P,'spine02'),'neck':jp(P,'neck01'),'head':jp(P,'neck03')}
    for s in 'LR':
        e='.'+s
        J.update({'clav'+s:jp(P,'clavicle'+e),'uarmA'+s:jp(P,'upperarm01'+e),'farmA'+s:jp(P,'lowerarm01'+e),'hand'+s:jp(P,'wrist'+e),'thighA'+s:jp(P,'upperleg01'+e),'shin'+s:jp(P,'lowerleg01'+e),'foot'+s:jp(P,'foot'+e),'toe'+s:jp(P,'toe2-1'+e),'knuckle'+s:(jp(P,'finger3-1'+e)+jp(P,'finger2-1'+e))/2,'toeTip'+s:jp(P,'toe2-3'+e,'tail')})
    for s in 'LR':
        J['uarmB'+s]=(J['uarmA'+s]+J['farmA'+s])/2;J['farmB'+s]=(J['farmA'+s]+J['hand'+s])/2;J['thighB'+s]=(J['thighA'+s]+J['shin'+s])/2
    for s in 'LR': J['eye'+s]=jp(P,'eye.'+s)
    return J
eyeV={s:sorted(set(v for i,x in enumerate(G) if x==f'helper-{s.lower()}-eye' for v in F[i])) for s in 'LR'}
P0=None
allP={}
for k,b in B.items():
    b['race']=dict(zip(('caucasian','asian','african'),b['race']))
    P=fist(body(b));
    foot=P[used][:,1].min();P[:,1]-=foot
    top=P[used][:,1].max();sc=b['height']/100/top;P*=sc
    J=joints(P);P=define(P,J,b.get('cut',1.0))
    er=np.mean([np.linalg.norm(P[eyeV[s]]-P[eyeV[s]].mean(0),axis=1).max() for s in 'LR'])
    ec={s:P[eyeV[s]].mean(0).tolist() for s in 'LR'}
    Q=np.round(P[used]*10000).astype('<i2')
    reach=sum(np.linalg.norm(J[a+'L']-J[c+'L']) for a,c in(('uarmA','farmA'),('farmA','hand')))
    print(k,b['height'],'reach est',round(2*(reach+abs(J['uarmAL'][0])+.19),2),'pelvis',J['hips'][1].round(3),'eye r',er.round(4))
    out['variants'][k]={'pos':base64.b64encode(Q.tobytes()).decode(),'joints':{a:np.round(v,4).tolist() for a,v in J.items()},'eye':{a:np.round(v,4).tolist() for a,v in ec.items()},'eyeR':round(float(er),4)}
    allP[k]=P[used]
# mimikalar
E=lambda *n:sum(T('expression/units/caucasian/'+x) for x in n)
ex={'blink':E('eye-left-closure','eye-right-closure'),'open':E('mouth-open')*.8,'pain':E('eye-left-slit','eye-right-slit','eyebrows-left-down','eyebrows-right-down','nose-compression','mouth-retraction')*.8}
out['expr']={}
for k,d in ex.items():
    d=d[used]*.1; nz=np.where(np.abs(d).max(1)>2e-4)[0]
    out['expr'][k]={'i':base64.b64encode(nz.astype('<u2').tobytes()).decode(),'d':base64.b64encode(np.round(d[nz]*20000).astype('<i2').tobytes()).decode()}
# render verteksi = (v,vt)
key={};vmap=[];uv=[];tri=[];nb=0
order=[i for i in keep if G[i]=='body']+[i for i in keep if G[i]!='body']
for i in order:
    if G[i]=='body': pass
    r=[]
    for v,t in zip(F[i],FT[i]):
        if (v,t) not in key: key[(v,t)]=len(vmap);vmap.append(idx[v]);uv.append(VT[t])
        r.append(key[(v,t)])
    tri+= [r[0],r[1],r[2],r[0],r[2],r[3]] if len(r)==4 else r
    if G[i]=='body': nb=len(tri)
w=wm[used];si=np.argsort(-w,1)[:,:4];sw=np.take_along_axis(w,si,1);sw/=sw.sum(1,keepdims=True);sw8=np.round(sw*255).astype(np.uint8);sw8[:,0]+= (255-sw8.sum(1)).astype(np.uint8)
b64=lambda a,t:base64.b64encode(np.array(a).astype(t).tobytes()).decode()
out.update(vmap=b64(vmap,'<u2'),uv=b64(np.round(np.array(uv)*65535),'<u2'),tri=b64(tri,'<u2'),bodyTris=nb,si=b64(si,'u1'),sw=b64(sw8,'u1'),glove=b64(np.round(np.clip(fing[used],0,1)*255),'u1'))
print(len(used),len(vmap),len(tri)//3)
os.makedirs('src/data',exist_ok=True);json.dump(out,open('src/data/bodies.json','w'),separators=(',',':'))
np.savez('/tmp/bake.npz',P=allP['temirov'],vmap=vmap,uv=uv,tri=np.array(tri).reshape(-1,3),nb=nb,si=si,sw=sw,glove=fing[used])
