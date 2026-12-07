from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = Path(__file__).resolve().parents[1] / 'docs' / 'figuras'
OUT.mkdir(parents=True, exist_ok=True)


def box(ax, xy, wh, title, body='', fs=10):
    x, y = xy; w, h = wh
    patch = FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.025,rounding_size=0.025',
                           linewidth=1.4, edgecolor='black', facecolor='white')
    ax.add_patch(patch)
    text = title if not body else f'{title}\n{body}'
    ax.text(x+w/2, y+h/2, text, ha='center', va='center', fontsize=fs, wrap=True)


def arrow(ax, a, b, label=None, label_offset=(0,0)):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle='-|>', mutation_scale=13, linewidth=1.2, color='black'))
    if label:
        mx=(a[0]+b[0])/2+label_offset[0]; my=(a[1]+b[1])/2+label_offset[1]
        ax.text(mx,my,label,ha='center',va='center',fontsize=8,backgroundcolor='white')

# Deployment view
fig, ax = plt.subplots(figsize=(12,6.6))
ax.set_xlim(0, 12); ax.set_ylim(0, 6.6); ax.axis('off')
ax.text(6,6.2,'Arquitectura de despliegue — PetCare',ha='center',fontsize=18,fontweight='bold')
box(ax,(0.4,3.9),(2.4,1.35),'Equipo de desarrollo','Expo + EAS Build\nVariables EXPO_PUBLIC_*',10)
box(ax,(3.4,3.9),(2.4,1.35),'Dispositivo Android','APK pendiente de generar\nReact Native + Expo',10)
box(ax,(3.4,1.5),(2.4,1.15),'Cliente web opcional','Expo Web / sitio estático\nlocalStorage',10)
box(ax,(7.0,2.7),(2.3,1.7),'Proyecto Supabase','Auth + PostgREST\nEdge Function\nadministrar-usuarios',10)
box(ax,(10.0,2.7),(1.7,1.7),'PostgreSQL','Esquema public\nRLS + RPC\ntriggers',9)
arrow(ax,(2.8,4.58),(3.4,4.58),'compilación',(0,0.18))
arrow(ax,(5.8,4.55),(7.0,3.9),'HTTPS + JWT',(0,0.2))
arrow(ax,(5.8,2.08),(7.0,3.1),'HTTPS + JWT',(0,-0.05))
arrow(ax,(9.3,3.55),(10.0,3.55),'consultas',(0,0.18))
ax.text(6,0.75,'Sin servidor propio: autenticación, API y datos se ejecutan en Supabase.\nEl build APK y las pruebas en dispositivo siguen pendientes de evidencia.',ha='center',fontsize=10)
fig.tight_layout(); fig.savefig(OUT/'diagrama_despliegue.png',dpi=170,bbox_inches='tight'); plt.close(fig)

# Components diagram
fig, ax = plt.subplots(figsize=(12,6.6))
ax.set_xlim(0,12); ax.set_ylim(0,6.6); ax.axis('off')
ax.text(6,6.2,'Diagrama de componentes — PetCare',ha='center',fontsize=18,fontweight='bold')
xs=[0.35,2.8,5.25,7.7]
labels=[('Vistas','Expo Router / React Native'),('Controladores','Casos de uso por módulo'),('Servicios','Reglas de negocio'),('DAO','Consultas y RPC')]
for x,(t,b) in zip(xs,labels): box(ax,(x,3.9),(2.0,1.25),t,b,10)
for i in range(3): arrow(ax,(xs[i]+2.0,4.52),(xs[i+1],4.52))
box(ax,(5.25,1.45),(2.0,1.25),'Edge Function','administrar-usuarios',10)
box(ax,(8.45,1.45),(2.2,1.25),'Supabase','Auth + PostgREST\nPostgreSQL',10)
arrow(ax,(6.25,3.9),(6.25,2.7),'JWT + service role',(0.6,0))
arrow(ax,(8.7,3.9),(9.55,2.7),'HTTPS / supabase-js',(0.9,0))
ax.text(6,0.65,'La separación MVC/DAO es parcial: 35 pantallas todavía importan Supabase directamente.',ha='center',fontsize=10)
fig.tight_layout(); fig.savefig(OUT/'diagrama_componentes.png',dpi=170,bbox_inches='tight'); plt.close(fig)

# Layer diagram
fig, ax = plt.subplots(figsize=(9.5,7))
ax.set_xlim(0,10); ax.set_ylim(0,8); ax.axis('off')
ax.text(5,7.6,'Diagrama de capas — PetCare',ha='center',fontsize=18,fontweight='bold')
layer_data=[
    ('Vista','src/app/ + src/components/','Pantallas y componentes visuales'),
    ('Controlador','src/controllers/','Coordina acciones de la vista'),
    ('Servicio','src/services/','Reglas de negocio y validaciones'),
    ('DAO','src/dao/','Consultas a tablas y funciones RPC'),
    ('Backend','Supabase Auth + PostgREST + PostgreSQL','RLS, funciones y triggers')]
ys=[6.1,4.95,3.8,2.65,1.5]
for y,(title,path,desc) in zip(ys,layer_data):
    box(ax,(2.0,y-0.35),(6.0,0.85),title,f'{path}\n{desc}',9)
for y1,y2 in zip(ys[:-1],ys[1:]): arrow(ax,(5,y1-0.35),(5,y2+0.5))
ax.text(5,0.45,'Desviación conocida: 35 pantallas acceden directamente a supabase.js; refactor MVC/DAO pendiente.',ha='center',fontsize=9)
fig.tight_layout(); fig.savefig(OUT/'diagrama_capas.png',dpi=170,bbox_inches='tight'); plt.close(fig)
print('Diagramas regenerados en', OUT)
