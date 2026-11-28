import math
G=1.2
M={1:'Bronze',2:'Iron',3:'Steel',4:'Titanium',5:'Cobalt',6:'Mithril',7:'Adamantine',9:'Orichalcum'}
mult=lambda r:2.0**(r-1)
opb=lambda r:1.0 if r<=2 else 1.25**(r-2)
coal=lambda r:math.ceil(r/2)
def ore_h(r,bars): return bars*opb(r)*6*G**(r-1)/0.85/3600
def full_h(r,bars): # ore + coal(6s at rung1 speed) + smelt
    return (bars*opb(r)*6*G**(r-1)+bars*coal(r)*6+bars*12*G**(r-1))/0.85/3600
# parts: batch of 10 costs base*mult bars
parts={1:('Rivets',1),2:('Nails',2),3:('Hinges',4),4:('Gears',8),5:('Bearings',16),6:('Chain',32),7:('Plates',64),9:('Sigils',256)}
print('batch bars check', [(p[0],p[1]) for p in parts.values()])
# note: batch bars = 1*mult -> check
for r,(n,b) in parts.items(): assert b==mult(r),(n,b,mult(r))
print('per part bars',{M[r]:mult(r)/10 for r in parts})
def bars_for(r,perpart,n): return perpart*n
# vehicles
veh=[('Handcart',4,{'Gears':8,'Nails':20}),
     ('Ox cart',5,{'Bearings':6,'Hinges':12}),
     ('Wagon',7,{'Chain':10,'Plates':4}),
     ('Caravan',9,{'Sigils':6,'Plates':6,'Chain':4})]
pp={ 'Rivets':(1,.1),'Nails':(2,.2),'Hinges':(3,.4),'Gears':(4,.8),'Bearings':(5,1.6),'Chain':(6,3.2),'Plates':(7,6.4),'Sigils':(9,25.6)}
for nm,r,req in veh:
    tot_h=0;desc=[]
    for k,n in req.items():
        rr,b=pp[k]; bars=b*n; h=ore_h(rr,bars); tot_h+=h; desc.append((k,n,round(bars,1),round(h,2)))
    print(nm,desc,'ore hours',round(tot_h,2))
# other part uses
for nm,k,n in [('Plot',  'Nails',50),('Dock','Nails',80),('Kitchen','Hinges',16),('Bunkhouse','Hinges',24)]:
    rr,b=pp[k]; print(nm,k,n,'bars',round(b*n,1),'ore h',round(ore_h(rr,b*n),3))
# gear pieces: base bars * mult
pieces={'Weapon':10,'Body':8,'Shield':4,'Helm':2}
print('set base',sum(pieces.values()))
prevr={1:None,2:1,3:2,4:3,5:4,6:5,7:6,9:7}
for r,m in M.items():
    own=sum(pieces.values())*mult(r)
    h=ore_h(r,own)
    ph=0;pb=0
    if prevr[r]:
        p=prevr[r]; pb=0.25*sum(pieces.values())*mult(p); ph=ore_h(p,pb)
    fh=full_h(r,own)
    print(m,'set bars',round(own),'ore h',round(h,1),'incl coal+smelt h',round(fh,1),'| +25% prev bars',round(pb),'h',round(ph,1))
# tools
for r,m in M.items():
    b=4*mult(r); print(m,'pick/axe bars',b,'ore h',round(ore_h(r,b),2),'| fishing tool bars',2*mult(r),round(ore_h(r,2*mult(r)),2))
# gems cut times
for nm,r in (('Sapphire',4),('Ruby',6),('Diamond',8)): print(nm,'cut s',round(15*G**(r-1),1))
# jewelry time
