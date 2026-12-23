# Náufragos

**Una isla en 3D que vive sola en tu navegador.** Seis náufragos llegan a una playa y a partir de ahí se las apañan: buscan comida, construyen un campamento, se hacen amigos, discuten, se enamoran y eligen a quien manda. Tú miras, como un acuario con historias.

No tiene final. La abres un rato, la cierras y, al volver, sigue donde la dejaste.

![La isla en otoño, con el campamento, el faro y la barca](imagenes/isla.jpg)

## Qué pasa en la isla

- **Un campamento que crece.** Empiezan con una hoguera y un refugio de hojas, y con el tiempo levantan cabaña, huerto, pozo, taller, enfermería, barca y hasta un faro.
- **Gente con carácter.** Cada uno tiene su forma de ser, un secreto, recuerdos y relaciones que cambian con lo que se hacen unos a otros.
- **Una aldea con jefe.** Se vota, el jefe reparte el trabajo y un consejo se reúne junto al fuego. No todos obedecen, y al que lo hace mal le quitan el puesto.
- **Dilemas.** Se acaba la medicina, alguien guarda comida a escondidas… Un modelo de Claude decide según el carácter de cada uno, y las consecuencias duran.
- **Generaciones.** Nacen niños, llegan náufragos nuevos, la gente envejece y muere, y algunos se marchan. Si no queda nadie, llega otro grupo y encuentra lo que dejaron los anteriores.
- **Día y noche, tormentas y cuatro estaciones.**

![El campamento nevado en invierno](imagenes/invierno.jpg)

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

Después escribe `/naufragos` y se abrirá tu isla en el navegador. Si la orden no aparece, abre una sesión nueva de Claude Code.

## Cómo se usa

| Orden | Qué hace |
|---|---|
| `/naufragos` | Arranca tu isla y la abre en el navegador |
| `/naufragos estado` | Dice el día, quién manda y lo último que ha pasado |
| `/naufragos parar` | La guarda y la para |
| `/naufragos --model opus` | La abre y cambia quién decide: `haiku` (el normal), `sonnet` u `opus` |
| `/naufragos -help` | Enseña esta ayuda |

**En la página**

- **Mirar:** la cámara va sola a lo más interesante. Arrastra para moverla tú; el botón `◎` la devuelve a su aire.
- **Conocer a alguien:** toca a una persona para ver cómo es, qué hace, con quién se lleva y qué recuerda.
- **Aldea:** quién manda, qué ha mandado y quién no le hace caso. Aquí puedes **escribirle al jefe** lo que quieras, por ejemplo «haced un huerto más grande». Lo lee de día, contesta y reparte el trabajo de nuevo.
- **Diario:** lo más importante que ha ido pasando.
- **Aa:** quita los textos, y los vuelve a poner.

**Conviene saber**

- **El tiempo:** un día de la isla son 6 minutos y un año, 6 horas. Solo pasa con la isla en marcha.
- **Cerrar la pestaña no la para:** se para sola tras media hora sin ninguna página abierta. Una pestaña olvidada cuenta como abierta.
- **Cuánto gasta:** consultas cortas a Claude, unas 20 por hora y 250 al día como mucho. Salen del límite de uso de tu suscripción, nunca de una clave de pago. Si tienes activado el uso extra y ya has agotado el límite, podrían cobrarse. Sin conexión, sin cupo o sin suscripción, la isla sigue y decide el juego.
- **El modelo:** el que elijas se recuerda. Sonnet y Opus escriben algo mejor, pero cada consulta gasta unas 15 o 30 veces más que con Haiku.
- **Tu isla:** se guarda en `~/.naufragos`, solo en tu ordenador. Para empezar otra, párala y borra esa carpeta; la anterior se pierde.

**Si algo falla**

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

Tu isla no se toca: la siguiente vez que escribas `/naufragos`, sigue con la versión nueva.

## Desinstalar

Para la isla con `/naufragos parar` y quita el plugin con `/plugin uninstall naufragos@naufragos-plugin`. Tu isla se queda en `~/.naufragos` hasta que la borres.

## Licencia

Puedes instalarlo y usarlo gratis, pero no modificarlo ni redistribuirlo sin permiso: [condiciones](LICENSE). Este repositorio es de solo lectura y no se aceptan cambios.
