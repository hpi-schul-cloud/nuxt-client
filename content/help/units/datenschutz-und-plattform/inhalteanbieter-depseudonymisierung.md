---
id: inhalteanbieter-depseudonymisierung
title: "Nutzernamen in Inhalten anzeigen (De-Pseudonymisierung)"
type: erklaerung
topic: datenschutz-und-plattform
audience: [admins]
tenants: [all]
summary: "Auf Wunsch liefert die Cloud ein Iframe-Snippet, das Nutzernamen im Browser anzeigt, ohne sie an den Anbieter zu übergeben."
keywords: [De-Pseudonymisierung, Nutzername anzeigen, Iframe, sub, Rückmeldung mit Namen, Pseudonym auflösen]
ui_contexts: []
related: [inhalteanbieter-oauth,inhalteanbieter-datenschutz]
order: 440
status: entwurf
updated: 2026-12-05
---

Sollen Rückmeldungen in den Inhalten mit Nutzernamen erscheinen, ist eine browserbasierte De-Pseudonymisierung möglich.

Auf Anforderung gibt die Cloud in der Eigenschaft `sub` ein Iframe-Snippet zurück. Es dient zugleich als Nutzer-ID und zur De-Pseudonymisierung.

> [!WARNING]
> Geben Sie den Nutzernamen so aus, dass das HTML nicht kodiert dargestellt wird.

Ein anbieterspezifisches Design des Iframes ist geplant.
