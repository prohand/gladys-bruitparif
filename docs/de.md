# Bruitparif

Verfolgen Sie in Gladys den Umgebungslärm, den die Stationen von [Bruitparif](https://www.bruitparif.fr/), der Lärmbeobachtungsstelle der Region Île-de-France (Großraum Paris), messen. Die Integration liest die Messungen der Online-Plattform [Rumeur](https://rumeur.bruitparif.fr/): Sie arbeitet über das Internet (Cloud) und deckt nur die Île-de-France ab.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Bruitparif** und klicken Sie auf **Installieren**. Die Integration fragt nach dem Standort Ihrer Häuser: Damit findet sie die nächstgelegene Station.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Im Reiter **Konfiguration** der Integration:

- **Rumeur-Zugangstoken** (Pflichtfeld): das Zugangstoken der API der Rumeur-Plattform, von Bruitparif bereitgestellt. Es wird als Geheimnis gespeichert und erscheint nie in den Logs.
- **Stationen**: die Kennungen der zu verfolgenden Stationen, durch Kommas getrennt (zum Beispiel `77440-MARY-TANCROU`). Die Schaltfläche **Station suchen** sucht eine Station nach Gemeinde, Straße oder Kennung. Lassen Sie das Feld leer, um die aktive Station zu verfolgen, die jedem in Gladys verorteten Haus am nächsten liegt.
- **Lärmschwelle** (standardmäßig 65 dB(A)): LAeq-Pegel über 15 Minuten, ab dem der Lärm als hoch gilt (Szenen-Auslöser, Dashboard-Farben).
- **Aktualisierungsintervall** (standardmäßig 900 s, 300 bis 3600 s): Die Pegel werden je 15 Minuten aggregiert, häufigeres Lesen bringt nichts.

Die Schaltfläche **Verbindung testen** prüft das Token und meldet eine unbekannte Stationskennung.

## Verwendung

Jede verfolgte Station erscheint im Reiter **Erkennung** der Integration; fügen Sie sie hinzu, um ihr Gerät anzulegen. Es trägt vier Lärmsensoren mit Verlauf:

- **LAeq 15 min**: A-bewerteter äquivalenter Dauerschallpegel des letzten 15-Minuten-Zeitraums, in dB(A);
- **LAmax 15 min** und **LAmin 15 min**: der lauteste und der leiseste 1-Sekunden-Pegel des Zeitraums;
- **Harmonica-Index**: Lärmindex von Bruitparif, von 0 (ruhig) bis 10 (sehr laut), stündlich berechnet.

Die Werte tragen das Datum des gemessenen Zeitraums. Die Plattform veröffentlicht mit kurzer Verzögerung: Rechnen Sie mit einigen Minuten nach dem Ende eines Zeitraums.

## Szenen und Dashboards

**Auslöser** (nach Station filterbar):

- **Lärm über der Schwelle**: Der 15-Minuten-LAeq steigt über die eingestellte Schwelle. Variablen: Stationsname, Pegel, Schwelle.
- **Lärm wieder unter der Schwelle**: Der LAeq fällt wieder unter die Schwelle. Gleiche Variablen.
- **Neue Lärmmessung**: Eine Station veröffentlicht einen neuen Zeitraum. Variablen: Stationsname, LAeq, LAmax, LAmin, Messzeitpunkt.
- **Station ohne Daten**: Eine Station hat seit 2 Stunden nichts veröffentlicht. Variablen: Stationsname, Zeitpunkt der letzten Messung.

Ein Auslöser wird einmal pro Änderung ausgelöst, nie bei jedem Lesen. Nach einem Neustart dient die erste Messung als Referenz: Sie löst keine Schwellenüberschreitung aus.

**Aktion**: **Lärm einer Station abrufen** holt sofort die neuesten Pegel einer Station. Ihre Ergebnisse (Messung verfügbar, LAeq, LAmax, LAmin, Harmonica-Index, Zeitpunkt, über der Schwelle) stehen den folgenden Aktionen der Szene zur Verfügung.

**Widget**: **Umgebungslärm** zeigt den Live-LAeq der verfolgten Stationen, ihre 24-Stunden-Kurve und für jede den letzten Pegel, gefärbt nach der Schwelle (grün, orange weniger als 5 dB unter der Schwelle, rot darüber). Wählen Sie in seinen Einstellungen eine Station, um ihre Details zu sehen (LAeq, LAmax, Harmonica-Index). Die Schaltfläche **Aktualisieren** liest die Stationen erneut.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-bruitparif/issues).
