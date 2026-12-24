import sys; sys.path.insert(0,'/root/r')
from lib import *
reset(); world('#ffffff','#fff3e2',.8)
w=mat('wool','#f6efe3',rough=1,sheen=.5,noise=.05,nscale=5)
for i,(x,y,z,s,r) in enumerate([(-.52,-.1,.40,.42,.2),(.42,-.22,.34,.36,1.1),(.12,.35,.98,.44,2.0)]):
    o=ball((x,y,z),s*.92,w,seg=160,scale=(1.18,.95,.88),rot=(0,.3*(i-1),r)); displace(o,.42,.30); displace(o,.16,.11); displace(o,.05,.035)
    fuzz(o,150000,L=.085,w=.0007,lay=4.5,curl=.9); fuzz(o,30000,L=.15,w=.0005,lay=5,curl=1.0)
area((-2.4,-3,3.4),(0,0,.5),1.6,170,'#fff4e4'); area((3,-1,1.5),(0,0,.6),2,30,'#dfe8ff'); area((1,3,2.6),(0,0,.7),1.2,130,'#ffe6c0')
camera((0,-6,1.5),(0,0,.64),lens=88); render('/tmp/musk.png',760,700,28,transparent=True,exposure=1.25,look='AgX - Punchy')
