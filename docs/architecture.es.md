# Cómo funciona Codeberth

La ventana de la aplicación y la ejecución de las tareas están separadas. La interfaz muestra las sesiones y envía comandos; el servicio local guarda el historial e invoca los modelos y las herramientas. Así, dos paneles abiertos pueden tener borradores independientes y trabajar con el mismo servicio.

| Capa | De qué se encarga | Dónde se encuentra en el árbol de trabajo |
|---|---|---|
| Entorno de escritorio | Ventanas de Electron, integración con macOS y Finder, inicio del servicio y conexión a él, empaquetado de la aplicación | `packages/desktop` |
| Interfaz | Proyectos, navegación, editor de mensajes, disposición de varias sesiones, ajustes y localización | `packages/app` |
| Cronología y componentes | Mensajes, resultados de las herramientas, controles y tema | `packages/session-ui`, `packages/ui` |
| Herramientas de la ventana | Chat lateral, navegador, archivos, terminal, revisión de Git, contexto, objetivo, simulador y actualizaciones | `packages/gui-plugins` |
| Cliente y API | Esquemas, protocolo, API HTTP, solicitudes del cliente y eventos para actualizar la interfaz | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Ejecución | Sesiones, modelos, permisos, MCP, herramientas, cola de mensajes y migraciones de SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Ejecutable que se distribuye con la aplicación y permite iniciar el servicio | `packages/cli` |

## Del mensaje al resultado

1. El usuario elige un modelo y envía un mensaje desde un panel concreto. Los borradores de los demás paneles se conservan.
2. El cliente envía al servicio la solicitud con el identificador de sesión. El servicio la pone en cola y guarda el estado.
3. El núcleo selecciona el modelo, las instrucciones y las herramientas permitidas para la tarea. La memoria añadida manualmente se tiene en cuenta según los ajustes.
4. Los eventos del servicio actualizan la cronología. Desde el resultado puedes ir al archivo, a las comprobaciones o a la vista general de la copia de trabajo. Si tienes una pregunta sobre un fragmento citado, puedes hacerla por separado en el chat lateral.

## Dónde se guardan los datos

Las sesiones y la memoria gestionada pertenecen al servicio. Los archivos adjuntos están vinculados a registros de la base de datos y al almacén de archivos. Las reglas del proyecto se guardan en el propio repositorio. El entorno de escritorio de Codeberth tiene su propio perfil de interfaz. Al conectarse a un servicio compartido de OpenCode compatible, el usuario puede ver el historial de ese servicio. Que el historial se guarde localmente no significa que la generación sea autónoma: el procesamiento de las solicitudes depende del proveedor del modelo elegido.

## Compilación y comprobaciones

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

El árbol de trabajo es un monorepositorio de TypeScript con espacios de trabajo de Bun. La versión base de Bun es la 1.4.4. Vite compila la interfaz de SolidJS, electron-vite compila las partes de la aplicación de escritorio y electron-builder genera el paquete para macOS y la imagen DMG. La distribución de escritorio incluye la CLI. El usuario no necesita compilarla por separado.

<a name="compare-with-opencode"></a>

## Cómo comprobar las diferencias con OpenCode

La base es OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`) y la instantánea del fork es `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. El historial público de Codeberth comienza con un commit propio, por lo que se comparan dos árboles:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Volver a la descripción general de Codeberth](readme/README.es.md)
