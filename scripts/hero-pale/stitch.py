import sys,cv2,numpy as np
for s in sys.argv[1:]:
    W=np.zeros((round(1.86*620),5456+96,3),np.float32);N=np.zeros((1,5552,1),np.float32)
    for i in range(8):
        a=cv2.imread(f'r/{s}-w{i}.png').astype(np.float32);w=a.shape[1];assert w==778,(w,)
        m=np.minimum(1,np.minimum(np.arange(w)+1,np.arange(w)[::-1]+1)/96.)[None,:,None].astype(np.float32);x=682*i
        W[:,x:x+w]+=a*m;N[:,x:x+w]+=m
    cv2.imwrite(f'r/{s}-wide.png',(W/N+.5)[:,48:-48].clip(0,255).astype('uint8'))
