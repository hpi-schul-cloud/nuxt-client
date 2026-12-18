---
id: sso-moodle-iserv-hinweis
title: "Moodle- und iServ-SSO: Aktueller Stand"
type: erklaerung
topic: schulverwaltung
audience: [admins]
tenants: [all]
summary: "Neue Schulen können sich nicht mehr per SSO mit Moodle oder iServ anbinden; bestehende Verbindungen laufen weiter."
keywords: ["Moodle", "SSO", "iServ SSO", "Moodle Anbindung", "itslearning", "Single Sign-On"]
ui_contexts: [administration-ldap-config]
related: [ldap-system-hinzufuegen, ldap-iserv-niedersachsen]
order: 380
status: entwurf
updated: 2026-12-05
---

Die Einrichtung eines SSO-Zugangs von Moodle zur Cloud wird nicht mehr unterstützt. Auch die SSO-Anmeldung mit iServ ist für neue Schulen deaktiviert. Bereits eingerichtete, aktiv genutzte Verbindungen funktionieren weiter.

**Wenn Ihre Schule Moodle bereits per SSO nutzt**
- Alle über Moodle angemeldeten Personen haben in der Cloud zunächst die Rolle Lernende. Bei der ersten Anmeldung durchlaufen sie die Registrierung.
- Lernbegleitende erhalten Zugang auf einem von zwei Wegen: Admins legen separate Lernbegleitende-Konten an (schnell, aber zwei Zugangsdaten), oder Lernbegleitende registrieren sich über Moodle und werden anschließend vom Support zur Lernbegleitung hochgestuft (mehr Aufwand für Admins).

**Empfehlung:** Nutzen Sie stattdessen [LDAP](unit:ldap-system-hinzufuegen), bei iServ das [iServ-Zentral-LDAP](unit:ldap-iserv-niedersachsen).
