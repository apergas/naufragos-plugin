---
name: naufragos
description: Abre la isla de Náufragos en el navegador, la para o cuenta cómo va. Solo cuando el usuario escribe /naufragos.
argument-hint: "[abrir | parar | estado | -help] [--model haiku|sonnet|opus]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/run.mjs" *)
---

Ejecuta esta orden tal cual, sin leer código ni hacer nada más:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/run.mjs" $ARGUMENTS
```

Detrás del programa solo valen estas formas: nada, `abrir`, `parar`, `estado`, `-help` o `--model` con `haiku`, `sonnet` u `opus`. Si la orden falla porque el usuario lo ha pedido con otras palabras, repítela una vez con la forma que corresponda: «cómo va» es `estado`, «ciérrala» es `parar` y «ponla con opus» es `--model opus`.

Después cuéntale en dos o tres líneas lo que ha salido. Si ha salido la ayuda, cópiala entera, sin resumirla ni añadir nada. Si sigue fallando, enséñale el mensaje tal cual y no intentes arreglarlo sin que lo pida.
