<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth es una versión independiente de OpenCode Desktop. Trabaja con IA en dos chats con borradores propios y pregunta por un detalle sin interrumpir la tarea.

Si se agota la cuota, un modelo compatible puede continuar. Decide cuándo cambiar, cuánto esperar y si se pueden usar tarjetas de restablecimiento.

**[Descargar · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Instalación y primer inicio](#start)**

[Русский](../../README.md) · [English](README.en.md) · Español · [Todos los idiomas](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Dos sesiones independientes de Codeberth con distintos destinatarios y borradores en una misma ventana">
</picture>

[Suscripciones y límites](#limits) · [Carpetas de chats](#folders) · [Funciones](#features) · [Instalación y primer inicio](#start) · [Documentación](#docs)

Una sesión modifica la búsqueda y la otra comprueba las rutas: ábrelas en paralelo, deja un borrador en cada una y consulta el PR de la otra tarea sin salir de la sesión actual.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Consulta lateral sobre una búsqueda vacía junto a la tarea principal del proyecto «Atlas»">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Adjunta archivos, reintenta tras un fallo de red o continúa en otro chat. El borrador queda en el panel lateral.

<a name="limits"></a>

## Suscripciones y límites

Solo ante un rechazo por cuota antes de empezar la respuesta. La espera exige un plazo conocido (máximo inicial de 15 min). Tarjetas solo para Codex y GLM, una por cuenta cada 24 h. El canje solo se ha simulado.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Estrategia equilibrada para todos los proyectos, con los restablecimientos desactivados. Se omiten las acciones no disponibles o no autorizadas.">
</picture>

- **Ahorro**: Modelo gratuito → Suscripción → Espera → Restablecimiento
- **Equilibrada**: Suscripción → Modelo gratuito → Restablecimiento → Espera
- **Continua**: Restablecimiento → Suscripción → Modelo gratuito → Espera
- **Manual**: Modelo gratuito / Suscripción / Espera / Restablecimiento
- **Personalizada**: ↕ Espera → Suscripción → Modelo gratuito → Restablecimiento

Por defecto: Equilibrada. Las tarjetas están desactivadas en cada estrategia. Puedes elegir o cancelar. El modo automático reserva una tarjeta. Cambiar de modelo transmite el contexto y puede tener coste. La estimación de la API no es una factura.

Elige la estrategia por aplicación, proyecto, carpeta o chat. La carpeta no autoriza restablecimientos automáticos. Tras un cambio, la siguiente solicitud vuelve al modelo principal.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Cuotas y uso: ejemplo

A Codex le queda el 0 % de la cuota de cinco horas y el 58 % de la semanal.

<img width="455" src="../images/quota-limits.png" alt="A Codex le queda el 0 % de la cuota de cinco horas y el 58 % de la semanal.">

Consumo diario de tokens durante siete días. La línea amarilla muestra la tasa de aciertos de caché.

![Consumo diario de tokens durante siete días. La línea amarilla muestra la tasa de aciertos de caché.](../images/quota-usage.png)

<details>
<summary>Cuotas restantes de OpenAI y Anthropic.</summary>

![Cuotas restantes de OpenAI y Anthropic.](../images/quota-overview.png)

Uso por proveedor y coste estimado según las tarifas de la API en amarillo.

![Uso por proveedor y coste estimado según las tarifas de la API en amarillo.](../images/quota-models.png)

</details>

Atlas tiene dos restablecimientos. Cierra la ventana sin confirmar para conservar ambos.

<img width="510" src="../images/quota-reset.png" alt="Atlas tiene dos restablecimientos. Cierra la ventana sin confirmar para conservar ambos.">

<a name="folders"></a>

## Carpetas de chats

Agrupa chats sin mover archivos ni fusionar historiales. Comparte instrucciones, objetivo, notas y referencias si lo deseas. El modelo y el agente se aplican a chats nuevos. Cada chat puede tener su propia estrategia.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Crea la carpeta Documentación, mueve el chat de ayuda sobre la búsqueda desde Interfaz y elige la estrategia de ahorro para la nueva carpeta.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Consulta los límites y cuándo se restablecen si el proveedor lo indica. Cada chat tiene su propio navegador. Amplía las capturas en el chat. Interfaz en 14 idiomas.

`/btw` · Carpetas de chats · Suscripciones y límites · Quota GUI

Se mejoró la recuperación de la ventana y se revisaron los textos en ruso e inglés. [Versiones](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Instalación y primer inicio

Sin Developer ID ni notarización de Apple. Un servicio en la nube puede exigir cuenta, clave y pago. GitHub es opcional. El historial se guarda localmente. La nube recibe la solicitud y el contexto. Las reglas de acceso pueden exigir confirmación.

Abre la imagen de disco y arrastra Codeberth a «Aplicaciones». Expulsa la imagen y abre la aplicación desde «Aplicaciones». Abre la carpeta del proyecto y selecciona un proveedor disponible y un modelo. Puedes empezar con un chat vacío o migrar conversaciones existentes.

> Explica qué contiene esta carpeta y por qué archivo empezar. No cambies nada.

[Instalación y primer inicio](../guide.es.md)

## Qué ha cambiado respecto a OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Cuándo lo necesitas | Qué añade Codeberth |
|---|---|
| Tienes dos tareas en paralelo | Dos sesiones completas, una al lado de la otra. Cada una tiene su propio editor, destinatario y pestañas laterales. Se conservan el ancho de los paneles y los borradores. |
| Quieres aclarar un detalle de la respuesta, pero ya has escrito la pregunta principal | Una conversación lateral a partir de una cita seleccionada. Puedes llevar un único fragmento al borrador principal sin trasladar toda la conversación. |
| El pull request de la otra tarea ya está listo | Una tarjeta del PR en la propia fila de la sesión, con el estado y el enlace, sin cambiar de chat activo. |
| Vienes de otra herramienta | Un asistente reúne en un solo proyecto los chats que selecciones de varias fuentes. Las reglas y las notas se importan por separado, con una vista previa. |
| Varias modelos necesitan conocer las reglas del proyecto | Un editor del archivo de instrucciones y una memoria configurable con ámbitos personal y de proyecto. Tú decides qué guardar y qué compartir con los modelos. |
| Estás probando una aplicación de iOS con el agente | Un panel experimental del simulador muestra la pantalla en directo junto a la conversación. Ceder el control al agente es una acción independiente. |

OpenCode se encarga de la selección de modelos, la ejecución de herramientas, los permisos y MCP. El fork sigue siendo compatible con el historial local compartido. Sus principales cambios se centran en la ventana de trabajo, la importación de datos y la gestión del contexto.

El estado de la PR no indica si se han superado las comprobaciones automáticas de GitHub.

La memoria personal y del proyecto requiere la opción experimental `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Documentación

| Qué necesitas hacer | Dónde consultarlo |
|---|---|
| Empezar a usar la aplicación, instalarla o actualizarla | [Instalación y primer inicio](../guide.es.md) |
| Conocer las herramientas de la ventana de trabajo | [Funciones](#features) · [Galería](#gallery) |
| Importar conversaciones, reglas y notas | [Importación y memoria](../guide.es.md#import) |
| Entender dónde se guardan el historial y los ajustes y dónde están las herramientas | [Arquitectura, tecnologías y estructura del proyecto](../architecture.es.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Para la revisión de código

La CLI se compila a partir del código fuente de este mismo fork y se distribuye con la aplicación. El repositorio público no tiene GitHub Actions para Codeberth; los linters, la comprobación de tipos y un conjunto de pruebas seleccionadas se ejecutan en local. No se ha publicado el porcentaje de cobertura.

[Mapa de cambios, comandos de comparación y enlaces a las pruebas](../architecture.es.md#compare-with-opencode)

<a name="features"></a>

## Funciones

### Proyectos y tareas en paralelo

- Busca una sesión, abre una reciente o fija un proyecto. La sección «En curso» reúne las tareas activas y los resultados que aún no has visto. El filtro «Requieren respuesta» te ayuda a localizar las solicitudes pendientes de una decisión.
- Abre una sesión junto a la actual. Cada panel tiene su propio chat, campo de entrada, borrador y pestañas laterales. Puedes ajustar el ancho arrastrando el separador. Si la ventana es estrecha, puedes alternar entre los paneles abiertos; al ensancharla, se recupera la disposición anterior.
- Comprueba junto al editor a quién va dirigido el mensaje. La rama y la copia de trabajo ayudan a distinguir dos tareas del mismo repositorio. Abrir un chat al lado de otro no crea por sí solo una nueva copia de trabajo de Git.

### Conversaciones, objetivos y consultas

- Mantén la conversación principal con el agente, elige el modelo y adjunta contexto. Para convertir una tarea en un objetivo, activa el interruptor antes de enviarla. Puedes pausar, reanudar o borrar el objetivo.
- Selecciona un fragmento de la respuesta y haz una pregunta sobre la cita, o abre un chat lateral con el comando `/btw`. Las consultas tienen su propio historial y sus propios borradores. Puedes pasar el fragmento que necesites al borrador principal sin perder lo que ya habías escrito: tú decides cuándo enviarlo.
- Después de recibir una respuesta, puedes aceptar la sugerencia para el siguiente mensaje. Si falla la conexión, la acción «Continuar» retoma la solicitud sin volver a enviar el mismo texto.
- Sigue el progreso en el historial de actividad, incluidos los comentarios intermedios. El plan, las tareas, el contexto y los artefactos se abren cuando los necesitas, sin ocupar espacio permanentemente junto al editor.

### Archivos, comprobaciones y GitHub

- Desde el resumen del resultado, accede a los cambios de la copia de trabajo. La vista general muestra la rama, la base de comparación, la lista de archivos y las líneas añadidas y eliminadas. Los comentarios sobre una línea quedan vinculados al archivo de origen y al diff.
- El resumen de comprobaciones junto a la respuesta muestra los comandos y sus resultados. Así puedes distinguir las comprobaciones que se ejecutaron de las que el agente solo propuso ejecutar.
- Los enlaces a pull requests se agrupan **por sesión**. Puedes consultar el PR de otra tarea directamente desde el panel de navegación. Los enlaces repetidos aparecen una sola vez. Si hay metadatos disponibles, puedes ver si el PR está abierto, cerrado o ya se ha fusionado.
- Para los archivos locales, puedes ir al archivo de origen o usar las acciones de Finder. En el área lateral puedes abrir un archivo, un terminal o un navegador. Los enlaces a archivos de GitHub Releases permiten descargarlos.

### Instrucciones, memoria e importación desde otras herramientas

- El editor del proyecto permite abrir un `AGENTS.md` existente, usar `CLAUDE.md` como alternativa compatible o crear reglas. Si el archivo se modifica fuera del editor, este avisa del conflicto.
- Las notas de memoria pueden ser personales o de proyecto. Puedes desactivar el envío de las notas al modelo. Puedes editar, aceptar o rechazar una sugerencia surgida de la conversación; la sugerencia por sí sola no guarda nada.
- El asistente de importación admite el historial de Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor y Antigravity, así como el formato JSON portátil compatible. La memoria y las instrucciones se seleccionan por separado en la vista previa. [Cómo funciona la importación →](../guide.es.md#import)

**Asistente de importación de chats.** Para el proyecto «Atlas» se han seleccionado dos conversaciones: una de Claude Code y otra de Codex. El chat de Cursor no se importará.

![Asistente de importación de chats: carpeta de destino, tres fuentes y dos conversaciones seleccionadas](../images/chat-import.png)

**Memoria del proyecto.** La vista previa de «Atlas» muestra una nota general y dos del proyecto. La marca «Se incluirá en la solicitud» indica qué notas recibirá el modelo.

![Ajustes de memoria con el proyecto «Atlas» seleccionado y los ámbitos de las notas](../images/project-memory.png)

### Herramientas de desarrollo y simulador de iOS

- El cliente utiliza las funciones de OpenCode: proveedores de modelos, agentes, herramientas, permisos, plugins y servidores MCP. La disponibilidad de cada integración depende de la configuración del servicio.
- El panel experimental de iOS Simulator muestra el dispositivo junto al chat: puedes elegir el dispositivo y la versión de iOS, ver la pantalla en directo, tocar y deslizar. Se necesitan macOS, Xcode y el entorno de ejecución del simulador. El control por parte del agente se activa por separado para el dispositivo seleccionado y requiere que la integración esté configurada.

**El simulador junto al chat.** A la izquierda se habla de cómo comprobar los gestos en el proyecto «Atlas»; a la derecha, un iPhone 17 ejecuta la aplicación de prueba. Sobre la pantalla del dispositivo aparece el botón «Ceder el control al agente».

![Codeberth con el tema «Rosa empolvado»: chat sobre la comprobación de toques y pantalla del simulador de un iPhone 17 con iOS 27.2 en el panel contiguo](../images/ios-simulator.png)

<a name="gallery"></a>

## Galería

Las capturas se hicieron con el tema estándar de Codeberth «Rosa empolvado» y el proyecto ficticio «Atlas». En la sesión principal se habla de la búsqueda en el catálogo; en la otra, de las rutas. En la primera captura del README se ven ambos editores; más arriba aparece una consulta lateral con su propio campo de entrada.

**PR de la otra tarea.** Está abierta la tarjeta del PR de la sesión «Rutas del catálogo», mientras el borrador de la pregunta sobre la búsqueda permanece en la sesión actual.

![Vista del pull request de un chat contiguo desde la lista de sesiones](../images/pull-requests.png)

**Sesión principal.** La respuesta del agente, el resultado del trabajo y la siguiente pregunta en borrador.

![Chat «Búsqueda en el catálogo» con un plan de cambios y un mensaje sin enviar](../images/session.png)

**Revisión de la copia de trabajo.** La respuesta sigue a la izquierda; a la derecha se muestran la rama, la base de comparación y el archivo modificado.

![Panel de cambios de Git para src/catalog/search.ts junto a la conversación sobre la tarea](../images/review.png)

## Tecnologías

| Componente | Implementación |
|---|---|
| Aplicación de escritorio | Electron, electron-vite, electron-builder |
| Interfaz | TypeScript, SolidJS, Vite, componentes compartidos de OpenCode |
| Servicio y herramientas | Bun, Effect, CLI de OpenCode con los cambios de Codeberth |
| Datos locales | SQLite, Drizzle ORM; ajustes de la interfaz en el perfil de la aplicación |
| Comprobaciones | Bun Test, Playwright, escenarios aislados de Chromium y Electron |
| Distribución | Imagen DMG para Apple Silicon; las versiones de Codeberth se publican en GitHub Releases |

[Más información sobre las capas de la aplicación y las comprobaciones →](../architecture.es.md)

## Origen y licencia

El autor del fork es [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). La base original es OpenCode; las correcciones posteriores se incorporan por separado. Proyecto original y sus colaboradores: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licencia MIT](../../LICENSE).
