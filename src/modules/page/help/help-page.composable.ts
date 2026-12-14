import { HELP_AUDIENCES, type HelpAudience, useHelpCenterStore } from "@data-help";
import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";

/**
 * Gewählte Zielgruppe steht als `?audience=` in der Adresse: Zurück funktioniert, ein geteilter Link zeigt dasselbe.
 * Ohne Angabe gilt die eigene Rolle (nicht angemeldet: „alle“).
 */
export const useHelpAudienceQuery = () => {
	const store = useHelpCenterStore();
	const route = useRoute();
	const router = useRouter();
	const isAudience = (v: unknown): v is HelpAudience => HELP_AUDIENCES.includes(v as HelpAudience);

	watch(
		() => route.query.audience,
		(value) => {
			if (isAudience(value) && value !== store.audience) store.setAudience(value);
		},
		{ immediate: true }
	);
	watch(
		() => store.audience,
		(value) => {
			if (route.query.audience === value) return;
			const query = { ...route.query };
			if (value === store.userAudience) delete query.audience;
			else query.audience = value;
			void router.replace({ query, hash: route.hash });
		}
	);
};
