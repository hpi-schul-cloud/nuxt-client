---
id: transferphase-erklaerung
title: Was ist die Transferphase?
type: erklaerung
topic: schuljahreswechsel
audience: [admins]
tenants: [all]
summary: Die Transferphase friert den Stand der Cloud ein, damit Sie Klassen und Personen im LDAP in Ruhe anpassen können.
keywords: [Transferphase, LDAP Schuljahreswechsel, eingefroren, Transfer-Phase, LDAP Klassen umbenennen, Synchronisierung pausiert]
ui_contexts: [administration-school-settings, administration-ldap-config]
related: [transferphase-starten, ldap-daten-anpassen-und-pruefen, transferphase-beenden, schuljahreswechsel-ueberblick]
order: 140
status: entwurf
updated: 2026-12-05
---

Schulen mit LDAP-System nutzen zum Schuljahreswechsel die Transferphase. Sie friert den Zustand in der Cloud ein. So können Sie im LDAP zum Beispiel die Klassen umbenennen und Lernende neuen Klassen zuordnen, ohne dass die Klasse 7a einfach der 8a hinzugefügt wird.

**Während der Transferphase gilt:**

- Es werden keine neuen Nutzenden, Klassen oder Änderungen aus dem LDAP synchronisiert.
- Neue Nutzende können in der Cloud nicht angelegt, Daten nicht geändert werden.
- Anmeldung und Passwortänderungen im LDAP funktionieren weiterhin.
- Lernbegleitende können Räume und Kurse anlegen und anpassen. Die Klassen werden nach Schuljahresbeginn zugeordnet.
- Alle Lernbegleitenden und Admins sehen einen Hinweis, dass die Schule in der Transferphase ist.

> [!NOTE]
> Starten können Sie die Transferphase zwei Wochen vor Schuljahresende. Starten Sie sie nicht selbst, beginnt sie automatisch vor dem neuen Schuljahr.

Zum Ablauf: [Transferphase starten](unit:transferphase-starten). Hintergrundinformationen zur Anbindung: [LDAP-Anbindung (PDF)](../../assets/docs/2ba540d802_LDAP-Anbindung.pdf)
