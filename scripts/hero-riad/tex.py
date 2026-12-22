import numpy as np
from PIL import Image, ImageFilter
def star(u,v,S):
    cu=(u%S)-S/2; cv=(v%S)-S/2
    return np.minimum(np.maximum(np.abs(cu),np.abs(cv)),(np.abs(cu)+np.abs(cv))/np.sqrt(2))
N=1024; y,x=np.mgrid[0:N,0:N].astype(np.float32)
S=128.0
d=star(x,y,S); d2=star(x+S/2,y+S/2,S)
img=np.zeros((N,N,3),np.float32)+np.array([232,224,206])           # white glaze
img[d<S*0.34]=np.array([22,40,70])                                   # deep blue stars
img[(d2<S*0.19)&~(d<S*0.34)]=np.array([176,120,46])                  # ochre crosses
inner=d<S*0.16; img[inner]=np.array([200,160,80])
grout=(np.abs(d-S*0.34)<2.5)|(np.abs(d2-S*0.19)<2.5)|(np.abs(d-S*0.16)<2)
img[grout]=np.array([120,110,96])
rng=np.random.default_rng(1); img*= (0.92+0.08*rng.random((N,N,1)))
Image.fromarray(img.clip(0,255).astype(np.uint8)).save('zellige.png')
h=np.zeros((N,N),np.float32); h[grout]=1
Image.fromarray((255-h*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)).save('zellige_h.png')
# carved wood height
S2=96.0; dd=star(x,y,S2); dd2=star(x+S2/2,y+S2/2,S2)
hw=np.clip((S2*0.33-dd)/6,0,1)*0.7+np.clip((S2*0.15-dd2)/5,0,1)*0.6
lines=(np.abs(dd-S2*0.33)<3)|(np.abs(dd2-S2*0.15)<3)
hw=np.where(lines,1.0,hw*0.6)
Image.fromarray((hw*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)).save('wood_h.png')
# lantern pierced mask: white=metal, black=hole
S3=64.0; d3=star(x,y*0.5,S3); holes=(d3<S3*0.28)
d4=star(x+S3/2,y*0.5+S3/2,S3); holes|=(d4<S3*0.1)
m=np.where(holes,0,255).astype(np.uint8)
Image.fromarray(m).save('lantern_mask.png')
print('ok')
