"""Bottle layer = its own photo + the shadow it casts in the rendered scene (as the smallest alpha that reproduces it)."""
import json,sys,os
import numpy as np,cv2
from PIL import Image
P=800;Z0,Z1=-.34,1.03;D=.8;F=6.5
for k in sys.argv[1:]:
    s=k.split('-')[0];O=s=='osma';x0,x1=(-1.6,1.0) if O else (-1.0,1.6)
    rd=lambda f:cv2.imread(f)[...,::-1].astype(np.float32)/255
    base,sh=rd(f'r/{s}-base.png'),rd(f'r/{k}-sh.png')
    ratio=cv2.GaussianBlur((sh+.004)/(base+.004),(0,0),.7)**1.25
    W,H=round((x1-x0)*P),round((Z1-Z0)*P)
    h=round(.68*P);up=lambda a:cv2.resize(a,(W,h),interpolation=cv2.INTER_CUBIC)
    B,R=up(base).clip(.01,1),up(ratio)
    # feather to nothing at the borders of the patch
    fy=np.minimum(1,np.arange(h)/70.)[:,None];fx=np.minimum(1,np.minimum(np.arange(W),np.arange(W)[::-1])/160.)[None]
    fb=np.minimum(1,np.arange(h)[::-1]/50.)[:,None]
    R=1+(R-1)*(fy*fx*fb)[...,None];T=(B*R).clip(0,1)
    a=np.maximum((B-T)/B,(T-B)/(1-B).clip(.02)).max(2);a=np.where(a<.012,0,a)
    C=np.where(a[...,None]>0,(T-B*(1-a[...,None]))/np.maximum(a[...,None],1e-3),.3).clip(0,1)
    A=np.zeros((H,W),np.float32);RGB=np.full((H,W,3),(.35,.24,.16),np.float32);A[H-h:]=a;RGB[H-h:]=C
    p=json.load(open(f'prof/{k}.json'));im=Image.open(f'cut/{k}.png');n=p['b']-p['t'];sc=min(1.,P/n);sc=P/n  # n>=800: never enlarged
    assert sc<=1.0,(k,sc)
    w=im.width;im=np.asarray(im).astype(np.float32)/255;im[...,:3]*=im[...,3:]
    im=cv2.resize(im,(round(w*sc),round(im.shape[0]*sc)),interpolation=cv2.INTER_AREA)
    rdp=p['hw']*p['depth'];drop=D*rdp/(F-rdp)
    X=-x0*P-p['cx']*sc;Y=(Z1+drop)*P-p['b']*sc
    lay=cv2.warpAffine(im,np.float32([[1,0,X],[0,1,Y]]),(W,H),flags=cv2.INTER_CUBIC).clip(0,1)
    ba=lay[...,3:];
    # contact: the thin dark line where the foot meets the stone, from the bottle's own outline
    ft=ba[...,0].copy();yb=int((Z1+drop)*P);ft[:yb-26]=0;ft=cv2.warpAffine(ft,np.float32([[.93,0,-x0*P*.07],[0,1,0]]),(W,H));c=np.zeros_like(ft)
    for dy,sg,am in((3,2.4,.5),(6,7,.32)):c=np.maximum(c,cv2.GaussianBlur(np.roll(ft,dy,0),(0,0),sg)*am)
    RGB=np.where((c>A)[...,None],(.20,.12,.07),RGB);A=np.maximum(A,c)
    oa=ba[...,0]+A*(1-ba[...,0]);rgb=(lay[...,:3]+RGB*(A*(1-ba[...,0]))[...,None])/np.maximum(oa,1e-4)[...,None]
    rgb=np.where(oa[...,None]>0,rgb,(.35,.24,.16))
    o=Image.fromarray((np.dstack([rgb,oa])*255+.5).clip(0,255).astype('uint8'),'RGBA');o.save(f'out/{k}.png')
    print(k,o.size,'scale %.3f'%sc)
