#!/usr/bin/env python3
"""Convierte Organizacion_Boda.xlsx (hojas Invitados, Mesas, Misa, Delegaciones, Checklist)
en boda-import.json, el formato que importa la web (Ajustes > Importar)."""
import json, re, sys, datetime as dt
import openpyxl

BODA = dt.date(2027, 4, 10)
CAP_MESA = 12

def txt(v, n):
    if v is None: return ''
    if isinstance(v, float) and v.is_integer(): v = int(v)
    s = str(v).strip()
    if s.startswith('='): return ''          # fórmulas: no son datos introducidos
    return s[:n]

def tres(v):  # Si / No / No sé
    s = txt(v, 20).lower().replace('í', 'i')
    return 'Si' if s in ('si', 's', 'x', '1', 'true') else 'No' if s == 'no' else 'No sé'

def cabecera(ws, primera='Nº'):
    for r in range(1, 12):
        fila = [c.value for c in ws[r]]
        if fila and fila[0] == primera:
            return r, {str(v).strip(): i for i, v in enumerate(fila) if v is not None}
    raise SystemExit(f'No encuentro la cabecera en la hoja {ws.title}')

def filas(ws, primera='Nº'):
    r0, idx = cabecera(ws, primera)
    for r in range(r0 + 1, ws.max_row + 1):
        fila = [c.value for c in ws[r]]
        yield {k: (fila[i] if i < len(fila) else None) for k, i in idx.items()}

