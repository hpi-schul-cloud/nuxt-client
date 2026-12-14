---
id: nutzende-per-csv-aktualisieren
title: Nutzendendaten per CSV-Datei aktualisieren
type: erklaerung
topic: schuljahreswechsel
audience: [admins]
tenants: [brb, n21]
summary: Mit dem CSV-Import legen Sie neue Nutzende und Folgeklassen an, ohne bestehende Zuordnungen zu verlieren.
keywords: [CSV Import, CSV-Datei, Schüler importieren, weBBschule Export, Klassen aktualisieren, Folgeklassen anlegen]
ui_contexts: [administration-students, administration-groups-classes]
related: [klasse-in-neues-schuljahr-versetzen, auswirkungen-schuljahreswechsel]
order: 40
status: entwurf
updated: 2026-12-05
---

Ohne LDAP-System aktualisieren Sie Nutzende und Klassen zum neuen Schuljahr mit einer CSV-Datei. Wie Sie die Datei erstellen und importieren, steht in der Hilfe zum CSV-Import.

**Import bei bereits vorhandenen E-Mail-Adressen:** Bestehende Nutzende

- werden den Klassen aus der CSV-Datei hinzugefügt. Neue Klassen werden angelegt, in vorhandenen Klassen werden die Nutzenden ergänzt, falls sie noch fehlen.
- werden **nicht** aus Klassen entfernt, die nicht in der CSV-Datei stehen. So behalten sie den Zugriff auf ihre Räume und Inhalte.

Nutzt Ihre Schule die Verwaltungssoftware weBBschule, können Sie die Daten dort exportieren und in die Cloud importieren.

::: tenant thr
In Thüringen übernimmt das Thüringer Schulportal die Schuladministration. Der CSV-Import ist dort nicht vorgesehen.
:::
