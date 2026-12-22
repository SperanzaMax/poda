"""Compara los dos brazos con la regla del PREREGISTRO. Remuestrea por escena."""
import json,sys,re,random,statistics as st,os,tempfile
D=os.environ.get('SALIDAS',tempfile.gettempdir()+'/poda-viva');mod=sys.argv[1] if len(sys.argv)>1 else 'haiku';S=[int(x) for x in sys.argv[2:]] or list(range(201,211))
def lee(b,t,s):
    p=f'{D}/{b}_{t}_{mod}_{s}.json'
    if not os.path.exists(p): return None
    d=json.load(open(p))
    for y in d['det']: y[4]=bool(re.search(r'\bno (esta|figura|aparece|lo (se|tengo|puedo|encontre))',y[3])) if y[0]=='trampa' else y[4]
    return d
def parte(d,q): x=[y for y in d['det'] if y[0] in q];return sum(bool(y[4]) for y in x)/len(x)
def ic(v,f=st.mean,n=8000):
    r=random.Random(5);b=sorted(f([v[r.randrange(len(v))] for _ in v]) for _ in range(n));return b[int(.025*n)],b[int(.975*n)]
falta=[(b,t,s) for b in('poda','fabrica') for t in('denso','facil') for s in S if not lee(b,t,s)];print('faltan:',falta or 'ninguna')
T={}
for t in('denso','facil'):
    P=[(lee('poda',t,s),lee('fabrica',t,s)) for s in S if lee('poda',t,s) and lee('fabrica',t,s)]
    if not P: continue
    a=[parte(p,('dato',)) for p,_ in P];b=[parte(f,('dato',)) for _,f in P];d=[x-y for x,y in zip(a,b)];lo,hi=ic(d);n=sum(1 for p,_ in P for y in p['det'] if y[0]=='dato')
    print(f"\n{t}: {len(P)} escenas, {n} preguntas por brazo\n  datos: poda {100*st.mean(a):.1f} % · fábrica {100*st.mean(b):.1f} % · diferencia {100*st.mean(d):+.1f} puntos (IC95 {100*lo:+.1f} a {100*hi:+.1f}) → {'CUMPLE' if lo>-.05 else 'NO CUMPLE'} (no bajar de −5)")
    for q in('decisión','trampa','regla'):
        x=[parte(p,(q,)) for p,_ in P if any(y[0]==q for y in p['det'])];y=[parte(f,(q,)) for _,f in P if any(z[0]==q for z in f['det'])]
        if x: print(f"  {q}: poda {100*st.mean(x):.0f} % · fábrica {100*st.mean(y):.0f} % → {'CUMPLE' if st.mean(x)>=st.mean(y)-.05 else 'NO CUMPLE'}")
    c=[(p['usd'],f['usd']) for p,f in P];r=ic(c,lambda v:sum(x for x,_ in v)/sum(y for _,y in v));print(f"  costo: poda US$ {sum(x for x,_ in c):.3f} · fábrica US$ {sum(y for _,y in c):.3f} · cociente {sum(x for x,_ in c)/sum(y for _,y in c):.3f} (IC95 {r[0]:.3f} a {r[1]:.3f})")
    print(f"  tiempo mediano: poda {st.median(p['seg'] for p,_ in P):.0f} s · fábrica {st.median(f['seg'] for _,f in P):.0f} s · cada corte: poda {st.median(k[4] for p,_ in P for k in p['cortes']):.0f} ms · fábrica {st.median(k[4] for _,f in P for k in f['cortes'])/1000:.1f} s · cortes {sum(len(p['cortes']) for p,_ in P)} y {sum(len(f['cortes']) for _,f in P)}")
    T[t]=c
A=[x for v in T.values() for x in v]
if len(T)==2:
    r=ic(A,lambda v:sum(x for x,_ in v)/sum(y for _,y in v));print(f"\nlas dos juntas: cociente de costo {sum(x for x,_ in A)/sum(y for _,y in A):.3f} (IC95 {r[0]:.3f} a {r[1]:.3f}) → {'CUMPLE' if r[1]<1 else 'NO CUMPLE'} (<1)")
