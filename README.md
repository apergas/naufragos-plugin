# Náufragos

**Una isla en 3D que crece mientras programas.** Seis náufragos llegan a una playa y se las apañan: buscan comida, se hacen amigos, discuten, se enamoran y eligen a quien manda. Lo que trabajas con Claude Code les llega en cajas por el mar, y con ellas levantan su aldea. Tú trabajas; al abrirla, ves qué ha cambiado.

No tiene final. La abres un rato, la cierras y, al volver, sigue donde la dejaste.

![La isla en otoño, con el campamento, el faro y la barca](imagenes/isla.jpg)

## Qué pasa en la isla

- **Una aldea que crece.** Empiezan con una hoguera y un refugio de hojas. Después el jefe elige qué construir y dice por qué: taller, barca, faro, corral, escuela, casas para las parejas… Lo que ya está se puede mejorar, y un tótem recuerda lo más importante que ha pasado.
- **Gente con carácter.** Cada uno tiene su forma de ser, un secreto, recuerdos y relaciones que cambian con lo que se hacen unos a otros.
- **Una aldea con jefe.** Se vota, el jefe reparte el trabajo y un consejo se reúne junto al fuego. No todos obedecen, y al que lo hace mal le quitan el puesto.
- **Dilemas.** Se acaba la medicina, alguien guarda comida a escondidas… Un modelo de Claude decide según el carácter de cada uno, y las consecuencias duran.
- **Generaciones.** Nacen niños, llegan náufragos nuevos, la gente envejece y muere, y algunos se marchan. Si no queda nadie, llega otro grupo y encuentra lo que dejaron los anteriores.
- **Día y noche, tormentas y cuatro estaciones.**

![El campamento nevado en invierno](imagenes/invierno.jpg)

## Tu trabajo hace crecer la isla

| En tu trabajo | En la isla |
|---|---|
| Claude escribe 5.000 tokens | Una caja: vale por una unidad de madera, piedra o fibra |
| Haces un commit | Dos cajas (hasta 10 commits al día) |
| Pasan las pruebas | Una cesta de comida (una cada media hora) |
| Sacas una versión (`git tag v1.2.0`) | Un barco con 40 cajas (uno al día) |

- **No hace falta tenerla abierta.** Todo se va apuntando y, al abrirla, las cajas están en la playa, la obra ha avanzado y un resumen te lo cuenta.
- **Solo premia.** Si no trabajas, la aldea no crece, pero nadie pasa hambre por eso. Si las pruebas fallan, no pasa nada.
- **No gasta tokens.** Contar tu trabajo no hace ninguna consulta. Y al revés: los que te sobren no se pueden pasar a la isla, porque el límite de uso no se traspasa.
- **La campana.** Con la isla abierta, si Claude termina, te pregunta algo o pide permiso, alguien te hace señas y la pestaña pone «🔔 Claude te espera». El sonido empieza apagado: se enciende con el botón `🔕`.
- **¿Prefieres que vaya sola?** `/naufragos --auto` abre otra isla que crece por su cuenta, sin mirar tu trabajo. Son dos islas distintas y se ve una cada vez.

### Qué guarda de tu trabajo

- **Guarda** la hora, qué tipo de cosa pasó y una cantidad. Las sesiones y los commits, solo como una huella que no se puede deshacer.
- **No guarda nunca** código, mensajes, órdenes, nombres de proyectos ni rutas. Para contar tiene que leer el registro de la sesión y las órdenes que ejecuta Claude, pero no copia nada de ellos.
- **No sale de tu ordenador**, y a la IA de la isla tampoco se le cuenta en qué trabajas.
- **Se apaga** con `/naufragos --sin-trabajo` y se enciende con `/naufragos --con-trabajo`. Los avisos vienen encendidos al instalar.

Lo hace un programa corto que puedes leer: [`aviso.mjs`](plugins/naufragos/scripts/aviso.mjs).

## Qué necesitas

