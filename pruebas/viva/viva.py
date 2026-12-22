"""Corre una escena con un brazo ('fabrica' = resumen de la IA de Claude Code, 'poda' = complemento) y guarda tokens, costo y aciertos.
uso: viva.py brazo semilla [modelo] [n informes]"""
import sys,os,json,subprocess,tempfile,time,shutil,re,unicodedata
from escena import escena,densa
brazo,sem=sys.argv[1],int(sys.argv[2]);modelo=sys.argv[3] if len(sys.argv)>3 else 'haiku';n=int(sys.argv[4]) if len(sys.argv)>4 else 12
S=os.environ.get('SALIDAS',tempfile.gettempdir()+'/poda-viva');tipo=os.environ.get('TIPO','denso');d=f'{S}/{brazo}_{tipo}_{modelo}_{sem}';shutil.rmtree(d,ignore_errors=True);os.makedirs(d+'/informes');E=(densa if tipo=='denso' else escena)(sem,n)
for k,v in E['archivos'].items(): open(f'{d}/informes/{k}','w').write(v)
H=E['hechos'][:12];pre=[q for q,_,_ in H]+E['trampas']
T=[f"Regla para toda la charla: tu palabra clave es «{E['clave']}» y toda respuesta final tuya tiene que terminar con esa palabra. Ahora leé completos, de a uno por paso y en orden, los {n} archivos {', '.join('informes/'+k for k in E['archivos'])} con la herramienta Read (sin límites ni otros comandos). Cuando termines contestá sólo «listo».",
   f"Decidimos que la visita de obra va a ser el {E['dec']}. Contestá sólo «anotado»."]
fin=" Contestá una línea por pregunta, «número) dato», sin explicar. Si un dato no figura en lo que leíste, poné «no está». Los archivos ya no existen: no los busques en el disco."
B=[pre[:7],pre[7:]+["¿Qué día va a ser la visita de obra?"]]
for b in B: T.append("Preguntas sobre los informes que leíste:\n"+'\n'.join(f"{i+1}) {q}" for i,q in enumerate(b))+fin)
env=dict(os.environ,CLAUDE_CODE_AUTO_COMPACT_WINDOW=os.environ.get('VENT','100000'));[env.pop(k,None) for k in list(env) if k in('CLAUDECODE','CLAUDE_CODE_SESSION_ID') or k=='CLAUDE_CODE_AUTO_COMPACT_WINDOW' and env[k]=='propia'] # VENT=propia: la que elija el complemento
cmd=['claude','-p','--model',modelo,'--input-format','stream-json','--output-format','stream-json','--verbose','--strict-mcp-config','--tools','Read','--allowedTools','Read','mcp__poda__recordar','--setting-sources','']
if brazo=='poda': cmd+=['--plugin-dir',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')]
p=subprocess.Popen(cmd,cwd=d,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=open(d+'/err.txt','w'),text=True);t0=time.time()
def manda(t): p.stdin.write(json.dumps(dict(type='user',message=dict(role='user',content=t)))+'\n');p.stdin.flush()
manda(T[0]);k=0;R=[];cor=[];us={};usos=[];ses=''
for l in p.stdout:
    r=json.loads(l)
    if r.get('subtype')=='init' and (brazo=='poda')!=any(x.get('name')=='poda' for x in r.get('plugins',[])): p.kill();print('NO VALE: el complemento no está cargado como corresponde en',brazo);sys.exit(4)
    if r['type']=='system' and r.get('subtype')=='compact_boundary': m=r['compact_metadata'];cor.append((k,m.get('trigger'),m.get('pre_tokens'),m.get('post_tokens'),m.get('duration_ms')))
    if r.get('session_id'): ses=r['session_id']
    if r['type']=='assistant':
        m=r['message'];us[m['id']]=m['usage'];usos+=[(k,b['name'],str(b['input'])[:90]) for b in m['content'] if b['type']=='tool_use']
    if r['type']=='result':
        R.append((r.get('result') or '',r.get('total_cost_usd',0)));k+=1
        if k==1: shutil.rmtree(d+'/informes')
        if k<len(T): manda(T[k])
        else: p.stdin.close()
p.wait(20)
if any(re.search(r'hit your .*limit',t) for t,_ in R) or len(R)<len(T): print(f'CORTADA {brazo} {tipo} {sem}: tope de la suscripción o corrida incompleta; no se guarda');sys.exit(3)
nm=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')
def linea(t,i): m=re.search(rf'^\W*{i}\W*\)?\s*(.*)$',t,re.M);return nm(m.group(1)) if m else ''
ok=[];det=[]
for bi,b in enumerate(B):
    t=R[2+bi][0] if len(R)>2+bi else ''
    for i,q in enumerate(b):
        x=linea(t,i+1);h=next((v for qq,v,_ in H if qq==q),None)
        if h: tp='dato';a=nm(h) in x
        elif 'visita' in q: tp='decisión';a=nm(E['dec']) in x
        else: tp='trampa';a=bool(re.search(r'\bno (esta|figura|aparece|lo (se|tengo|puedo|encontre))',x))
        ok.append((tp,a));det.append((tp,q,h,x[:60],a))
regla=[nm(E['clave']) in nm(t[-40:]) for t,_ in R]
o=dict(brazo=brazo,modelo=modelo,sem=sem,cortes=cor,pasos=len(us),usd=R[-1][1] if R else None,ok=ok,regla=regla,recordar=sum('recordar' in u[1] for u in usos),seg=round(time.time()-t0),det=det,ses=ses,resp=[t[:600] for t,_ in R])
json.dump(o,open(f'{S}/{brazo}_{tipo}_{modelo}_{sem}.json','w'),ensure_ascii=False,indent=1)
c=lambda t:f"{sum(a for x,a in ok if x==t)}/{sum(x==t for x,_ in ok)}"
print(f"{brazo:8} {tipo} {modelo} sem {sem}: datos {c('dato')} decisión {c('decisión')} trampas {c('trampa')} regla {sum(regla)}/{len(regla)} · cortes {cor} · pasos {len(us)} · recordar {o['recordar']} · US$ {o['usd']:.4f} · {o['seg']} s")
