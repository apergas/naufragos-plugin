---
name: naufragos
description: Abre la isla de Náufragos en el navegador, la para o cuenta cómo va. Solo cuando el usuario escribe /naufragos.
argument-hint: "[--auto] [parar | estado | -help] [--model haiku|sonnet|opus] [--sin-trabajo | --con-trabajo]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/run.mjs" *)
---

Ejecuta esta orden tal cual, sin leer código ni hacer nada más:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/run.mjs" $ARGUMENTS
```

Detrás del programa solo valen estas formas: nada, `abrir`, `parar`, `estado`, `-help`, `--auto`, `--sin-trabajo`, `--con-trabajo` o `--model` con `haiku`, `sonnet` u `opus`. Si la orden falla porque el usuario lo ha pedido con otras palabras, repítela una vez con la forma que corresponda: «cómo va» es `estado`, «ciérrala» es `parar` «ponla con opus» es `--model opus`, «la de antes» o «la que va sola» es `--auto` y «no cuentes mi trabajo» es `--sin-trabajo`.

Después cuéntale en dos o tres líneas lo que ha salido. Si ha salido la ayuda, cópiala entera, sin resumirla ni añadir nada. Si sigue fallando, enséñale el mensaje tal cual y no intentes arreglarlo sin que lo pida.