- [Claude Code](https://claude.com/claude-code) con una suscripción de Claude.
- [Node.js](https://nodejs.org) 22.18 o posterior. Para ver la tuya: `node --version`.
- macOS o Linux, y un navegador actual. De momento solo se ha probado en macOS.

## Instalar

Escribe estas dos órdenes en Claude Code, una detrás de otra:

```
/plugin marketplace add apergas/naufragos-plugin
```

```
/plugin install naufragos@naufragos-plugin
```

Después escribe `/naufragos` y se abrirá tu isla en el navegador. Si la orden no aparece, abre una sesión nueva de Claude Code. Las sesiones que ya estaban abiertas al instalar no cuentan hasta que las abras de nuevo.

## Cómo se usa

| Orden | Qué hace |
|---|---|
| `/naufragos` | Abre en el navegador la isla que crece con tu trabajo |
| `/naufragos --auto` | Abre la otra, que va sola |
| `/naufragos estado` | Dice cómo van las dos: el día, quién manda y lo último que ha pasado |
| `/naufragos parar` | Guarda y para la que esté abierta |
| `/naufragos --sin-trabajo` | Deja de contar tu trabajo; `--con-trabajo` vuelve a contarlo |
| `/naufragos --model opus` | La abre y cambia quién decide: `haiku` (el normal), `sonnet` u `opus` |
| `/naufragos -help` | Enseña esta ayuda |

**En la página**

- **Mirar:** la cámara va sola a lo más interesante. Arrastra para moverla tú; el botón `◎` la devuelve a su aire.
- **Conocer a alguien:** toca a una persona para ver cómo es, qué hace, con quién se lleva y qué recuerda.
- **Aldea:** quién manda, qué ha mandado y quién no le hace caso. Aquí puedes **escribirle al jefe** lo que quieras, por ejemplo «construid un muelle». Lo lee de día, contesta y reparte el trabajo de nuevo.
- **Campana (`🔕`):** enciende o apaga el sonido que avisa de que Claude te espera.
- **Diario:** lo más importante que ha ido pasando.
- **Aa:** quita los textos, y los vuelve a poner.

**Conviene saber**

- **El tiempo:** un día de la isla son 6 minutos y un año, 6 horas. Solo pasa con la isla en marcha.
- **Cerrar la pestaña no la para:** se para sola tras media hora sin ninguna página abierta. Una pestaña olvidada cuenta como abierta.
- **Cuánto gasta:** consultas cortas a Claude, unas 20 por hora y 250 al día como mucho. Salen del límite de uso de tu suscripción, nunca de una clave de pago. Si tienes activado el uso extra y ya has agotado el límite, podrían cobrarse. Sin conexión, sin cupo o sin suscripción, la isla sigue y decide el juego.
- **El modelo:** el que elijas se recuerda. Sonnet y Opus escriben algo mejor, pero cada consulta gasta unas 15 o 30 veces más que con Haiku.
- **Tus islas:** se guardan en `~/.naufragos`, solo en tu ordenador; la de tu trabajo, en `~/.naufragos/trabajo`. Para empezar esa de nuevo, párala y borra la carpeta `trabajo`; la anterior se pierde y lo trabajado el último mes vuelve a llegar en cajas.

**Si algo falla**

- **No llegan cajas:** mira en `/naufragos estado` si los avisos están encendidos y abre una sesión nueva de Claude Code. Cada caja son 5.000 tokens escritos por Claude, no por ti.
- **Pide otro Node.js:** instala la versión 22.18 o posterior y vuelve a probar.
- **El puerto 4410 está ocupado:** abre Claude Code con `NAUFRAGOS_PORT=4420 claude`.
- **Otra cosa:** el detalle está en `~/.naufragos/servidor.log`.

![El panel de la aldea, con un mensaje al jefe y su respuesta](imagenes/aldea.jpg)

## Actualizar

```
/plugin marketplace update naufragos-plugin
```

```
/plugin update naufragos@naufragos-plugin
```

Tus islas no se tocan. Si vienes de la 0.8 o anterior, la que tenías es ahora la de `/naufragos --auto`, y `/naufragos` empieza otra que crece con tu trabajo.

## Desinstalar

Para la isla con `/naufragos parar` y quita el plugin con `/plugin uninstall naufragos@naufragos-plugin`. Al quitarlo deja de contar tu trabajo. Tus islas se quedan en `~/.naufragos` hasta que las borres.

## Licencia

Puedes instalarlo y usarlo gratis, pero no modificarlo ni redistribuirlo sin permiso: [condiciones](LICENSE). Este repositorio es de solo lectura y no se aceptan cambios.
