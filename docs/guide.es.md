# Instalación y primer inicio

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth es compatible con la aplicación móvil de OpenCode. En el Mac, abre los ajustes de vinculación de dispositivos de Codeberth y escanea el código QR con OpenCode en el teléfono.

Sin Developer ID ni notarización de Apple. Un servicio en la nube puede exigir cuenta, clave y pago. GitHub es opcional. El historial se guarda localmente. La nube recibe la solicitud y el contexto. Las reglas de acceso pueden exigir confirmación.

1. En la versión elegida, descarga el archivo con el formato `Codeberth-2.5.0-22-arm64.dmg`. Los archivos *Source code* no son instaladores.
2. Abre la imagen de disco y arrastra Codeberth a «Aplicaciones». Expulsa la imagen y abre la aplicación desde «Aplicaciones».
3. Si macOS bloquea el primer inicio, comprueba el origen de la descarga. El permiso para abrir esa aplicación en concreto se encuentra en «Ajustes del Sistema → Privacidad y seguridad».
4. Abre la carpeta del proyecto y selecciona un proveedor disponible y un modelo. Puedes empezar con un chat vacío o migrar conversaciones existentes.

## Configuración del simulador de iOS

Abre el panel del simulador junto al chat. Si aún no tienes Xcode, haz clic en «Instalar Xcode desde App Store», abre Xcode y completa la configuración. Si solo están seleccionadas las Command Line Tools, selecciona la instalación completa de Xcode en Xcode → Settings → Locations. En Codeberth, haz clic en «Actualizar lista de dispositivos» y luego en «Instalar herramientas del simulador». Si es necesario, descarga el entorno de ejecución de iOS desde el panel y selecciona un dispositivo.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Suscripciones y límites](readme/README.es.md#limits)

## Ventana de trabajo

[Carpetas de chats](readme/README.es.md#folders) · `/btw` — Adjunta archivos, reintenta tras un fallo de red o continúa en otro chat. El borrador queda en el panel lateral.

Selecciona un proyecto en el panel de navegación y describe la tarea. Si tienes una pregunta sobre un fragmento de la respuesta, selecciónalo y haz la pregunta en el chat lateral. Para trabajar en otra tarea en paralelo, selecciona «Abrir al lado» en la sesión correspondiente. Es una conversación independiente, pero ambas tareas pueden trabajar con los mismos archivos: comprueba la rama y el directorio antes de editar.

Cuando el agente termine, abre el resumen de las comprobaciones y haz clic en «Ver cambios». El diff local corresponde a la copia de trabajo, mientras que la lista de PR corresponde a los enlaces de la sesión seleccionada. Son fuentes distintas: que haya una PR no significa que todos los cambios locales ya se hayan enviado a GitHub.

<a name="import"></a>

## Migración de datos

En el asistente de primer inicio o mediante el comando de migración de la paleta, selecciona el origen y el proyecto de destino. Para el historial, se admiten Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity y JSON portable. El asistente lee los formatos locales compatibles. Si repites la importación, las conversaciones que el asistente reconoce no se añaden por segunda vez.

Migrar chats, notas de memoria y reglas del proyecto son operaciones distintas. En la vista previa del contexto, marca las entradas que quieras importar. Puedes editar una nota antes de guardarla. Importar notas no activa por sí solo su envío al modelo.

- **Reglas del repositorio:** «Ajustes → Proyectos → proyecto correspondiente → General». Los cambios se guardan en el archivo de reglas del proyecto y pueden incorporarse a Git.
- **Memoria personal y del proyecto:** sección de personalización de los ajustes. Comprueba el ámbito de cada nota y habilita el uso de la memoria solo para las notas que quieras enviar al modelo.
- **Historial compartido de OpenCode:** si te conectas al mismo servicio local, no hace falta migrar sus sesiones manualmente. El historial pertenece al servicio, mientras que Codeberth tiene su propio perfil de interfaz.

## Actualización de la aplicación

En la implementación local, Codeberth consulta sus propias versiones en GitHub al iniciarse y, si está activada la comprobación automática, vuelve a consultarlas cada 10 minutos. Para comprobarlas manualmente: **Ajustes → General → Actualizaciones**.

Cuando se publique una versión más reciente con una imagen compatible, selecciona **«Descargar actualización»**. Una vez descargada, cierra Codeberth y reemplaza la aplicación en «Aplicaciones». La primera versión no incluye la instalación automática con reinicio. Actualizar el OpenCode original tampoco actualiza Codeberth.app: la aplicación requiere una versión independiente del fork.

[Volver a la descripción general de Codeberth](readme/README.es.md)
