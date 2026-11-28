import math
G=1.2
names={1:'Bronze',2:'Iron',3:'Steel',4:'Titanium',5:'Cobalt',6:'Mithril',7:'Adamantine',9:'Orichalcum'}
def ore_per_bar(r): return 1.0 if r<=2 else 1.25**(r-2)
def coal(r): return math.ceil(r/2)
def mine(r): return 6*G**(r-1)
def smelt(r): return 12*G**(r-1)
parts={1:('Rivets',1,10),2:('Nails',1,8),3:('Hinges',1,4),4:('Gears',1,2),5:('Bearings',1,2),6:('Chain',1,1),7:('Plates',1,1),9:('Sigils',1,1)}
print('rung metal ore/bar coal/bar s/bar(mine+smelt) | part bars->n  s/part  ore/part')
for r,m in names.items():
    spb=ore_per_bar(r)*mine(r)+coal(r)*6+smelt(r)
    p=parts[r]; sm=12*G**(r-1)
    per=(p[1]*spb+sm)/p[2]
    print(r,m,round(ore_per_bar(r),2),coal(r),round(spb),'|',p[0],p[1],'->',p[2],round(per),round(ore_per_bar(r)*p[1]/p[2],2), 'smith action',round(sm,1))
# gear sets
pieces={'Blade':6,'Shield':5,'Helm':4,'Body':10}
tot=sum(pieces.values())
print('set bars',tot)
prev={1:None,2:1,3:2,4:3,5:4,6:5,7:6,9:7}
for r,m in names.items():
    spb=ore_per_bar(r)*mine(r)+coal(r)*6+smelt(r)
    own=tot*spb+len(pieces)*12*G**(r-1)
    pr=prev[r]; extra=0
    if pr:
        pspb=ore_per_bar(pr)*mine(pr)+coal(pr)*6+smelt(pr)
        extra=0.25*tot*pspb
    print(m,'set own min',round(own/60),'prev-tier 25% bars',round(0.25*tot,1) if pr else 0,'extra min',round(extra/60))
# hauling
caps=[('Satchel',20),('Backpack',40),('Pack frame',80),('Handcart',150),('Ox cart',500),('Wagon',1500),('Caravan',4000)]
def eff(cap,t,S=0,A=0):
    fill=cap*(1+0.005*S)*6*1.2**(t-1)
    trip=20*1.55**(t-1)*(1-0.0025*A)
    return fill/(fill+trip)
for S,A in ((0,0),(50,50),(99,99)):
    row=[]
    for t in range(1,11):
        nm=next((n for n,c in caps if eff(c,t,S,A)>=0.8),None)
        row.append(nm)
    print(S,A,row)
for t in (1,5,10):
    print('t',t,[(n,round(eff(c,t),2),round(eff(c,t,99,99),2)) for n,c in caps[:4]])
