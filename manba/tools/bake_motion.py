# Haqiqiy odam harakatlari (CMU Graphics Lab, erkin foydalanish) -> src/data/motion.json
import base64;from mocap_pose import *
def rs(o,n): # unwrap + qayta tanlash
    o=o.copy()
    for a in(3,5,6,8,9,11,36,38): o[:,a]=np.unwrap(o[:,a])
    o=G(o,1.6,axis=0);x=np.linspace(0,len(o)-1,n);i=np.floor(x).astype(int);j=np.minimum(i+1,len(o)-1);f=(x-i)[:,None];return o[i]*(1-f)+o[j]*f
C={};cl=lambda f:C.setdefault(f,clip(f'/tmp/bvh/{f}.bvh'));out={'clips':{}};enc=lambda o:base64.b64encode(np.clip(np.round(o*5000),-32767,32767).astype('<i2').tobytes()).decode()
PRE,POST=14,12
def add(name,f,hit,side,a,b,kick=False):
    c=cl(f);P=c['P'];S={'L':'Left','R':'Right'}[side]
    d=P[S+'Foot'][hit]-c['hc'][hit] if kick else P[S+'Hand'][hit]-(P['LeftArm'][hit-a]+P['RightArm'][hit-a])/2
    y=np.arctan2(d[0],d[2]);o=poses(c,hit-a,hit+b+1,y,c['hc'][hit-a][[0,2]]);
    k=np.round(o[0,3]/(2*np.pi));o=np.concatenate([rs(o[:a+1],PRE+1)[:-1],rs(o[a:],POST+1)])
    for q in(3,36,38): o[:,q]-=2*np.pi*np.round(o[0,q]/(2*np.pi))
    h0=o[0,:3].copy();h0[1]=0
    if not kick: o[:,0:3]-=h0
    out['clips'][name]=enc(o)
    print(name,'tos burilishi',np.round(np.degrees(o[[0,PRE,-1],3])),'ko\'krak',np.round(np.degrees(o[[0,PRE],6])),'bosh',np.round(np.degrees(o[[0,PRE],9])),'tos siljish',np.round(o[PRE,:3],2))
add('jab','14_03',5395,'L',30,34);add('cross','13_17',243,'R',44,40);add('hookL','15_13',8196,'L',40,40);add('hookR','14_01',2865,'R',40,36);add('overhand','13_17',1074,'R',46,40)
add('upperR','13_17',1327,'R',42,36);add('upperL','15_13',7010,'L',42,36);add('jabB','14_03',3266,'L',32,32);add('crossB','14_03',3286,'R',30,36);add('hookBL','13_18',1759,'L',40,38);add('hookBR','13_17',2227,'R',40,36)
add('kickR','135_07',774,'R',62,56,True);add('kickL','135_07',444,'L',62,56,True);add('teep','135_04',585,'L',60,56,True);add('knee','135_04',361,'R',42,14,True)
add('spin','135_11',348,'R',62,50,True)
# --- halqa harakatlar
def loop(o,n,fade):
    m=len(o)-fade;w=np.linspace(0,1,fade)[:,None];w=w*w*(3-2*w);b=o[:m].copy();b[:fade]=o[m:]*(1-w)+o[:fade]*w;return rs(np.concatenate([b,b[:1]]),n+1)[:-1]
def quiet(f,L,hs):
    c=cl(f);P=c['P'];v=sum(np.linalg.norm(np.gradient(G(P[q],4,axis=0),axis=0),axis=1) for q in('LeftHand','RightHand'))/c['ft']*c['k'];hv=np.linalg.norm(np.gradient(G(c['hc'],8,axis=0),axis=0),axis=1)/c['ft']*c['k']
    best=min(range(60,c['n']-L-60,20),key=lambda i:abs(v[i:i+L].max()-hs[0])+abs(hv[i:i+L].mean()-hs[1])*4+np.linalg.norm(c['hc'][i+L]-c['hc'][i])*c['k']*2);print(f,'oyna',best,'qo\'l max',v[best:best+L].max().round(2),'tos',hv[best:best+L].mean().round(2));return c,best
c,i=quiet('14_02',460,(1.4,.35));P=c['P'];a=P['LeftArm'][i:i+460]-P['RightArm'][i:i+460];y=np.arctan2(*(c['R']['Head'][i:i+460][:,:,2].mean(0)[[0,2]]));o=poses(c,i,i+460,y,c['hc'][i][[0,2]]);l=loop(rs(o,460),56,90);l-=l.mean(0);l[:,3:12]=np.clip(l[:,3:12],-.35,.35);l[:,0:3]=np.clip(l[:,0:3],-.09,.09);out['stance']=enc(l)
best=None
for f_ in('40_10','40_11','141_20'):
    c=cl(f_);Lw=int(4.2/c['ft']);
    for i in range(int(1/c['ft']),c['n']-Lw-10,int(.25/c['ft'])):
        y=np.arctan2(*(c['R']['Hips'][i:i+Lw][:,:,2].mean(0)[[0,2]]));o=poses(c,i,i+Lw,y,c['hc'][i:i+Lw][:,[0,2]].mean(0));m=o.mean(0)
        sc=np.ptp(o[:,12:18],axis=0).sum()+np.ptp(o[:,9:12],axis=0).sum()*.3+np.ptp(o[:,6:9],axis=0).sum()+np.ptp(o[:,24:30],axis=0).sum()*3+abs(m[[7,8]]).sum()
        if best is None or sc<best[0]: best=(sc,f_,i,o)
print('idle',best[0],best[1],best[2]);o=best[3];l=loop(rs(o,400),64,70);l-=l.mean(0);l=np.clip(l,-.3,.3);out['idle']=enc(l);print(o.mean(0).round(2)[:30])
c=cl('35_01');h=c['hc'];d=h[-40]-h[40];y=np.arctan2(d[0],d[2]);z=G((c['P']['LeftFoot']-h)@np.array([np.sin(y),0,np.cos(y)]),3);pk=[q for q in range(20,c['n']-20) if z[q]==z[q-18:q+19].max()];i0,i1=pk[0],pk[1];o=poses(c,i0,i1+1,y,h[i0][[0,2]]);st=o[-1,2]-o[0,2];t=np.linspace(0,1,len(o));
for q in(2,26,29): o[:,q]-=o[0,2]+t*st
for q in(0,24,27): o[:,q]-=o[:,0].mean()
out['walk']=enc(rs(o,25)[:-1]);out['stride']=round(float(st),3);print('qadam',st,'davr',(i1-i0)*c['ft'])
json.dump(out,open('src/data/motion.json','w'),separators=(',',':'))
