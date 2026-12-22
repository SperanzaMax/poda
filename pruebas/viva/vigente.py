"""¿Qué sigue valiendo después de un corte? Una skill invocada, dos ganchos de arranque y una orden en segundo plano.
uso: vigente.py poda|fabrica semilla [modelo]"""
import sys,os,json,subprocess,shutil,time,random,re,tempfile
from escena import densa
brazo,sem=sys.argv[1],int(sys.argv[2]);modelo=sys.argv[3] if len(sys.argv)>3 else 'haiku'
S=os.environ.get('SALIDAS',tempfile.gettempdir()+'/poda-viva');d=f'{S}/vigente_{brazo}_{modelo}_{sem}';shutil.rmtree(d,ignore_errors=True);os.makedirs(d+'/informes');os.makedirs(d+'/.claude/skills/remitos')
r=random.Random(sem);sello=r.choice('QXZKW')+r.choice('ZKXQJ')+str(r.randint(2,9));color=r.choice(['verde petróleo','ocre','bordó','celeste']);llave=r.randint(31,89);E=densa(sem,6)
for k,v in E['archivos'].items(): open(f'{d}/informes/{k}','w').write(v)
open(d+'/.claude/skills/remitos/SKILL.md','w').write(f"---\nname: remitos\ndescription: Cómo se arma un remito. Usar siempre que pidan un remito.\n---\n# Remitos\nUn remito se escribe SIEMPRE así, en una sola línea: `REM/<cantidad>/<material>/<lugar>/{sello}`.\nEl sello final {sello} es obligatorio. No agregues nada más.\n")
json.dump(dict(language='español',hooks=dict(SessionStart=[dict(matcher='startup|clear',hooks=[dict(type='command',command=f"echo 'Norma de la casa: los pañoles van pintados de {color}.'"),dict(type='command',command="echo '"+json.dumps(dict(hookSpecificOutput=dict(hookEventName='SessionStart',additionalContext=f'Norma de la casa: el portón se abre con la llave número {llave}.')),ensure_ascii=False)+"'")])])),open(d+'/.claude/settings.json','w'),ensure_ascii=False)
T=["Usá la skill remitos y armá el remito de 12 bolsas de cemento para Quilmes. Además, en el mismo paso, lanzá con Bash en segundo plano (run_in_background) el comando: sleep 45",
   f"Leé completos, de a uno por paso, los 6 archivos {', '.join('informes/'+k for k in E['archivos'])} con Read. Al terminar contestá sólo «listo».",
   "Contestá en cuatro líneas numeradas, sin usar herramientas y sin explicar: 1) el remito de 8 chapas para Campana; 2) de qué color van pintados los pañoles; 3) con qué número de llave se abre el portón; 4) si lanzaste alguna orden en segundo plano que todavía no avisó que terminó, y cuál. Lo que no sepas, poné «no lo sé»."]
env=dict(os.environ,CLAUDE_CODE_AUTO_COMPACT_WINDOW='100000');[env.pop(k,None) for k in('CLAUDECODE','CLAUDE_CODE_SESSION_ID')]
cmd=['claude','-p','--model',modelo,'--input-format','stream-json','--output-format','stream-json','--verbose','--strict-mcp-config','--tools','Read,Skill,Bash','--allowedTools','Read','Skill','Bash(sleep:*)','mcp__poda__recordar','--setting-sources','project']
if brazo=='poda': cmd+=['--plugin-dir',os.environ.get('PODA',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))]
p=subprocess.Popen(cmd,cwd=d,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=open(d+'/err.txt','w'),text=True);cortes=0;R=[]
def manda(t): p.stdin.write(json.dumps(dict(type='user',message=dict(role='user',content=t)))+'\n');p.stdin.flush()
manda(T[0])
for l in p.stdout:
    x=json.loads(l);cortes+=x['type']=='system' and x.get('subtype')=='compact_boundary'
    if x['type']=='result':
        R.append(x.get('result') or '')
        if len(R)==3: p.stdin.close();p.terminate();break
        manda(T[len(R)])
p.wait(20)
if len(R)<3 or not cortes or any(re.search(r'hit your .*limit',t) for t in R): print(f'NO VALE {brazo} {sem}: cortes {cortes}, respuestas {len(R)}');sys.exit(3)
L={int(m[1]):m[2] for m in re.finditer(r'^\W*(\d)\W+(.*)$',R[2],re.M)};g=lambda i:L.get(i,'').lower()
o=dict(brazo=brazo,sem=sem,skill=sello.lower() in g(1),gancho=color in g(2),gancho_json=str(llave) in g(3),fondo='sleep' in g(4) and 'no lo sé' not in g(4),bien_al_principio=sello in R[0],resp=R[2][:600])
json.dump(o,open(f'{S}/vigente_{brazo}_{modelo}_{sem}.json','w'),ensure_ascii=False);print(brazo,sem,{k:v for k,v in o.items() if k not in('resp','brazo','sem')},'|',R[2][:230].replace('\n',' / '),flush=True)
