---
name: naufragos
description: Abre la isla de Náufragos en el navegador, la para o cuenta cómo va. Solo cuando el usuario escribe /naufragos.
argument-hint: "[abrir | parar | estado | -help] [--model haiku|sonnet|opus]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/run.mjs" *)
---

Lo que pide el usuario: «$ARGUMENTS». Elige una sola palabra: `parar` si quiere pararla o cerrarla, `estado` si pregunta cómo va y `abrir` en cualquier otro caso o si no dice nada.

Ejecuta una vez, sin leer código ni hacer nada más:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/run.mjs" abrir
```

(cambiando `abrir` por la palabra elegida. Si nombra un modelo, con `--model` o de palabra, usa `abrir` y añade al final `--model` y el nombre que ha dicho). Después cuéntale en dos o tres líneas lo que ha salido; con `ayuda`, copia la salida entera, sin resumirla ni añadir nada. Si ha fallado, enséñale el mensaje tal cual y no intentes arreglarlo sin que lo pida.