def main(ruta, salida):
    wb = openpyxl.load_workbook(ruta)  # fórmulas como texto; solo leemos celdas escritas a mano

    # ---- Mesas (nombre = "Mesa N · Tema") ----
    temas = {}
    if 'Mesas' in wb.sheetnames:
        ws = wb['Mesas']
        for row in ws.iter_rows():
            for c in row:
                if c.value == 'Tema':
                    n = ws.cell(c.row - 1, c.column).value
                    tema = ws.cell(c.row, c.column + 1).value
                    if isinstance(n, (int, float)):
                        temas[int(n)] = txt(tema, 30)
    inv_rows = [f for f in filas(wb['Invitados']) if txt(f.get('Nombre'), 120)]
    usadas = {int(f['MESA']) for f in inv_rows if isinstance(f.get('MESA'), (int, float))}
    numeros = sorted(set(temas) | usadas)
    mesas = []
    for n in numeros:
        t = temas.get(n, '')
        mesas.append({'clave': f'm{n}', 'nombre': (f'Mesa {n} · {t}' if t else f'Mesa {n}')[:60],
                      'capacidad': CAP_MESA, 'orden': n, 'capitan': None})
    por_num = {m['orden']: m for m in mesas}

    # ---- Invitados ----
    invitados = []
    for k, f in enumerate(inv_rows, 1):
        n = f.get('Nº')
        clave = f'i{k}'
        mesa_n = int(f['MESA']) if isinstance(f.get('MESA'), (int, float)) else None
        dieta = txt(f.get('Dieta / alergia'), 150)
        nd = txt(f.get('Notas dieta'), 150)
        invitados.append({
            'clave': clave,
            'mesa': por_num[mesa_n]['clave'] if mesa_n in por_num else None,
            'numero': int(n) if isinstance(n, (int, float)) else k,
            'nombre': txt(f['Nombre'], 120),
            'grupo': txt(f.get('Grupo'), 60),
            'asiste_ceremonia': tres(f.get('Asist. ceremonia')),
            'invitacion': txt(f.get('Invitación'), 60),
            'confirmado': {'Si': 'si', 'No': 'no', 'No sé': 'pendiente'}[tres(f.get('Asist. convite'))],
            'puede_pagar': txt(f.get('Puede pagar'), 20),
            'prioridad': txt(f.get('Prioridad'), 20),
            'menu': txt(f.get('Menú'), 30) or 'Adulto',
            'detalle_para': txt(f.get('Detalle (para)'), 30),
            'detalle_personalizado': txt(f.get('Detalle personalizado'), 300),
            'detalle_listo': txt(f.get('Detalle listo'), 30),
            'intolerancias': dieta[:300],
            'notas_dieta': nd[:300],
            'necesidad_especial': txt(f.get('Necesidad especial'), 200),
            'pref_mesa': txt(f.get('Preferencias de mesa (sentar con / no con)'), 300),
            'notas': '',
        })
        if mesa_n in por_num and txt(f.get('Capitán'), 5).lower().replace('í', 'i') == 'si':
            m = por_num[mesa_n]
            if m['capitan'] is None: m['capitan'] = clave

    # ---- Tareas ----
    def fecha_rel(clave):
        d = {'3+ meses antes': -90, '2 meses antes': -60, '1 mes antes': -31, '2 semanas antes': -14,
             '1 semana antes': -7, 'día anterior': -1, 'día de la boda': 0}.get(clave.lower())
        return (BODA + dt.timedelta(days=d)).isoformat() if d is not None else None

    def bloque_de(area, titulo):
        if area == 'Misa': return 'ceremonia'
        if area == 'Convite y días clave': return 'convite'
        t = titulo.lower()
        if re.search(r'responsables|misa y delegaciones', t): return 'general'
        if re.search(r'viaje|luna de miel', t): return 'viaje'
        if re.search(r'ceremonia|iglesia|misa|párroco|parroco|arras|lecturas|coro', t): return 'ceremonia'
        if re.search(r'menú|menu|catering|mesas|salón|salon|música|musica|dj|animaci|chuches|dulces|barra|playlist|discurso|minutas|dietas', t): return 'convite'
        return 'general'

    ESTADO = {'pendiente': 'pendiente', 'en curso': 'en_curso', 'confirmado': 'en_curso', 'hecho': 'hecho'}
    NOSOTROS = {'yo', 'nosotros', 'novios', 'los novios', 'nosotras'}
    tareas = []

    def tarea(f, titulo, area, fase, delegable, **extra):
        titulo = txt(titulo, 200)
        if not titulo: return
        resp = txt(f.get('Responsable'), 60)
        if resp and resp.lower() in NOSOTROS: tipo, nombre = 'nosotros', ''
        elif resp: tipo, nombre = 'delegada', resp
        else: tipo, nombre = ('sin_asignar' if delegable else 'nosotros'), ''
        tareas.append({
            'titulo': titulo, 'area': area, 'bloque': bloque_de(area, titulo), 'fase': txt(fase, 60), 'categoria': txt(extra.get('categoria'), 60),
            'detalle': txt(extra.get('detalle'), 500),
            'estado': ESTADO.get(txt(f.get('Estado'), 30).lower(), 'pendiente'),
            'responsable_tipo': tipo, 'responsable_nombre': nombre,
            'suplente': txt(f.get('Suplente'), 60), 'telefono': txt(f.get('Teléfono'), 30),
            'cuando': txt(f.get('Cuándo / hora'), 100), 'lectura': txt(f.get('Lectura / texto'), 200),
            'avisado': tres(f.get('¿Avisado?')) == 'Si',
            'prioridad': 'media', 'fecha_limite': extra.get('fecha'),
            'notas': txt(f.get('Notas'), 1000),
        })

    if 'Misa' in wb.sheetnames:
        for f in filas(wb['Misa']):
            tarea(f, f.get('Momento / tarea'), 'Misa', f.get('Fase'), True, detalle=f.get('Detalle'))
    if 'Delegaciones' in wb.sheetnames:
        for f in filas(wb['Delegaciones']):
            tarea(f, f.get('Tarea'), 'Convite y días clave', f.get('Fase'), True,
                  categoria=f.get('Categoría'), fecha=fecha_rel(txt(f.get('Fase'), 40)))
    if 'Checklist' in wb.sheetnames:
        for f in filas(wb['Checklist']):
            tarea(f, f.get('Tarea'), 'Checklist', f.get('Plazo'), False, fecha=fecha_rel(txt(f.get('Plazo'), 40)))

    out = {'formato': 'boda-v1', 'mesas': mesas, 'invitados': invitados, 'tareas': tareas}
    with open(salida, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print(f'mesas {len(mesas)} · invitados {len(invitados)} · tareas {len(tareas)}')
    print('con mesa:', sum(1 for i in invitados if i['mesa']), '· capitanes:', sum(1 for m in mesas if m['capitan']))

def num(v):
    return round(float(v), 2) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0

def fecha_iso(v):
    return v.date().isoformat() if isinstance(v, (dt.datetime, dt.date)) and hasattr(v, 'date') else (v.isoformat() if isinstance(v, dt.date) else None)

def gastos(ruta, salida):
    """Gastos_Boda.xlsx -> boda-gastos.json (categorías con su previsto, pagos reales y cobros SIN nombres)."""
    wb = openpyxl.load_workbook(ruta)
    cats = []
    ws = wb['Resumen']
    r0 = next(r for r in range(1, 20) if ws.cell(r, 1).value == 'Categoría')
    for r in range(r0 + 1, ws.max_row + 1):
        nombre = txt(ws.cell(r, 1).value, 60)
        if not nombre or nombre.upper().startswith('TOTAL') or nombre.startswith('(') or nombre.lower().startswith('pagos sin'):
            if nombre.upper().startswith('TOTAL'): break
            continue
        cats.append({'clave': f'g{len(cats) + 1}', 'nombre': nombre, 'previsto': num(ws.cell(r, 2).value), 'orden': len(cats) + 1})
    por_nombre = {c['nombre']: c['clave'] for c in cats}

    pagos = []
    if 'Pagos' in wb.sheetnames:
        for f in filas(wb['Pagos'], 'Fecha'):
            concepto = txt(f.get('Concepto (el de la transferencia)'), 200)
            if concepto.upper().startswith('EJEMPLO') or not num(f.get('Importe')): continue
            pagos.append({'fecha': fecha_iso(f.get('Fecha')) or dt.date.today().isoformat(), 'categoria': por_nombre.get(txt(f.get('Categoría'), 60)),
                          'concepto': concepto, 'importe': num(f.get('Importe')), 'notas': txt(f.get('Notas'), 500)})
    cobros = []
    if 'Ingresos invitados' in wb.sheetnames:
        for f in filas(wb['Ingresos invitados'], 'Fecha'):
            if txt(f.get('Invitado'), 120).upper().startswith('EJEMPLO') or not num(f.get('Importe')): continue
            cobros.append({'fecha': fecha_iso(f.get('Fecha')) or dt.date.today().isoformat(), 'importe': num(f.get('Importe')),
                           'metodo': txt(f.get('Método'), 30) or 'Transferencia', 'notas': ''})  # sin nombres de invitados
    with open(salida, 'w', encoding='utf-8') as fh:
        json.dump({'formato': 'boda-v1', 'gastos': cats, 'pagos': pagos, 'cobros': cobros}, fh, ensure_ascii=False, indent=1)
    print(f'categorías {len(cats)} (previsto {sum(c["previsto"] for c in cats):.0f} €) · pagos {len(pagos)} · cobros {len(cobros)}')

if __name__ == '__main__':
    if len(sys.argv) > 1 and 'gastos' in sys.argv[1].lower():
        gastos(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'boda-gastos.json')
        sys.exit()
    main(sys.argv[1] if len(sys.argv) > 1 else 'Organizacion_Boda.xlsx',
         sys.argv[2] if len(sys.argv) > 2 else 'boda-import.json')
