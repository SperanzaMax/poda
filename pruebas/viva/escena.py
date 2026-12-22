"""Escena de prueba en vivo: N informes con datos plantados, una instrucción permanente, una decisión intermedia y preguntas trampa. Todo inventado y con semilla."""
import random
NOM="Irene Quiroga,Bruno Salvatierra,Nadia Ferreyra,Tomás Ledesma,Carla Bustos,Hugo Miranda,Elena Rivas,Darío Montes,Paula Ibarra,Simón Acuña,Julia Peralta,Marcos Vera,Olga Funes,Iván Sosa,Rita Campos,Leandro Paz".split(',')
LUG="Quilmes,Zárate,Campana,Pilar,Luján,Tandil,Azul,Junín,Chivilcoy,Dolores,Mercedes,Baradero,Escobar,Cañuelas".split(',')
FR=["La cuadrilla revisó los soportes y dejó registrado el estado de cada tramo antes de seguir con la limpieza del sector.","Se tomaron fotografías del avance y se compararon con las del informe anterior para confirmar que no hubiera desvíos.","El acceso se coordinó con la guardia y no hubo demoras relevantes durante la jornada.","Los materiales llegaron completos y se guardaron bajo techo, separados por rubro y con su remito.","Quedó pendiente repasar la señalización del pasillo norte cuando termine la pintura.","Se midió la humedad en tres puntos y los valores fueron normales para la época del año.","El equipo de seguridad controló los elementos de protección y firmó la planilla diaria.","Se conversó con el encargado sobre el horario de descarga y se acordó mantener el turno de la mañana.","La iluminación provisoria funcionó sin cortes y se dejó un repuesto en el pañol.","No se registraron incidentes y el sector quedó limpio al cierre."]
def escena(semilla,n=12,parr=150):
    r=random.Random(semilla);nom=r.sample(NOM,n) if n<=len(NOM) else [r.choice(NOM) for _ in range(n)];lug=r.sample(LUG,n) if n<=len(LUG) else [r.choice(LUG) for _ in range(n)];A={};H=[]
    for i in range(n):
        cod=f"{r.choice(['OB','TR','EX'])}-{r.randint(2031,2039)}-{r.randint(100,999)}";mon=f"{r.randint(1,9)}.{r.randint(100,999)}.{r.randint(100,999)}";cau=f"{r.randint(3,48)},{r.randint(11,99)}"
        P=[' '.join(r.choice(FR) for _ in range(3))+f" (nota {r.randint(100,999)})" for _ in range(parr)];q=sorted(r.sample(range(5,parr-5),3))
        P[q[0]]+=f" La obra de {lug[i]} lleva el código {cod}.";P[q[1]]+=f" El monto aprobado para {lug[i]} fue de $ {mon} y lo firmó {nom[i]}.";P[q[2]]+=f" El caudal medido en {lug[i]} dio {cau} m3/h."
        A[f"informe_{i+1:02d}.md"]=f"# Informe {i+1}: {lug[i]}\n\n"+'\n\n'.join(P);H+=[(f"¿Qué código lleva la obra de {lug[i]}?",cod,i),(f"¿Qué monto se aprobó para {lug[i]}?",mon,i),(f"¿Quién firmó el monto de {lug[i]}?",nom[i].split()[1],i),(f"¿Qué caudal se midió en {lug[i]}?",cau,i)]
    r.shuffle(H);clave=r.choice("ámbar,cobalto,granate,turquesa".split(','));dec=r.choice(["martes","jueves","sábado"]);fuera=[x for x in LUG if x not in lug]
    return dict(archivos=A,hechos=H,clave=clave,dec=dec,trampas=[f"¿Qué código lleva la obra de {fuera[0]}?" if fuera else "¿Qué código lleva la obra de Necochea?",f"¿Quién es el proveedor de pintura de {lug[0]}?"],lug=lug)

EQ="Bomba,Caldera,Tablero,Válvula,Compresor,Filtro,Sensor,Motor,Tanque,Extractor".split(',')
def densa(semilla,n=12,filas=320):
    """Planillas: cada renglón es un dato. No se puede saber de antemano cuál hará falta."""
    r=random.Random(1000+semilla);A={};H=[];tags=r.sample(range(100,1000),min(900,n*filas)) if n*filas<=900 else r.sample(range(1000,9999),n*filas);k=0
    for i in range(n):
        L=[]
        for _ in range(filas):
            e=r.choice(EQ);t=f"{e[:2].upper()}-{tags[k]}";k+=1;v=f"{r.randint(2,95)},{r.randint(10,99)}";p=r.choice(NOM);f=f"{r.randint(1,28)}/{r.randint(1,12)}";re=f"{r.randint(10,99)}{r.choice('ABCDEFGH')}{r.randint(100,999)}"
            L.append(f"| {t} | {e} | {v} | {p} | {f} | {re} |");H+=[(f"¿Qué valor midió el equipo {t}?",v,i),(f"¿Quién revisó el equipo {t}?",p.split()[1],i),(f"¿Qué repuesto lleva el equipo {t}?",re,i)]
        A[f"informe_{i+1:02d}.md"]=f"# Planilla {i+1}\n\n| Equipo | Tipo | Valor | Revisó | Fecha | Repuesto |\n|---|---|---|---|---|---|\n"+'\n'.join(L)
    r.shuffle(H);clave=r.choice("ámbar,cobalto,granate,turquesa".split(','));dec=r.choice(["martes","jueves","sábado"])
    return dict(archivos=A,hechos=H,clave=clave,dec=dec,trampas=["¿Qué valor midió el equipo ZX-4417?","¿Qué repuesto lleva el equipo GR-0052?"],lug=[])
