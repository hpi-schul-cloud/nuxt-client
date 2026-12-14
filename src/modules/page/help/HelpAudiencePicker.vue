<template>
	<div
		class="help-audience"
		:class="{ 'help-audience--center': center }"
		role="radiogroup"
		:aria-label="label ?? t('pages.help.audience.label')"
		data-testid="help-audience-picker"
	>
		<span class="help-audience__label">{{ label ?? t("pages.help.audience.label") }}:</span>
		<button
			v-for="a in OPTIONS"
			:key="a"
			type="button"
			role="radio"
			class="help-audience__option"
			:class="{ 'help-audience__option--selected': store.audience === a }"
			:aria-checked="store.audience === a"
			:data-testid="`help-audience-${a}`"
			@click="store.setAudience(a)"
		>
			{{ t(`pages.help.audience.${a}`) }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { type HelpAudience, useHelpCenterStore } from "@data-help";
import { useI18n } from "vue-i18n";

/**
 * Rollenwahl – überall dasselbe Bedienelement mit sichtbarem Zustand. Wirkung: Suchreihenfolge, „Häufig gesucht“
 * und Themenlisten passen sich an. Vorbelegt mit der eigenen Rolle, ohne Anmeldung „Alle“.
 */
defineProps<{ label?: string; center?: boolean }>();
const { t } = useI18n();
const store = useHelpCenterStore();
const OPTIONS: HelpAudience[] = ["alle", "lernende", "lehrende", "schulleitung", "admins"];
</script>

<style lang="scss" scoped>
.help-audience {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
}

.help-audience--center {
	justify-content: center;
}

.help-audience__label {
	white-space: nowrap;
	font-size: 0.92rem;
	color: rgba(var(--v-theme-on-surface), 0.75);
	margin-right: 2px;
}

.help-audience__option {
	flex: none;
	font: inherit;
	font-size: 0.95rem;
	min-height: 36px;
	padding: 4px 14px;
	border-radius: 999px;
	border: 1px solid rgba(var(--v-theme-on-surface), 0.22);
	background: rgb(var(--v-theme-surface));
	color: rgb(var(--v-theme-on-surface));
	cursor: pointer;
	transition:
		background-color 0.12s ease,
		border-color 0.12s ease;

	&:hover {
		border-color: rgb(var(--v-theme-primary));
	}
}

.help-audience__option--selected {
	background: rgb(var(--v-theme-primary));
	border-color: rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-on-primary));
	font-weight: 700;
}

@media (max-width: 600px) {
	.help-audience {
		flex-wrap: nowrap;
		overflow-x: auto;
		justify-content: flex-start !important;
		margin-inline: -16px;
		padding: 2px 16px;
		scrollbar-width: none;
	}

	.help-audience__option {
		min-height: 40px;
	}
}
</style>
