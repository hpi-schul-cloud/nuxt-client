---
id: ldap-nutzer-und-klassenstruktur
title: "LDAP: Struktur für Nutzende, Rollen und Klassen"
type: referenz
topic: schulverwaltung
audience: [admins]
tenants: [all]
summary: "Welche Attribute, Rollenwerte und Klassenstrukturen Ihr LDAP für die Synchronisation liefern muss."
keywords: ["LDAP Attribute", "uid", "mail", "givenName", "ROLE_STUDENT", "ROLE_TEACHER", "ROLE_NO_SC", "Klassen LDAP", "groupOfUniqueNames"]
ui_contexts: [administration-ldap-config]
related: [ldap-voraussetzungen, ldap-system-hinzufuegen]
order: 360
status: entwurf
updated: 2026-12-05
---

**Nutzende** liegen in einem Verzeichnis, z. B. `ou=users,dc=ihreSchulDomain,dc=de`. Erforderliche Attribute:

| Attribut | Bedeutung |
|---|---|
| `uid` | eindeutige Login-ID |
| `uuid` | eindeutige, unveränderbare ID |
| `mail` | E-Mail-Adresse, nicht mehrfach vergeben |
| `givenName`, `sn` | Vor- und Nachname |
| `userPassword` | verschlüsseltes Passwort (wird nicht synchronisiert) |
| `objectClass` | einer der Werte muss `person` sein |

Abweichende Attributnamen passen Sie im Administrationsbereich an.

**Rollen** vergeben Sie per Attribut oder Gruppenmitgliedschaft (`memberOf`). Die Namen sind frei einstellbar, z. B. `ROLE_STUDENT`, `ROLE_TEACHER`, `ROLE_ADMIN`. Mit `ROLE_NO_SC` schließen Sie Personen von der Synchronisation aus.

**Klassen** (optional) sind Gruppen in einem eigenen Verzeichnis, z. B. `cn=klasse-1-c,ou=classes,dc=ihreSchulDomain,dc=de`. Nötig sind `description` (Anzeigename, nicht änderbar) und `uniqueMember` (Pfade der Mitglieder).
