# Bruitparif

Ambient noise in Île-de-France for Gladys Assistant: the levels measured by the [Bruitparif](https://www.bruitparif.fr/) stations (15-minute LAeq, LAmax, LAmin and the Harmonica index), read from the Rumeur platform.

_Bruit ambiant en Île-de-France : les niveaux mesurés par les stations Bruitparif dans Gladys._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-bruitparif/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Bruitparif** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-bruitparif · Open in a codespace: https://codespaces.new/prohand/gladys-bruitparif

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-bruitparif:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
