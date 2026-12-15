# UV teksturalar: skin.jpg (R=yorqinlik, G=qizillik, B=AO), surf.jpg (R=relyef, G=g'adir-budurlik, B=qosh), hair.jpg (R=soch, G=soqol, B=lab)
import numpy as np,cv2,trimesh,json
from scipy.ndimage import map_coordinates,distance_transform_edt
z=np.load('/tmp/bake.npz');vm=z['vmap'];P=z['P'];uv=z['uv'];tri=z['tri'][:int(z['nb'])//3];S=2048
J=json.load(open('src/data/bodies.json'))['variants']['temirov']
X=P[vm];t0=vm[tri]
# normal, kavitet, AO (asl verteksda)
m=trimesh.Trimesh(P,t0,process=False);Nv=m.vertex_normals.copy()
adjs=m.vertex_neighbors
cav=np.zeros(len(P))
for i,a in enumerate(adjs):
    if len(a): d=P[a]-P[i]; cav[i]=(d@Nv[i]).mean()/np.linalg.norm(d,axis=1).mean()
for _ in range(1): cav=np.array([.5*cav[i]+.5*cav[a].mean() if len(a) else 0 for i,a in enumerate(adjs)])
# keng kavitet (mushak chuqurchalari): silliqlangan sirtdan farq
Q=P.copy()
A=[np.array(a) for a in adjs]
for _ in range(14): Q=np.array([Q[a].mean(0) if len(a) else Q[i] for i,a in enumerate(A)])
broad=((Q-P)*Nv).sum(1)
rng=np.random.default_rng(1);nr=96;k=np.arange(nr)+.5;ph=np.pi*(1+5**.5)*k;r=np.sqrt(k/nr);h=np.stack([r*np.cos(ph),r*np.sin(ph),np.sqrt(1-k/nr)],1)
a=np.where(np.abs(Nv[:,[0]])<.9,[[1,0,0]],[[0,1,0]]);tx=np.cross(Nv,a);tx/=np.linalg.norm(tx,axis=1,keepdims=True)+1e-9;ty=np.cross(Nv,tx)
dirs=(h[None,:,0,None]*tx[:,None]+h[None,:,1,None]*ty[:,None]+h[None,:,2,None]*Nv[:,None]).reshape(-1,3)
org=np.repeat(P+Nv*.0015,nr,0)
from trimesh.ray.ray_pyembree import RayMeshIntersector
loc,ri,_=RayMeshIntersector(m).intersects_location(org,dirs,multiple_hits=False)
occ=np.zeros(len(org));occ[ri]=np.clip(1-np.linalg.norm(loc-org[ri],axis=1)/.35,0,1);ao=1-occ.reshape(-1,nr).mean(1)
print('ao',ao.mean(),'cav',np.percentile(cav,[5,50,95]),'broad',np.percentile(broad,[5,50,95]))
# raster
U=uv*[S,S];U[:,1]=S-U[:,1]
att=np.concatenate([X,Nv[vm],ao[vm][:,None],cav[vm][:,None],broad[vm][:,None],z['glove'][vm][:,None]],1)
I=np.zeros((S,S,att.shape[1]),np.float32);cov=np.zeros((S,S),bool)
for T in tri:
    p=U[T];lo=np.maximum(np.floor(p.min(0)).astype(int)-1,0);hi=np.minimum(np.ceil(p.max(0)).astype(int)+1,S-1)
    gx,gy=np.meshgrid(np.arange(lo[0],hi[0]+1)+.5,np.arange(lo[1],hi[1]+1)+.5)
    d=(p[1,0]-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(p[1,1]-p[0,1])
    if abs(d)<1e-9: continue
    b=((gx-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(gy-p[0,1]))/d;c=((p[1,0]-p[0,0])*(gy-p[0,1])-(gx-p[0,0])*(p[1,1]-p[0,1]))/d;aa=1-b-c
    k=(aa>=-.02)&(b>=-.02)&(c>=-.02)
    ys=gy[k].astype(int);xs=gx[k].astype(int)
    I[ys,xs]=(aa[k][:,None]*att[T[0]]+b[k][:,None]*att[T[1]]+c[k][:,None]*att[T[2]]);cov[ys,xs]=True
print('cov',cov.mean())
ind=distance_transform_edt(~cov,return_distances=False,return_indices=True);I=I[ind[0],ind[1]]
p=I[...,:3];n=I[...,3:6];AO,CV,BR,GL=[I[...,6+i] for i in range(4)]
def noise(f,seed,ani=(1,1,1)):
    g=np.random.default_rng(seed).random((64,64,64)).astype(np.float32);q=(p*np.array(ani)*f)
    i=np.floor(q);fr=q-i;fr=fr*fr*(3-2*fr)
    c=np.moveaxis(i+fr,-1,0)%63
    return map_coordinates(g,c,order=1,mode='wrap').astype(np.float32)-.5
ss=lambda a,b,x:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
x,y,zc=p[...,0],p[...,1],p[...,2];ax=np.abs(x)
eL=np.array(J['eye']['L']);ey,ez=eL[1],eL[2];Hd=np.array(J['joints']['head'])
big=noise(9,1)+.5*noise(22,2);mid=noise(60,3)+.6*noise(140,4);fine=noise(420,5)+.7*noise(900,6)
gauss=lambda c,s:np.exp(-((p-np.array(c))**2/np.array(s)**2).sum(-1))
# qizillik
red=np.zeros((S,S),np.float32)
for sx in(-1,1):
    for j,s,w in(('farmA',.05,.35),('shin',.06,.3),('knuckle',.05,.3),('foot',.07,.25)):
        c=np.array(J['joints'][j+'L'])*[sx,1,1]; red+=w*gauss(c,(s,s,s))
    red+=.4*gauss((sx*.045,ey-.04,ez+.01),(.025,.022,.05)) # yonoq
    red+=.55*gauss((sx*.083,ey-.02,ez-.1),(.02,.04,.03)) # quloq
    nip=np.array([sx*.098,J['joints']['uarmAL'][1]-.115,0]);dd=np.hypot(x-nip[0],(y-nip[1]));
    red+=.9*ss(.0165,.011,dd)*(n[...,2]>.3)
nose=(0,ey-.045,ez+.035);red+=.4*gauss(nose,(.018,.018,.03))
red+=.16*big+.12*mid
# lablar: og'iz balandligini kavitetdan topamiz
face=(ax<.004)&(y>ey-.11)&(y<ey-.055)&(zc>ez-.02)&(n[...,2]>-2)
np.save('/tmp/mouth.npy',np.stack([y[face],zc[face],CV[face]],1))
my=MOUTH=ey-.0735
lipw=.0265;u=np.clip(ax/lipw,0,1)
up=.0078*(1-u**2.2)*(1-.18*np.exp(-(ax/.004)**2));lo=.0105*(1-u**2.0)
lip=((y-my<up)&(y-my>-lo)&(ax<lipw)&(zc>ez-.012)).astype(np.float32);lip=cv2.GaussianBlur(lip,(0,0),2.2)
# soch
hy=ey+.066; # peshona chizig'i
front=hy-.10*ss(.02,.085,ax)**1.2*0+0
zt=zc-Hd[2]
line=np.where(zc>ez-.065, hy+.012*ss(.0,.06,ax)-.016*ss(.05,.075,ax), 0)
# yon: chakka -> quloq orqasi -> ensa
side=ey+.028+ (ez-.065-zc)*0
back=np.interp(zc,[ez-.21,ez-.15,ez-.118,ez-.095,ez-.072,ez-.06,ez-.045],[ey-.062,ey-.05,ey-.032,ey-.018,ey-.02,ey+.028,ey+.062])
lim=np.where(ax<.062,np.where(zc>ez-.05,hy+.010*ss(0,.06,ax),back),back)
hair=ss(-.004,.005,y-lim+.006*noise(120,9)+.004*noise(300,10))
hv=P[(P[:,1]>ey-.09)&(P[:,1]<ey+.05)];e0=hv[np.argsort(-np.abs(hv[:,0]))[:40]].mean(0);print('ear',np.abs(hv[:,0]).max(),e0[1]-ey,e0[2]-ez,'chin',P[(P[:,2]>ez-.02)&(np.abs(P[:,0])<.01)&(P[:,1]>ey-.2)][:,1].min()-ey)
ear=ss(.0715,.0745,ax)*(y<ey+.032)*(y>ey-.07)*(zc>ez-.135)*(zc<ez-.06);hair*=1-ear
hair*=(y>ey-.09)
# soqol
jawline=np.interp(zc,[ez-.11,ez-.085,ez-.05,ez-.02,ez+.01],[ey-.02,ey-.035,ey-.062,ey-.062,ey-.052])
beard=ss(.006,-.008,y-jawline+.006*noise(140,11))*ss(-.006,.010,y-(ey-.134+.30*np.clip(ez+.005-zc,0,.2)))*ss(ez-.115,ez-.095,zc)
must=ss(.034,.026,ax)*ss(.0185,.0150,y-my)*ss(.005,.0085,y-my)*(zc>ez-.01)
hole=ss(.0,.5,lip); beard=np.maximum(beard*ss(.036,.030,np.hypot(ax*.95,(y-my)*1.5))*0+beard*(1-((ax<.031)&(y-my>-.012)&(zc>ez-.012))),must)*(1-hole)
# qosh
bx=ax-.033;by=ey+.0195+.0035*ss(-.02,.012,bx)-.0075*ss(.008,.028,bx);bh=.0062*ss(-.027,-.014,bx)*ss(.03,.004,bx)+.0012
st=noise(1,12,(900,260,200))+.5*noise(1,13,(500,900,200))
brow=ss(1.25,.35,np.abs(y-by)/bh)*(ax>.009)*(ax<.064)*(zc>ez-.03)*np.clip(.95+.9*st,0,1)
# yorqinlik
lum=.5+.07*big+.055*mid+.05*fine
fr=ss(.30,.40,noise(260,14))*.5+ss(.36,.42,noise(90,15))*.6 # sepkil, xol
lum-=.10*fr*ss(.2,.6,np.ones_like(lum))
lum-=.07*ss(.002,.010,BR)+.10*ss(.05,.25,CV);lum+=.05*ss(-.002,-.008,BR)
# qorin markaz chizig'i + kindik
palm=GL
veins=0
cav=np.clip(1-ss(.0,.012,BR)*.42-ss(.04,.3,CV)*.45,0,1)
aoT=np.clip(np.clip(AO,0,1)**1.25*cav,0,1)
# relyef
pore=noise(1500,20)+.6*noise(760,21)
facew=ss(ey-.15,ey-.1,y)
relief=.5+.16*pore+.09*fine+.10*mid
# mushak tolalari (ko'krak/qorin chuqurligi)
relief-=.0
lw=np.abs(np.sin((x*900+6*noise(80,30))))
relief=relief*(1-lip*.6)+lip*(.5-.13*(lw<.25))
relief-=brow*.1
rough=.5+.10*mid+.08*fine-.10*ss(.0,.5,gauss(nose,(.03,.03,.05))+gauss((0,ey+.045,ez),(.05,.025,.05)))-.12*lip
sv=lambda *c:np.dstack([np.clip(c[2],0,1),np.clip(c[1],0,1),np.clip(c[0],0,1)])*255
w=lambda f,im,q,s:cv2.imwrite(f,cv2.resize(im.astype(np.uint8),(s,s),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,q])
w('src/data/skin.jpg',sv(lum,.5+red*.5,aoT),86,2048);w('src/data/surf.jpg',sv(relief,rough,brow),80,2048);w('src/data/hair.jpg',sv(hair,beard,lip),84,1024)
q=np.load('/tmp/mouth.npy');o=np.argsort(q[:,0]);q=q[o][::max(1,len(q)//40)];print(ey,ez,np.round(q-[ey,ez,0],4).tolist())
