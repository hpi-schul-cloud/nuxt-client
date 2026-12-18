---
id: ldap-voraussetzungen
title: "LDAP-Anbindung: Technische Voraussetzungen"
type: referenz
topic: schulverwaltung
audience: [admins]
tenants: [all]
summary: "Verschlüsselte Erreichbarkeit, Firewall-Freigaben und ein Lese-Nutzer sind Voraussetzung für die Synchronisation."
keywords: ["LDAP Voraussetzungen", "ldaps", "Port 10636", "Firewall", "IP-Adressen", "Suchnutzer", "Synchronisation"]
ui_contexts: [administration-ldap-config]
related: [ldap-nutzer-und-klassenstruktur, ldap-system-hinzufuegen]
order: 350
status: entwurf
updated: 2026-12-05
---

Damit Nutzende, Rollen und Klassen korrekt synchronisiert werden, muss Ihr LDAP diese Punkte erfüllen:

- Erreichbar verschlüsselt über `ldaps://` (Standardport 10636, anderer Port möglich).
- Der LDAP-Port ist in der Firewall nach außen freigegeben. Filtert die Firewall IPs, geben Sie die IPs der Cloud frei (IPv4): 185.132.46.51, 85.215.249.208, 85.215.249.184, 85.215.249.82 sowie die Bereiche 185.56.148.0/24 und 217.160.200.64/28.
- Ein Suchnutzer mit Passwort hat Lesezugriff auf alle Nutzenden und Gruppen (z. B. `cn=schulcloud,ou=ldap,dc=ihreSchulDomain,dc=de`). Er darf **keine** Schreibrechte haben.

> [!NOTE]
> Den Pfad des Suchnutzers geben Sie als vollständigen FQDN inklusive `DC=` an.

**Ablauf:** Nutzende werden regelmäßig angelegt oder aktualisiert. Die Anmeldung läuft über den LDAP-Server, Passwortänderungen gelten sofort.

[Anleitung LDAP-Anbindung (PDF)](../../assets/docs/2ba540d802_LDAP-Anbindung.pdf)
