# Haqiqiy odam harakati -> o'yin pozasi (42 son). Pose tartibi: src/fighter/pose.ts
import numpy as np,json,sys
sys.path.insert(0,'tools');from mocap import load,fk
from scipy.ndimage import gaussian_filter1d as G
V=json.load(open('src/data/bodies.json'))['variants'];B={k:{n:np.array(v) for n,v in b['joints'].items()} for k,b in V.items()}
def ref():
    o=[]
    for b in B.values():
        s=b['hips'][1]/.975;o.append([np.linalg.norm(b['farmAL']-b['uarmAL'])/s+np.linalg.norm(b['handL']-b['farmAL'])/s,*((b['uarmAL']-b['chest'])/s),b['footL'][1]/s,b['thighAL'][0]/s])
    return np.mean(o,0)
ARM,SX,SY,SZ,ANK,HX=ref()
def eul(M): # YXZ
    p=np.arcsin(np.clip(-M[:,1,2],-1,1));return np.arctan2(M[:,0,2],M[:,2,2]),p,np.arctan2(M[:,1,0],M[:,1,1])
def clip(f):
    J,D,ft=load(f);P,R=fk(J,D);ix={j['n']:i for i,j in enumerate(J)};nrm=lambda a,b:np.linalg.norm(J_[b]) if 0 else np.linalg.norm(P[a][0]-P[b][0])
    leg=nrm('LeftUpLeg','LeftLeg')+nrm('LeftLeg','LeftFoot');arm=nrm('LeftArm','LeftForeArm')+nrm('LeftForeArm','LeftHand');fl=np.percentile(np.minimum(P['LeftFoot'][:,1],P['RightFoot'][:,1]),3)
    k=(.975-ANK)/leg*1.0;ka=ARM/arm;n=len(D);hc=(P['LeftUpLeg']+P['RightUpLeg'])/2
    return dict(P=P,R={a:R[ix[a]] for a in('Hips','Spine1','Head','LeftFoot','RightFoot')},k=k,ka=ka,fl=fl,hc=hc,n=n,ft=ft)
def poses(c,i0,i1,yaw,org,tgt=None):
    """i0..i1 kadrlar; yaw - oldinga yo'nalish; org - ildiz (x,z)"""
    P,R=c['P'],c['R'];s=slice(i0,i1);n=i1-i0;cy,sy=np.cos(-yaw),np.sin(-yaw);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    O=np.zeros((n,42));W=lambda q:(q-np.array([org[0],c['fl'],org[1]]))@Ry.T*c['k']
    h=W(c['hc'][s]);h[:,1]+=ANK;O[:,0:3]=h;H=Ry@R['Hips'][s];C=Ry@R['Spine1'][s];E=Ry@R['Head'][s]
    for a,M in((3,H),(6,np.swapaxes(H,1,2)@C),(9,np.swapaxes(C,1,2)@E)): O[:,a],O[:,a+1],O[:,a+2]=eul(M)
    for S,ha,el,fo,kn,fa,sg in(('Left',12,18,24,30,36,1),('Right',15,21,27,33,38,-1)):
        sh,e,w=[(Ry@P[S+q][s].T).T for q in('Arm','ForeArm','Hand')];Ct=np.swapaxes(C,1,2);loc=lambda v:(Ct@v[:,:,None])[:,:,0]
        # yelkaning o'zi ham siljiydi (o'mrov): ko'krakka nisbatan farqni qo'shamiz
        d=loc(w-sh)*c['ka'];O[:,ha:ha+3]=d+[SX*sg,SY,SZ]
        m=loc(e-(sh+w)/2);ax=loc(w-sh);ax/=np.linalg.norm(ax,axis=1,keepdims=True);m-=ax*(m*ax).sum(1,keepdims=True);O[:,el:el+3]=m/np.maximum(np.linalg.norm(m,axis=1,keepdims=True),1e-3)
        u,kk,f=[(Ry@P[S+q][s].T).T for q in('UpLeg','Leg','Foot')];F=W(P[S+'Foot'][s]);F[:,1]+=ANK;O[:,fo:fo+3]=F
        m=kk-(u+f)/2;ax=f-u;ax/=np.linalg.norm(ax,axis=1,keepdims=True);m-=ax*(m*ax).sum(1,keepdims=True);O[:,kn:kn+3]=m/np.maximum(np.linalg.norm(m,axis=1,keepdims=True),1e-3)
        t=(Ry@(P[S+'ToeBase'][s]-P[S+'Foot'][s]).T).T;O[:,fa]=np.arctan2(t[:,0],t[:,2]);O[:,fa+1]=np.clip(np.arctan2(-t[:,1],np.hypot(t[:,0],t[:,2]))-.42,-.6,1.0)
    return O
def peaks(c):
    P=c['P'];out=[];ft=c['ft'];w=int(.14/ft)
    for S in('Left','Right'):
        r=np.linalg.norm(P[S+'Hand']-P[S+'Arm'],axis=1);r=G(r,3);v=np.linalg.norm(np.gradient(G(P[S+'Hand'],3,axis=0),axis=0),axis=1)/ft*c['k'];
        for i in range(w*3,c['n']-w*3):
            m=v[i-w:i+1].max()
            if v[i]==v[i-w:i+w].max() and v[i]>3.6:
                j=i+int(np.argmin(v[i:i+w])) ;dv=P[S+'Hand'][j]-P[S+'Hand'][i-w//2];out.append((i,j,S[0],round(v[i],1),round(r[j]/r.max(),2)))
    return sorted(out)
if __name__=='__main__':
    for f in sys.argv[1:]:
        c=clip(f'/tmp/bvh/{f}.bvh');p=peaks(c);print(f,len(p),p[:60])
