# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-13

### Added

- First version of the Bruitparif integration, created from the Gladys JavaScript template.
- Bruitparif stations as Gladys devices, read from the Rumeur platform: 15-minute LAeq, LAmax and LAmin in dB(A), and the hourly Harmonica index, with history.
- Configuration: Rumeur access token, stations to follow (or the station nearest to each located house), noise threshold and refresh interval.
- "Test the connection" and "Find a station" buttons in the configuration screen.
- Scene triggers: noise above the threshold, noise back below the threshold, new noise measurement, station without data.
- Scene action "Read the noise of a station", with the latest levels as outputs.
- "Ambient noise" dashboard widget: live levels, 24-hour curve, levels against the threshold and a refresh button.
- Manifest texts and documentation in English, French, German and Spanish; cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The demo devices, the Open-Meteo example and the demo scene entries and widget of the template.

[Unreleased]: https://github.com/prohand/gladys-bruitparif/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-bruitparif/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-bruitparif/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-bruitparif/releases/tag/v1.1.0
