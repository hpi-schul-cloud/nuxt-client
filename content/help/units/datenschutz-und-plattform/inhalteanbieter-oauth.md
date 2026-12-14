---
id: inhalteanbieter-oauth
title: "Inhalte per OAuth 2.0 und OpenID Connect anbinden"
type: erklaerung
topic: datenschutz-und-plattform
audience: [admins]
tenants: [all]
summary: "Die Cloud ist Provider nach OAuth 2.0 und OpenID Connect. Sie nennen zwei URLs und erhalten Client-ID und Endpunkte."
keywords: [OAuth 2.0, OpenID Connect, Authorization Code Flow, Client-ID, Client-Secret, Token-Endpunkt, Anmeldung, Inhalteanbieter]
ui_contexts: []
related: [inhalteanbieter-integrationsarten,inhalteanbieter-lti,inhalteanbieter-depseudonymisierung]
order: 430
status: entwurf
updated: 2026-12-05
---

Für Nutzende fühlt sich die Anmeldung wie „Login mit Google“ an. Die Cloud implementiert die Provider-Seite von OAuth 2.0 und OpenID Connect 1.0 mit Authorization Code Flow und dem Scope „openid“.

**Sie nennen den Admins der Cloud:**

- die zuerst aufzurufende URL Ihrer Anwendung
- die Rücksprung-URL nach der Einwilligung

**Sie erhalten:**

- Client-ID
- Client-Secret
- URL des Auth-Endpunkts
- URL des Token-Endpunkts

Die Eigenschaft `sub` des ID-Tokens enthält die Nutzer-ID.

Weiter: [Nutzernamen anzeigen](unit:inhalteanbieter-depseudonymisierung) und [Kursinformationen abrufen](unit:inhalteanbieter-rostering).
