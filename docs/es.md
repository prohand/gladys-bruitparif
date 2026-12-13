# Bruitparif

Siga en Gladys el ruido ambiental medido por las estaciones de [Bruitparif](https://www.bruitparif.fr/), el observatorio del ruido de la región de Île-de-France (área de París). La integración lee las mediciones de la plataforma en línea [Rumeur](https://rumeur.bruitparif.fr/): funciona a través de Internet (nube) y solo cubre Île-de-France.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Bruitparif** y haga clic en **Instalar**. La integración pide acceso a la ubicación de sus casas: la usa para encontrar la estación más cercana.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

En la pestaña **Configuración** de la integración:

- **Token de acceso Rumeur** (obligatorio): el token de acceso a la API de la plataforma Rumeur, proporcionado por Bruitparif. Se guarda como un secreto y nunca aparece en los registros.
- **Estaciones**: los identificadores de las estaciones que desea seguir, separados por comas (por ejemplo `77440-MARY-TANCROU`). El botón **Buscar una estación** busca una estación por municipio, calle o identificador. Deje el campo vacío para seguir la estación activa más cercana a cada casa ubicada en Gladys.
- **Umbral de ruido** (65 dB(A) por defecto): nivel LAeq de 15 minutos a partir del cual el ruido se considera alto (disparadores de escena, colores del panel).
- **Intervalo de actualización** (900 s por defecto, de 300 a 3600 s): los niveles se agregan cada 15 minutos, leer más a menudo no aporta nada.

El botón **Probar la conexión** comprueba el token y señala un identificador de estación desconocido.

## Uso

Cada estación seguida aparece en la pestaña **Descubrimiento** de la integración; añádala para crear su dispositivo. Lleva cuatro sensores de ruido, con historial:

- **LAeq 15 min**: nivel sonoro equivalente ponderado A del último periodo de 15 minutos, en dB(A);
- **LAmax 15 min** y **LAmin 15 min**: el nivel de 1 segundo más alto y el más bajo del periodo;
- **Índice Harmonica**: índice de ruido de Bruitparif, de 0 (tranquilo) a 10 (muy ruidoso), calculado por hora.

Los valores llevan la fecha del periodo medido. La plataforma publica con un ligero retraso: cuente algunos minutos tras el final de un periodo.

## Escenas y paneles

**Disparadores** (filtrables por estación):

- **Ruido por encima del umbral**: el LAeq de 15 minutos supera el umbral configurado. Variables: nombre de la estación, nivel, umbral.
- **Ruido de nuevo bajo el umbral**: el LAeq vuelve a bajar del umbral. Mismas variables.
- **Nueva medición de ruido**: una estación publica un nuevo periodo. Variables: nombre de la estación, LAeq, LAmax, LAmin, fecha de la medición.
- **Estación sin datos**: una estación no ha publicado nada desde hace 2 horas. Variables: nombre de la estación, fecha de la última medición.

Un disparador se emite una vez por cambio, nunca en cada lectura. Tras un reinicio, la primera medición sirve de referencia: no dispara un cruce de umbral.

**Acción**: **Leer el ruido de una estación** obtiene ahora los últimos niveles de una estación. Sus resultados (medición disponible, LAeq, LAmax, LAmin, índice Harmonica, fecha, por encima del umbral) pueden usarse en las acciones siguientes de la escena.

**Widget**: **Ruido ambiental** muestra en directo el LAeq de las estaciones seguidas, su curva de 24 horas y, para cada una, el último nivel coloreado según el umbral (verde, naranja a menos de 5 dB del umbral, rojo por encima). Elija una estación en sus ajustes para ver su detalle (LAeq, LAmax, índice Harmonica). El botón **Actualizar** vuelve a leer las estaciones.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-bruitparif/issues).
