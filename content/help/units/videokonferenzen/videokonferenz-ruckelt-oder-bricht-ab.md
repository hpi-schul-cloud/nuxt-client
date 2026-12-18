---
id: videokonferenz-ruckelt-oder-bricht-ab
title: Videokonferenz ruckelt oder die Verbindung bricht ab
type: problemloesung
topic: videokonferenzen
audience: [alle]
tenants: [all]
summary: "Bei Verbindungsproblemen helfen Browserwechsel, Datensparmodus und eine geprüfte Firewall-Freigabe."
keywords: ["Verbindungsfehler", "1007", "2010", "Firewall", "ruckelt", "Verbindung abgebrochen", "Ports", "Chrome", "Teilnehmerzahl", "zu viele Teilnehmer"]
ui_contexts: [video-conference]
related: [tipps-fuer-eine-gute-videokonferenz, videokonferenz-einstellungen-anpassen, mikrofon-funktioniert-nicht-in-videokonferenz]
order: 440
status: entwurf
updated: 2026-12-05
---

### Browser und Gerät
Empfehlen Sie Google Chrome. Schließen Sie nicht benötigte Tabs und Programme, schalten Sie die Kamera aus und nutzen Sie den [Datensparmodus](unit:videokonferenz-einstellungen-anpassen).

### Firewall blockiert BigBlueButton
Funktioniert BigBlueButton direkt, aber nicht über die Schul-Cloud, blockiert oft eine Firewall. Typisch sind der Audio-Verbindungsfehler **1007** und der Video-Verbindungsfehler **2010**. Admins geben dann diesen Datenverkehr frei:

- TCP-Ports: 80, 443
- UDP-Ports: 16384–32768

Details stehen in der Dokumentation von BigBlueButton (docs.bigbluebutton.org, Abschnitt „Firewall configuration“).

### Zu viele Teilnehmende
Stabil getestet sind etwa 80 Teilnehmende. BigBlueButton begrenzt auf 250 Nutzende und empfiehlt höchstens 100.

> [!NOTE]
> Hilft nichts davon, wenden Sie sich an den Support.
