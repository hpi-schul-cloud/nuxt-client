---
id: thr-technik-und-open-source
title: "Welche Technologien und Schnittstellen nutzt die Thüringer Schulcloud?"
type: referenz
topic: datenschutz-und-plattform
audience: [admins]
tenants: [thr]
summary: "Alle Dienste sind API-first und Open Source. Es gibt Schnittstellen für xAPI, LTI, OAuth und S3."
keywords: [Technologie, Schnittstellen, API, REST, JSON, LTI, xAPI, OAuth, Open Source, GitHub, NodeJS, Thüringen]
ui_contexts: []
related: [thr-bestehende-systeme]
order: 180
status: entwurf
updated: 2026-12-05
---

- **Open Source:** Alle Entwicklungen stehen zur Nachnutzung bereit.
- **API-first:** Alle Dienste sind maschinenlesbar (REST/JSON, Metadaten nach JSON-API). Die Oberfläche ist nur ein Client unter möglichen weiteren.
- **Oberfläche:** Webanwendung ohne proprietäre Browser-Plugins wie Flash. Browser müssen entsprechend modern sein.
- **Backend:** NodeJS mit express und featherJS. Daten liegen in MongoDB, Postgres und Elasticsearch. Dateien liegen in S3-kompatiblen Diensten.
- **Schnittstellen:** xAPI, LTI, OAuth und S3. Neue Standards lassen sich durch das Strategy Pattern leicht ergänzen.
