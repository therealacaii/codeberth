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

El árbol de trabajo es un monorepositorio de TypeScript con espacios de trabajo de Bun. La versión base de Bun es la 1.4.4. Vite compila la interfaz de SolidJS, electron-vite compila las partes de la aplicación de escritorio y electron-builder genera el paquete para macOS y la imagen DMG. La distribución de escritorio incluye la CLI. El usuario no necesita compilarla por separado.

<a name="compare-with-opencode"></a>

## Cómo comprobar las diferencias con OpenCode

La base es OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`) y la instantánea del fork es `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. El historial público de Codeberth comienza con un commit propio, por lo que se comparan dos árboles:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Área | Archivos | Por dónde empezar la revisión |
|---|---:|---|
| `packages/app` | 149 | Navegación, disposición de las sesiones, editor y ajustes |
| `packages/gui-plugins` | 60 | Chat lateral, revisión de Git, simulador y notificaciones |
| `packages/desktop` | 44 | Importación, perfil de la aplicación, inicio del servicio y empaquetado |
| `packages/core` | 23 | Memoria, instrucciones, sesiones y proveedores |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | Contratos HTTP, manejadores, esquema de errores y cliente generado |
| `packages/session-ui`, `packages/ui` | 20 | Cronología, componentes y tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Asistente del simulador, contrato de plugins y formato de versión |
| Fuera de `packages/` | 87 | Documentación, imágenes, configuración de compilación y flujos de trabajo eliminados del repositorio original |

**CLI.** Codeberth es un fork del monorepositorio de OpenCode. Su [script de compilación de la CLI](../packages/cli/script/build.ts) genera el binario a partir del mismo árbol que la aplicación. Electron incluye `opencode-cli` y `opencode-cli.version` en los [recursos de la aplicación](../packages/desktop/electron-builder.config.ts). En esta instantánea, `packages/cli/src` coincide con el repositorio original. La única diferencia en `packages/cli` es el [plugin auxiliar para el simulador](../packages/cli/script/preview-simulator-agent/index.ts). El servicio compilado incorpora los cambios del núcleo y del servidor. Para distribuirlo, no hace falta aplicar un parche al binario ya compilado ni usar un envoltorio sobre una instalación existente de OpenCode.

**Pruebas.** En la comparación se añadieron 10 archivos `*.test.*` / `*.spec.*`, se modificaron 42 y se eliminó 1. Estas cifras corresponden al número de archivos; no se ha publicado el porcentaje de cobertura. Ejemplos: [chats en paralelo y restauración de borradores](../packages/app/e2e/regression/new-navigation.spec.ts), [aislamiento de las preguntas del chat lateral](../packages/app/e2e/regression/btw-sidebar.spec.ts), [continuación tras un error del proveedor](../packages/app/e2e/regression/timeline-stream.spec.ts), [prueba del componente separador](../packages/app/component-tests/resize-handle.spec.ts), [memoria del proyecto](../packages/core/test/personal-memory.test.ts), [importación de chats](../packages/desktop/src/main/files/chat-import.test.ts) y [comprobación de actualizaciones](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linter, comprobación de tipos y CI.** Desde la raíz, ejecuta `bun install --frozen-lockfile`, seguido de `bun run check` (incluye Oxlint, ast-grep y la comprobación de tipos de los paquetes mediante Turbo) y `bun run lint:changed "$base"` para los archivos TypeScript modificados de la interfaz gráfica. Las pruebas unitarias se ejecutan desde los directorios de los paquetes, por ejemplo, con `cd packages/core && bun test test/personal-memory.test.ts`. El repositorio público no tiene GitHub Actions configuradas. Si Husky está instalado, el [hook de pre-push](../.husky/pre-push) ejecuta el linter sobre los archivos modificados y ejecuta la comprobación general. La compilación de la versión y la comprobación de que la aplicación se inicia desde el DMG en un perfil separado se realizan localmente. No se ha publicado una ejecución completa de todas las pruebas del repositorio original.

[Volver a la descripción general de Codeberth](readme/README.es.md)
