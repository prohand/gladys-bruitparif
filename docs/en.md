# Bruitparif

Follow in Gladys the ambient noise measured by the stations of [Bruitparif](https://www.bruitparif.fr/), the noise observatory of the Île-de-France region (Paris area). The integration reads the measurements of the online [Rumeur](https://rumeur.bruitparif.fr/) platform: it works over the Internet (cloud) and only covers Île-de-France.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Bruitparif** and click **Install**. The integration asks for the location of your houses: it uses it to find the nearest station.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

In the **Configuration** tab of the integration:

- **Rumeur access token** (required): the access token of the Rumeur platform API, provided by Bruitparif. It is stored as a secret and never shows up in the logs.
- **Stations**: the identifiers of the stations to follow, separated by commas (for example `77440-MARY-TANCROU`). The **Find a station** button searches a station by town, street or identifier. Leave the field empty to follow the active station nearest to each house located in Gladys.
- **Noise threshold** (65 dB(A) by default): 15-minute LAeq level above which the noise is considered high (scene triggers, dashboard colors).
- **Refresh interval** (900 s by default, 300 to 3600 s): the levels are aggregated per 15 minutes, reading more often brings nothing.

The **Test the connection** button checks the token and points at an unknown station identifier.

## Usage

Each followed station shows up in the **Discovery** tab of the integration; add it to create its device. It carries four noise sensors, with history:

- **LAeq 15 min**: A-weighted equivalent sound level over the last 15-minute period, in dB(A);
- **LAmax 15 min** and **LAmin 15 min**: the loudest and quietest 1-second levels of the period;
- **Harmonica index**: Bruitparif's noise index, from 0 (calm) to 10 (very noisy), computed per hour.

The values are dated with the measured period. The platform publishes with a short delay: allow a few minutes after the end of a period.

## Scenes and dashboards

**Triggers** (can be filtered by station):

- **Noise above the threshold**: the 15-minute LAeq rises above the configured threshold. Variables: station name, level, threshold.
- **Noise back below the threshold**: the LAeq falls back below the threshold. Same variables.
- **New noise measurement**: a station publishes a new period. Variables: station name, LAeq, LAmax, LAmin, measurement date.
- **Station without data**: a station has published nothing for 2 hours. Variables: station name, last measurement date.

A trigger fires once per change, never on every read. After a restart, the first measurement sets the reference: it does not fire a threshold crossing.

**Action**: **Read the noise of a station** fetches the latest levels of a station now. Its outputs (measurement available, LAeq, LAmax, LAmin, Harmonica index, date, above the threshold) can be used by the following actions of the scene.

**Widget**: **Ambient noise** shows the live LAeq of the followed stations, their 24-hour curve and, for each one, the last level colored against the threshold (green, orange within 5 dB of the threshold, red above). Pick a station in its settings to see its details (LAeq, LAmax, Harmonica index). The **Refresh** button reads the stations again.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-bruitparif/issues).
