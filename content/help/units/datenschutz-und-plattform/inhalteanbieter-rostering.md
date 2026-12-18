---
id: inhalteanbieter-rostering
title: "Kursinformationen per Roster-Endpunkte abrufen"
type: referenz
topic: datenschutz-und-plattform
audience: [admins]
tenants: [all]
summary: "Bei OAuth 2.0 stehen drei JSON-Endpunkte für Nutzerdaten, Kurszugehörigkeit und Kursmitglieder bereit."
keywords: [Rostering, Roster, Endpunkte, Kursteilnehmer, API, Access Token, Gruppen, Nutzer Metadaten]
ui_contexts: []
related: [inhalteanbieter-oauth]
order: 450
status: entwurf
updated: 2026-12-05
---

Bei der Anmeldung per OAuth 2.0 können Sie Informationen über weitere Kursteilnehmende abrufen. Rufen Sie die Endpunkte mit dem Access Token im Authorization-Header auf.

| Endpunkt | Inhalt |
|---|---|
| `GET {SC_DOMAIN}/roster/users/{NUTZER-ID}/metadata` | Informationen zur Person, etwa die Rolle |
| `GET {SC_DOMAIN}/roster/users/{NUTZER-ID}/groups` | Kurszugehörigkeiten der Person |
| `GET {SC_DOMAIN}/roster/groups/{GROUP_ID}` | Nutzende eines Kurses |
