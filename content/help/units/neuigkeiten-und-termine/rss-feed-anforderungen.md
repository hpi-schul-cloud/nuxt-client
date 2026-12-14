---
id: rss-feed-anforderungen
title: Anforderungen an einen RSS-Feed
type: referenz
topic: neuigkeiten-und-termine
audience: [admins]
tenants: [all]
summary: "Ein RSS-Feed muss die Attribute Guid, Title, IsoDate, PubDate, ContentSnippet und URL enthalten, damit er richtig angezeigt wird."
keywords: [RSS, Feed, RSS-Feed einbinden, Nachrichtenfeed, Guid, IsoDate, PubDate, ContentSnippet]
ui_contexts: [news-list]
related: []
order: 60
status: entwurf
updated: 2026-12-05
---

Die Schul-Cloud unterstützt möglichst viele RSS-Formate. Damit ein Feed richtig verarbeitet wird, muss jeder Eintrag folgende Attribute mit genau diesen Namen enthalten:

| Attribut | Zweck |
|---|---|
| **Guid** | ID des Eintrags. Das System findet den Eintrag damit unter anderen wieder. Nicht jeder Feed liefert sie mit. |
| **Title** | Überschrift. Daraus entsteht die Übersicht der Einträge. |
| **IsoDate** | Datum zum Sortieren: Je aktueller ein Eintrag, desto weiter oben steht er. Möglichst im ISO-Format. |
| **PubDate** | Veröffentlichungsdatum im ISO-Format. Daraus wird angezeigt, wie lange der Eintrag zurückliegt. |
| **ContentSnippet** | Kurzfassung für die Übersicht. |
| **URL** | Vollständiger Link zum Beitrag. Daraus entsteht die Schaltfläche zum Weiterlesen. |
