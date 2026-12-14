---
id: inhalteanbieter-integrationsarten
title: "Welche Integrationstiefen gibt es für Inhalteanbieter?"
type: referenz
topic: datenschutz-und-plattform
audience: [admins]
tenants: [all]
summary: "Je nach Personalisierung und Schutz reicht eine einfache Verlinkung, oder Sie binden per LTI oder OAuth 2.0 an."
keywords: [Integration, Anbindung, Einfache Verlinkung, OAuth2, LTI, pseudonymisierte Nutzer-ID, xAPI, Inhalteanbieter]
ui_contexts: []
related: [inhalteanbieter-lti,inhalteanbieter-oauth,inhalteanbieter-ueberblick]
order: 410
status: entwurf
updated: 2026-12-05
---

| Personalisierung | Schutz | Integration |
|---|---|---|
| nicht personalisiert | keine Anmeldung | Einfache Verlinkung |
| keine Personalisierung | Anmeldung erforderlich | OAuth2 oder LTI mit randomisierter Nutzer-ID |
| Personalisierung | Anmeldung erforderlich | OAuth2 oder LTI mit pseudonymisierter Nutzer-ID |

Sollen Rückmeldungen an die Cloud fließen, senden Sie sie unter den pseudonymisierten IDs per xAPI.

Details zur Anbindung: [Anbindung per LTI](unit:inhalteanbieter-lti) und [Anbindung per OAuth 2.0](unit:inhalteanbieter-oauth).
