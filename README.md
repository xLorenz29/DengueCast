# DengueCast

**Pronóstico de dengue por distrito para la costa norte del Perú (Piura, Tumbes y Lambayeque), con una a cuatro semanas de anticipación.**

DengueCast ayuda a decidir **dónde conviene mirar primero**. Para cada uno de los 112 distritos estima cuántos casos se esperan, qué tan probable es una alarma o un brote, por qué, y qué acción se sugiere. Está pensado para equipos de salud, municipalidades y cualquier persona que quiera entender el riesgo de su zona.

> Proyecto académico de apoyo a la decisión. Un nivel alto significa **«revisar primero»**, no «brote confirmado». No reemplaza la vigilancia epidemiológica oficial.

---

## Contenido

1. [Qué puedes hacer](#qué-puedes-hacer)
2. [Cómo leer los niveles](#cómo-leer-los-niveles)
3. [Cómo funciona el pronóstico](#cómo-funciona-el-pronóstico)
4. [Qué tan bien funciona](#qué-tan-bien-funciona)
5. [Datos y fuentes](#datos-y-fuentes)
6. [Estructura del repositorio](#estructura-del-repositorio)
7. [Ejecutar en tu computadora](#ejecutar-en-tu-computadora)
8. [Publicar en Netlify](#publicar-en-netlify)
9. [Limitaciones](#limitaciones)
10. [Créditos y licencias](#créditos-y-licencias)

---

## Qué puedes hacer

La página tiene dos partes: **Inicio**, que presenta el proyecto, y el **Explorador**, donde se trabaja. Cada sección del Explorador tiene su propia dirección (`#mapa`, `#mas-afectados`, etc.), así que se puede compartir un enlace directo.

| Sección | Para qué sirve |
|---|---|
| **Mapa** (`#mapa`) | Ver el nivel de riesgo de cada distrito. Al elegir departamento, provincia o distrito, el mapa se acerca y resalta la zona. La ficha muestra una **vista sencilla** (nivel, casos esperados, tendencia, por qué y qué hacer) y un botón **Mayor detalle** con la ficha técnica completa. |
| **Más afectados** (`#mas-afectados`) | Los 5 lugares con más riesgo en un gráfico de barras y la tabla de los 20 primeros, con conteos por nivel. |
| **Pronóstico** (`#pronostico`) | Por provincia, el pronóstico frente a lo que realmente ocurrió en 2020–2025, con su rango P10–P90. |
| **Analítica** (`#analitica`) | Doce gráficos sobre territorio, tiempo y desempeño del modelo, con los mismos filtros del mapa. |
| **Historial** (`#historial`) | Casos notificados por año. |
| **Evidencia** (`#evidencia`) | Métodos comparados, vigencia de cada fuente y límites conocidos. |
| **Asistente** (botón «¿Dudas? Pregúntame») | Chat que explica cada parte de la página en palabras sencillas y responde «¿cómo está mi distrito?» con el pronóstico vigente. |

En todas las vistas se elige la **semana de corte** (la última semana con datos que se usa) y la **anticipación** (de 1 a 4 semanas hacia adelante).

## Cómo leer los niveles

| Color | Vista sencilla | Qué significa |
|---|---|---|
| 🟩 Verde | Riesgo bajo | Sin señales de alarma. |
| 🟨 Amarillo | Riesgo moderado | Probabilidad moderada de que los casos superen lo habitual (alarma). |
| 🟧 Naranja | Riesgo alto | Probabilidad alta de alarma. |
| 🟥 Rojo | Riesgo muy alto | Probabilidad alta de brote. |

Definiciones usadas por el modelo, por distrito:

- **Alarma**: casos por encima del percentil 75 de su canal endémico (años no epidémicos) y al menos 5 casos.
- **Brote**: casos por encima del percentil 95 de su historia y al menos 15 casos.

## Cómo funciona el pronóstico

El pronóstico se construye en dos capas.

**1. Provincia (14 provincias).** Un modelo estadístico (GLM Poisson regularizado) pronostica los casos semanales de cada provincia a partir de:

- los casos recientes y su tendencia;
- la temperatura (ERA5) y la lluvia (PISCO) de las últimas semanas;
- el estado del mar frente a la costa (índice El Niño costero, ICEN, con 2 a 6 meses de rezago);
- la época del año.

El rango de incertidumbre (P10–P90) sale de una distribución binomial negativa.

**2. Distrito (112 distritos).** El distrito **no tiene un modelo propio**: recibe una parte del pronóstico de su provincia según cuántos casos ha aportado en las últimas 8 semanas, suavizada con su participación de los últimos cinco años:

```
pronóstico del distrito = pronóstico provincial × (d8 + 10 · s_larga) / (p8 + 10)
```

- `d8`, `p8`: casos del distrito y de la provincia en las últimas 8 semanas.
- `s_larga`: participación del distrito en 260 semanas.

Cada distrito tiene después su propia incertidumbre y sus propios umbrales de color.

**Los motivos («¿Por qué?»)** son las tres variables que más empujaron el pronóstico de la provincia en esa semana (casos, temperatura, lluvia o El Niño), indicando si aumentan o reducen el riesgo.

## Qué tan bien funciona

Evaluación retrospectiva. Los métodos se eligieron con validación 2012–2019 (provincia) o 2015–2019 (distrito), y la prueba final 2020–2025 se abrió una sola vez.

**Provincia: error medio (MAE, en casos por semana)**

| Anticipación | Modelo | Frente a repetir la última semana |
|---|---:|---|
| 1 semana | 13,0 | 1,13× (no mejora) |
| 2 semanas | 17,8 | 1,00× (empata) |
| 3 semanas | 22,0 | 0,90× (mejor) |
| 4 semanas | 25,1 | 0,83× (mejor) |

Detección en provincia: alarma con 92 % de sensibilidad y 14 % de falsos positivos; brote con 96 % de sensibilidad y 11 % de falsos positivos.

**Distrito: error medio en la prueba**

| Anticipación | Reparto suavizado (elegido) | Repetir la última semana |
|---|---:|---:|
| 1 semana | 2,40 | **2,01** |
| 2 semanas | 2,96 | **2,83** |
| 3 semanas | **3,43** | 3,64 |
| 4 semanas | **3,79** | 4,36 |

El rango P10–P90 contuvo el valor real el 92 % de las veces.

**Lectura práctica:** el modelo aporta más **a 3 y 4 semanas**. A 1 y 2 semanas, mirar los casos más recientes funciona igual o mejor.

## Datos y fuentes

| Dato | Fuente |
|---|---|
| Casos de dengue 2000–2025 | MINSA, Plataforma Nacional de Datos Abiertos (vigilancia epidemiológica) |
| Casos semanales 2026 | Sala situacional del CDC Perú (MINSA) |
| Temperatura | ERA5, Copernicus Climate Change Service |
| Lluvia | PISCO v3, SENAMHI |
| Estaciones meteorológicas recientes | SENAMHI (calibradas contra ERA5/PISCO; sin control de calidad oficial) |
| El Niño costero (ICEN) | Calculado con NOAA OISST, climatología 1991–2020 (aproximación al ICEN oficial del ENFEN) |
| Límites distritales | Cartografía del Censo INEI 2007 |

Este repositorio incluye **solo conteos agregados por distrito/provincia y semana**. No contiene datos individuales de pacientes.

## Estructura del repositorio

Este repositorio contiene el **sitio web estático** listo para publicar. No necesita compilación ni dependencias.

```
index.html                 Página principal (Inicio + Explorador)
assets/
  css/denguecast.css       Estilos del diseño actual
  css/*.css                Estilos heredados (no se cargan)
  js/app.js                Lógica principal: mapa, fichas, tablas y gráficos
  js/ux2026.js             Filtros en cascada, acercamiento del mapa, analítica y estado de fuentes
  js/efectos.js            Capa visual: navegación por páginas, ficha sencilla, gráfico de más afectados y título animado
  js/chatbot.js            Asistente de ayuda (chat) que explica la página y consulta el pronóstico vigente
  css/chatbot.css          Estilos del asistente
  fonts/                   IBM Plex Sans, Sans Condensed y Mono (archivos locales, licencia OFL)
  img/                     Foto del banner, ícono, favicon y capturas de cada vista
data/
  datos.js                 Datos provinciales: series, pronósticos, motivos y referencias
  distrital_v2.js          Contrato distrital v2 (catálogo y geometrías)
  distrital_v3.js          Pronóstico distrital vigente (run_06_distrital)
  distritos.geojson        Polígonos distritales
  distritos_validos.csv    Ubigeos válidos
  plantilla_casos_semanales.csv   Plantilla para cargar casos (requiere el servidor local)
netlify.toml               Cabeceras de caché para Netlify
```

El modelo, el entrenamiento, el servidor local y las pruebas viven en el paquete completo del proyecto (`DengueCast_Codigo_Datos_Documentacion`), que no forma parte de este repositorio.

## Asistente de ayuda

En todas las páginas aparece, abajo a la derecha, el botón **«¿Dudas? Pregúntame»** (con un zancudo). Abre un chat pensado para vecinos y para quien entra por primera vez:

- **Habla como una persona:** entiende frases completas como *«hola, ¿cómo estará Chulucanas? ¿qué debo de hacer?»* (saludo + lugar + pedido) y responde primero lo que le importa al vecino: el riesgo en palabras simples y **qué puede hacer en su casa**, según el nivel. El detalle técnico queda en «Ver detalle técnico».
- **Tarjeta del lugar:** nivel, casos esperados, botones de **1 a 4 semanas** que actualizan la tarjeta y un gráfico de las últimas 12 semanas más el pronóstico. Botón para verlo en el mapa.
- **Recuerda tu distrito** (*«vivo en Castilla»*) en este navegador; luego basta *«¿cómo está mi distrito?»*.
- **Compara lugares** (*«compara Castilla y Sullana»*), sugiere distritos mientras se escribe, tolera errores de tipeo (*«castila»*) y entiende seguimientos (*«¿y a 4 semanas?»*).
- **Preguntas cotidianas:** fiebre (con prioridad y atención especial a niños), síntomas, qué hacer si ya tienes dengue, si da dos veces, vacuna (Qdenga, 10 a 20 años en regiones priorizadas según el MINSA 2026), embarazo y niños, contagio, a qué hora pica, repelente, fumigación, abate, viajes, por qué hay tanto dengue este año y cuándo bajaría.
- **Lista interactiva «Revisar mi casa paso a paso»** con casillas y barra de avance.
- **Explica la página:** cada sección, color y término; *«Explícame esta pantalla»* responde según la vista abierta.
- **Dictado por voz** donde el navegador lo permite (Chrome, Edge).
- **Funciona sin servidor ni claves**: corre en el navegador con los mismos datos de `data/`, no envía lo que se escribe a ningún lado y no da diagnósticos médicos.

Para agregar o cambiar respuestas, edita la lista `KB` en `assets/js/chatbot.js`: cada entrada tiene sus frases clave (`keys`, sin tildes) y su respuesta (`a`).

## Ejecutar en tu computadora

Opción rápida: abre `index.html` con doble clic. Funciona sin internet con los datos incluidos.

Opción con servidor (recomendada, para que las direcciones `#mapa`, etc. se comporten como en la web):

```bash
python -m http.server 8000
# y abre http://localhost:8000
```

Sin el servidor del proyecto completo, la página muestra el aviso **«Modo local activo»**. Es normal: todos los datos y vistas funcionan, salvo **Actualizar casos, clima, océano y pronóstico** y **Cargar casos semanales (CSV)**, que necesitan ese servidor.

## Publicar en Netlify

1. En [app.netlify.com](https://app.netlify.com): **Add new site → Import an existing project → GitHub** y elige este repositorio.
2. **Build command**: vacío. **Publish directory**: `.`
3. **Deploy**.

Cada `git push` a `main` vuelve a publicar el sitio automáticamente.

Para actualizar los datos: en el paquete completo, ejecutar `py modelo/actualizar_todo.py`, copiar los archivos nuevos de `interfaz/data/` a `data/` de este repositorio y hacer `git push`.

## Limitaciones

1. A 1 y 2 semanas, repetir los casos más recientes funciona igual o mejor que el modelo.
2. El distrito no tiene modelo propio: hereda el pronóstico de su provincia, y todos los distritos de una provincia comparten el mismo clima.
3. Los umbrales de color distritales se fijaron después de abrir la prueba final; sus cifras de precisión son optimistas.
4. El ICEN de 2026 (+5,47) supera el máximo visto en el entrenamiento (+3,15). Su efecto se limita a ese máximo, así que el riesgo podría estar subestimado.
5. Los picos extremos pueden quedar subestimados.
6. La evaluación es retrospectiva y con datos completos; en la práctica hay retrasos de notificación.
7. 9 de los 112 distritos no tienen polígono en la cartografía de 2007: se pronostican igual, pero no aparecen en el mapa (se eligen desde el selector).

**Antes de un uso operativo** haría falta una fuente oficial semanal de casos, control de retrasos de notificación, cartografía y población actualizadas, una prueba prospectiva 2026–2027 y validación epidemiológica externa.

## Créditos y licencias

- **Base científica:** Mills C, Donnelly CA. *Climate-based modelling and forecasting of dengue in three endemic departments of Peru.* PLOS Neglected Tropical Diseases, 2024.
- **Datos:** MINSA / CDC Perú, Copernicus (ERA5), SENAMHI (PISCO y estaciones), NOAA (OISST), INEI (cartografía 2007). Cada fuente conserva sus propios términos de uso.
- **Tipografía:** IBM Plex, © IBM Corp., bajo SIL Open Font License 1.1 (`assets/fonts/LICENSE-OFL.txt`).
- **Imagen del banner** (`assets/img/dengue.jpg`): verificar su licencia antes de un uso público o comercial.
