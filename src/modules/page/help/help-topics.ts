import { HelpTopic } from "./help-content";

// copied from schulcloud-client helpers/content/tutorials.json
// read here for updating it: https://docs.dbildungscloud.de/display/Intern/Hilfe-Artikel+aktualisieren
export const helpTopics: HelpTopic[] = [
	{
		id: "17170472",
		title: "Unterricht",
		icon: "fa-graduation-cap",
		categories: [
			{
				id: "375458794",
				title: "Räume",
				articles: [
					{ id: "381583517", title: "Räume und ihre Funktionen" },
					{ id: "270827606", title: "Bereiche - einspaltig und zweispaltig" },
				],
			},
			{
				id: "44072994",
				title: "Kurse",
				articles: [
					{ id: "13828241", title: "Kurse erstellen" },
					{ id: "13828373", title: "Kurse bearbeiten" },
					{ id: "13828369", title: "Gruppen im Kurs anlegen" },
					{ id: "154188226", title: "Kurse wiederverwenden" },
					{ id: "102204000", title: "Kurse löschen" },
					{ id: "113641943", title: "Archivierte Kurse" },
					{ id: "21921821", title: "Kurse kopieren (klonen)" },
					{ id: "39387173", title: "Kurse teilen und importieren" },
					{ id: "178658305", title: "Kurse sortieren" },
				],
			},
			{
				id: "423592596",
				title: "Themen & Inhalte",
				articles: [
					{ id: "424706075", title: "Themen, Aufgaben und Bereiche erstellen" },
					{ id: "424706092", title: "Themen - Einfügen, Teilen, Importieren und Kopieren" },
					{ id: "424706131", title: "Interaktives Whiteboard nutzen" },
				],
			},
			{
				id: "424706267",
				title: "Aufgaben",
				articles: [
					{ id: "424706478", title: "Aufgaben - Funktionen für Lernbegleitende" },
					{ id: "424706507", title: "Aufgaben - Funktionen für Schülerinnen und Schüler" },
				],
			},
			{
				id: "113651065",
				title: "Videokonferenzen",
				articles: [
					{ id: "113652165", title: "Videokonferenzen einrichten" },
					{ id: "154190409", title: "Videokonferenzen durchführen" },
					{ id: "154186057", title: "An Videokonferenzen teilnehmen" },
					{ id: "170594138", title: "In Videokonferenzen präsentieren" },
					{ id: "113653222", title: "Videokonferenzen moderieren" },
					{ id: "170596102", title: "Technische Probleme während Videokonferenzen" },
					{ id: "123409850", title: "Umfragen in Videokonferenzen" },
					{ id: "215516270", title: "Externe Personen in Videokonferenzen" },
				],
			},
			{ id: "13828549", title: "Dateien" },
			{ id: "123409350", title: "Texteditor" },
			{ id: "148537453", title: "Bettermarks" },
		],
	},
	{
		id: "17170474",
		title: "Organisation",
		icon: "fa-sitemap",
		categories: [
			{
				id: "44073004",
				title: "Registrierung",
				articles: [
					{ id: "17956927", title: "Startschritte" },
					{ id: "154189991", title: "Nutzer:innen hinzufügen" },
					{ id: "167772637", title: "Registrierung von Lernbegleitenden" },
					{ id: "36700189", title: "Registrierung von Schüler:innen" },
					{ id: "113641993", title: "Klassenweite Einverständniserklärungen einholen" },
					{ id: "13828806", title: "Passwörter zurücksetzen" },
					{ id: "13828427", title: "Login / Anmeldung" },
				],
			},
			{
				id: "44073009",
				title: "Hinweise für Admins",
				articles: [
					{ id: "98598995", title: "Browserspezifische Hinweise" },
					{ id: "102205394", title: "Schulweite Funktionen freischalten" },
					{ id: "113640783", title: "Moodle-Hinweise für Schulen" },
					{ id: "154188223", title: "Zusätzliche Admins an der Schule benennen" },
					{ id: "154188727", title: "Nutzer:innen löschen" },
					{ id: "55902270", title: "LDAP-Information für Schulen" },
					{ id: "123407528", title: "LDAP-Schuljahreswechsel" },
					{ id: "123407609", title: "E-Mail-Adressen ungültig machen (Schulwechsel)" },
					{ id: "123407871", title: "Spezielle Anleitung zum Schulwechsel für Schulen mit LDAP-System" },
					{ id: "154188767", title: "Schulweit Sprache ändern" },
					{ id: "196739599", title: "Migrationsprozess" },
					{ id: "236650836", title: "Migrationsprozess in der dBildungscloud" },
					{ id: "246055610", title: "Externe Tools anbinden und verwalten (LTI)" },
					{ id: "308413368", title: "Migrationsassistent für moin.schule" },
				],
			},
			{
				id: "426312891",
				title: "Klassenverwaltung",
				articles: [
					{ id: "442991374", title: "Klassen - Anlegen, Bearbeiten und Löschen" },
					{ id: "442991388", title: "Klassen in neues Schuljahr versetzen" },
				],
			},
			{
				id: "17170476",
				title: "Hilfreiche Funktionen",
				articles: [
					{ id: "153452633", title: "Allgemeine Verwaltungsoptionen" },
					{ id: "13829031", title: "Filterfunktion" },
					{ id: "13828660", title: "QR-Code Funktion" },
					{ id: "113646967", title: "Automatisiertes Ausloggen" },
					{ id: "130778703", title: "Sprache ändern / Change language / Cambiar idioma" },
				],
			},
			{
				id: "154188672",
				title: "Probleme beheben",
				articles: [
					{ id: "148537858", title: "Bekannte Fehler in der Cloud und ihre Behebung" },
					{ id: "13828795", title: "Wunsch oder Problem senden" },
				],
			},
			{ id: "13828292", title: "Neuigkeiten" },
			{ id: "13828371", title: "Termine" },
			{ id: "123407337", title: "Schuljahreswechsel" },
			{ id: "352583745", title: "Medienregal" },
		],
	},
];
