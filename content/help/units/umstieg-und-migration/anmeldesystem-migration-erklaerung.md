---
id: anmeldesystem-migration-erklaerung
title: Was ist die Migration des Anmeldesystems?
type: erklaerung
topic: umstieg-und-migration
audience: [admins, schulleitung]
tenants: [brb, n21]
summary: Bei der Migration wird die Nutzenden- und Klassenverwaltung an ein zentrales System (LDAP, Schulportal, moin.schule) angebunden.
keywords: [Migration, Anmeldesystem wechseln, LDAP Migration, Schulportal Migration, zentrale Nutzerverwaltung, SSO, Single Sign-on, Konten zusammenführen]
ui_contexts: [administration-migration, administration-school-settings]
related: [migration-konten-aufraeumen, kontenmigration-starten, migration-login-danach]
order: 110
status: entwurf
updated: 2026-12-05
---

Bei der Migration wird die Verwaltung von Nutzenden und Klassen an ein zentrales System angebunden. Name, E-Mail-Adresse und Rolle werden dann dort gepflegt und von dort bezogen, nicht mehr in der Cloud.

Je nach Land ist das zentrale System:

- **dBildungscloud:** ein LDAP-System
- **Brandenburg:** das Schulportal weBBschule
- **Niedersachsen:** moin.schule

Damit alle weiter auf ihre Inhalte zugreifen können, führen Admins einmalig bestehende Cloud-Konten mit den Konten des zentralen Systems zusammen. Die Daten der Konten bleiben erhalten.

**Vorteile:** Daten müssen nicht mehr doppelt gepflegt werden. Alle Nutzenden haben einen einheitlichen Zugang mit denselben Zugangsdaten für das zentrale System und die Cloud.

Los geht es mit dem [Aufräumen der Konten](unit:migration-konten-aufraeumen).
