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
# soch, soqol, qosh: silliq egri chiziqlar (bosh atrofidagi burchak bo'yicha)
from scipy.interpolate import PchipInterpolator as PC
ang=np.arctan2(ax,zc-(ez-.10))
hc=PC([0,.18,.36,.50,.62,.72,.80,.90,.98,1.05,1.12,1.24,1.36,1.5,1.66,1.82,1.98,2.3,2.7,3.15],[.066,.068,.074,.075,.066,.050,.040,.034,.024,.004,-.012,-.014,-.014,.012,.017,.008,-.022,-.048,-.058,-.060])
lim=ey+hc(np.clip(ang,0,3.15));edge=.0022*noise(150,9)+.0022*noise(420,10)
hair=ss(-.005,.0105,y-lim+edge*1.5)
hv=P[(P[:,1]>ey-.09)&(P[:,1]<ey+.05)]
ear=ss(.0715,.0745,ax)*ss(ey+.015,ey+.010,y)*(y>ey-.07)*ss(ez-.137,ez-.131,zc)*ss(ez-.072,ez-.078,zc);hair*=1-ear;hair*=(y>ey-.09)
cc=PC([0,.16,.30,.42,.55,.75,.95,1.12,1.24,1.5],[-.0575,-.0580,-.0600,-.0640,-.0655,-.0600,-.0500,-.0350,-.010,-.0])
low=ey-.137+.30*np.clip(ez+.005-zc,0,.2)
beard=ss(.008,-.011,y-(ey+cc(np.clip(ang,0,1.5)))+edge*1.4)*ss(-.010,.016,y-low+edge*1.4)*ss(1.31,1.25,ang)*ss(ez-.112,ez-.096,zc)
mo=np.sqrt((ax/.0285)**2+((y-my+.0005)/np.where(y>my,.0098,.0128))**2);front=zc>ez-.02
beard*=1-ss(1.10,.94,mo)*front
beard*=1-.75*ss(1.0,.4,np.hypot((ax-.019)/.010,(y-my+.0165)/.007))*front  # lab ostining ikki yoni
fil=ss(.0035,.0010,ax)*(y>my+.006)*(y<my+.018)*front;beard*=1-.8*fil
beard=np.clip(beard,0,1)*(y>ey-.16)*(y<ey+.06)*(ax<.085)  # faqat yuzda: boshqa UV bo'laklariga tushmasin
bx=np.clip((ax-.011)/.041,0,1);by=ey+.0155+.0062*np.sin(bx*2.35)-.0045*bx**3;bh=(.0046*ss(-.12,.10,bx+.02)*(1-bx**1.6)+.0011)
st=noise(1,12,(760,300,200))+.5*noise(1,13,(1100,700,200))
brow=ss(1.45,.45,np.abs(y-by)/bh)*ss(.0085,.0125,ax)*ss(.0545,.0495,ax)*(zc>ez-.04)*np.clip(.95+.75*st,0,1)
# yorqinlik
lum=.5+.07*big+.055*mid+.05*fine
fr=ss(.30,.40,noise(260,14))*.5+ss(.36,.42,noise(90,15))*.6 # sepkil, xol
lum-=.10*fr*ss(.2,.6,np.ones_like(lum))
lum-=.025*ss(.002,.010,BR)+.04*ss(.05,.25,CV);lum+=.05*ss(-.002,-.008,BR)
# qorin markaz chizig'i + kindik
palm=GL
veins=0
cav=np.clip(1-ss(.002,.014,BR)*.14-ss(.08,.35,CV)*.22,0,1)
aoT=np.clip(np.clip(AO,0,1)**.75*cav,0,1)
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

# tatuirovka niqoblari: girih yulduzlari, lentalar, qanotli naqsh (hammasi asl chizma)
def star(u,v,r):
    a=np.maximum(np.abs(u),np.abs(v));b=np.maximum(np.abs(u+v),np.abs(u-v))/np.sqrt(2);d=np.minimum(a,b);return d-r*.72
ln=lambda d,w:ss(w,w*.45,np.abs(d))
JJ={k:np.array(v) for k,v in J['joints'].items()}
def arm(sx):
    a=JJ['uarmAL']*[sx,1,1];b=JJ['handL']*[sx,1,1];q=p-a;dr=(b-a)/np.linalg.norm(b-a);tt=(q@dr)/np.linalg.norm(b-a);rd=q-dr*(q@dr)[...,None];e1=np.cross(dr,[0,0,1]);e1/=np.linalg.norm(e1);e2=np.cross(dr,e1)
    return tt,np.arctan2(rd@e2,rd@e1),(x*sx>.17)&(np.linalg.norm(rd,axis=-1)<.12)
def sleeve(sx,t0,t1):
    tt,an,m=arm(sx);L=.56;u=an/np.pi*3;v=tt*L/.045;f=lambda k:np.mod(k,1)-.5
    g=np.maximum(ln(star(f(u),f(v),.42),.07),ln(star(f(u),f(v),.2),.08));g=np.maximum(g,ln(star(f(u+.5),f(v+.5),.22),.06));e=ss(t0,t0+.02,tt)*ss(t1,t1-.02,tt);b=np.maximum(ln(tt-t0-.012,.008),ln(tt-t1+.012,.008));return np.maximum(g*e,b)*m
def bands(sx,cs,w):
    tt,an,m=arm(sx);o=np.zeros((S,S),np.float32)
    for c in cs: o=np.maximum(o,ss(w,w*.85,np.abs(tt-c+.010*np.abs(np.mod(an/np.pi*5,2)-1))))
    return o*m
fr=n[...,2]>.15;bk=n[...,2]<-.45;cy=JJ['uarmAL'][1]-.09
def med(cx,c_y,r,side): # medalon
    u,v=(x-cx)/r,(y-c_y)/r;R=np.hypot(u,v);a=np.arctan2(v,u);o=np.maximum(ln(star(u,v,.8),.05),ln(star(u,v,.5),.05));o=np.maximum(o,ln(R-1,.045));o=np.maximum(o,(R<1.28)*(R>1.08)*(np.abs(np.mod(a/np.pi*12,1)-.5)<.28));o=np.maximum(o,R<.14);return o*side*(np.abs(y-c_y)<r*1.4)
def wing(side):
    ux=ax/.17;vy=(y-(cy-.02))/.15;o=np.zeros((S,S),np.float32)
    for k in range(7): o=np.maximum(o,ln(vy-(.55-.17*k)-.55*(1-ux)**2*(1-k*.1)+.9*(ux-.55)**2,.045)*(ux>.12)*(ux<1-.07*k))
    return o*side*(ax<.19)
D_={'a':np.maximum(sleeve(1,.02,.62),0),'b':np.maximum(med(.085,cy-.005,.062,fr),bands(-1,[.30,.36,.80],.016)),'c':np.maximum(wing(bk),sleeve(-1,.45,.93)),'d':np.maximum(np.maximum(sleeve(1,.0,.93),sleeve(-1,.0,.93)),med(0,cy+.02,.05,fr)),'e':bands(1,[.20,.27,.34],.02)}
row=[cv2.resize((np.clip(v,0,1)*235).astype(np.uint8),(1024,1024),interpolation=cv2.INTER_AREA) for v in D_.values()]
for k,im in zip(D_,row): cv2.imwrite(f'src/data/tat_{k}.jpg',im,[cv2.IMWRITE_JPEG_QUALITY,62])
