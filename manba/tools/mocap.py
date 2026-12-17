# CMU ochiq harakat bazasi (BVH) -> bo'g'im joylari
import numpy as np,sys
def load(f):
    L=open(f).read().split('\n');J=[];st=[];i=0;ch=0
    while 'MOTION' not in L[i]:
        t=L[i].split()
        if t and t[0] in('ROOT','JOINT'): J.append(dict(n=t[1],p=st[-1] if st else -1,o=None,c=[],ci=0));cur=len(J)-1
        elif t and t[0]=='End': J.append(dict(n=J[st[-1]]['n']+'_e',p=st[-1],o=None,c=[],ci=0));cur=len(J)-1
        elif t and t[0]=='{': st.append(cur)
        elif t and t[0]=='}': st.pop()
        elif t and t[0]=='OFFSET': J[st[-1]]['o']=np.array([float(x) for x in t[1:4]])
        elif t and t[0]=='CHANNELS': J[st[-1]]['c']=t[2:];J[st[-1]]['ci']=ch;ch+=int(t[1])
        i+=1
    ft=float(L[i+2].split()[-1]);D=np.array([[float(x) for x in l.split()] for l in L[i+3:] if l.strip()]);return J,D,ft
def rot(ax,a):
    a=np.radians(a);c,s=np.cos(a),np.sin(a);z=np.zeros_like(a);o=np.ones_like(a)
    M={'X':[[o,z,z],[z,c,-s],[z,s,c]],'Y':[[c,z,s],[z,o,z],[-s,z,c]],'Z':[[c,-s,z],[s,c,z],[z,z,o]]}[ax];return np.moveaxis(np.array(M),2,0)
def fk(J,D):
    n=len(D);P={};R=[];Q=[]
    for j in J:
        r=np.tile(np.eye(3),(n,1,1));t=np.tile(j['o'],(n,1)).astype(float)
        for k,c in enumerate(j['c']):
            v=D[:,j['ci']+k]
            if c[1:]=='position': t[:,'XYZ'.index(c[0])]=(0 if j['p']<0 and k==0 else t[:,'XYZ'.index(c[0])]*(j['p']>=0))+v if j['p']<0 else t[:,'XYZ'.index(c[0])]
            else: r=r@rot(c[0],v)
        if j['p']<0: R.append(r);Q.append(t)
        else: R.append(R[j['p']]@r);Q.append(Q[j['p']]+(R[j['p']]@t[:,:,None])[:,:,0])
        P[j['n']]=Q[-1]
    return P,R
if __name__=='__main__':
    for f in sys.argv[1:]:
        J,D,ft=load(f);P,R=fk(J,D)
        if f==sys.argv[1]: print([j['n'] for j in J])
        h=P['Head'][:,1]-np.minimum(P['LeftFoot'][:,1],P['RightFoot'][:,1]);r=lambda s:np.linalg.norm(P[s+'Hand']-P[s+'Arm'],axis=1)
        print(f.split('/')[-1],len(D),round(ft,4),'bosh bal.',h.max().round(1),'L uzanish',np.percentile(r('Left'),[5,95]).round(1),'R',np.percentile(r('Right'),[5,95]).round(1),'oyoq max',P['LeftFoot'][:,1].max().round(1),P['RightFoot'][:,1].max().round(1))
