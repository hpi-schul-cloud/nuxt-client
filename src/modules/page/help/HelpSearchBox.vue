<template>
	<div ref="root" class="help-search" :class="`help-search--${size}`" role="search">
		<VTextField
			v-model="query"
			:prepend-inner-icon="mdiMagnify"
			:placeholder="placeholder ?? t('pages.help.searchbox.placeholder')"
			:aria-label="t('pages.help.searchbox.aria')"
			:autofocus="autofocus"
			:density="size === 'large' ? 'default' : 'compact'"
			variant="outlined"
			bg-color="surface"
			rounded="lg"
			hide-details
			clearable
			autocomplete="off"
			data-testid="help-search-input"
			@update:model-value="active = 0"
			@focus="onFocus"
			@blur="onBlur"
			@keydown="onKey"
		/>
		<VCard
			v-if="isOpen"
			id="help-search-results"
			class="help-search__results"
			elevation="8"
			rounded="lg"
			role="listbox"
			data-testid="help-search-results"
		>
			<template v-if="hits.length">
				<button
					v-for="(h, i) in hits"
					:key="h.unit.id"
					type="button"
					class="help-search__hit"
					:class="{ 'help-search__hit--active': i === active }"
					role="option"
					:aria-selected="i === active"
					data-testid="help-search-hit"
					@mousedown.prevent="pick(i)"
					@mouseenter="active = i"
				>
					<VIcon :icon="TYPE_ICONS[h.unit.type]" size="20" class="mt-1" color="primary" />
					<span class="d-block text-left">
						<span class="d-block font-weight-bold" :lang="h.unit.lang">
							{{ h.unit.title }}
							<span v-if="h.unit.lang !== store.locale" class="help-lang-badge" :title="t('pages.help.lang.badge')">
								{{ h.unit.lang.toUpperCase() }}
							</span>
						</span>
						<span class="d-block text-body-2 text-medium-emphasis" :lang="h.unit.lang">{{ h.unit.summary }}</span>
						<span class="d-block text-caption text-medium-emphasis">
							{{ t(`pages.help.type.${h.unit.type}`) }} · {{ topicTitle(h.unit.topic) }}
							<template v-if="h.section">
								· {{ t("pages.help.searchbox.section", { section: h.section.text }) }}</template
							>
						</span>
					</span>
				</button>
				<button
					type="button"
					class="help-search__hit help-search__hit--all"
					:class="{ 'help-search__hit--active': active === hits.length }"
					data-testid="help-search-all"
					@mousedown.prevent="showAll"
				>
					<VIcon :icon="mdiKeyboardReturn" size="18" />
					<span>{{ t("pages.help.searchbox.all", { q: trimmed }) }}</span>
				</button>
			</template>
			<div v-else-if="!store.isSearchReady" class="pa-4 text-body-2 text-medium-emphasis">
				{{ t("pages.help.search.preparing") }}
			</div>
			<div v-else class="pa-4 text-body-2">
				{{ t("pages.help.searchbox.none.before") }}
				<RouterLink :to="CONTACT_PATH">{{ t("pages.help.searchbox.none.link") }}</RouterLink>.
			</div>
		</VCard>
	</div>
</template>

<script setup lang="ts">
import { useHelpCenterStore } from "@data-help";
import { CONTACT_PATH, searchPath, TYPE_ICONS, unitPath } from "@feature-help";
import { mdiKeyboardReturn, mdiMagnify } from "@icons/material";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

/** Instant search with a result list below the field (keyboard: ↑ ↓ Enter, Esc) */
const props = withDefaults(
	defineProps<{ size?: "large" | "normal"; placeholder?: string; autofocus?: boolean; maxResults?: number }>(),
	{ size: "normal", placeholder: undefined, autofocus: false, maxResults: 7 }
);

const { t } = useI18n();
const store = useHelpCenterStore();
const router = useRouter();

const query = ref("");
const isFocused = ref(false);
const active = ref(0);
const trimmed = computed(() => (query.value ?? "").trim());
const hits = computed(() =>
	trimmed.value.length >= 2 ? store.search(trimmed.value, { limit: props.maxResults }) : []
);
const isOpen = computed(() => isFocused.value && trimmed.value.length >= 2);

// Vuetify also sets `role` on the field container (axe: aria-required-attr). The combobox role belongs only on the input.
const root = ref<HTMLElement>();
const applyComboboxAttributes = () => {
	const input = root.value?.querySelector("input");
	if (!input) return;
	input.setAttribute("role", "combobox");
	input.setAttribute("aria-autocomplete", "list");
	input.setAttribute("aria-controls", "help-search-results");
	input.setAttribute("aria-expanded", String(isOpen.value));
};
onMounted(applyComboboxAttributes);
watch(isOpen, applyComboboxAttributes);
const topicTitle = (id: string) => store.repo?.topic(id)?.title ?? "";

const onFocus = () => {
	isFocused.value = true;
};
// load the search texts only once someone types – not already on the (auto)focus of the start page
watch(trimmed, (q) => {
	if (q.length >= 2) void store.ensureSearch();
});
let blurTimer: ReturnType<typeof setTimeout> | undefined;
const onBlur = () => {
	blurTimer = setTimeout(() => (isFocused.value = false), 180);
};

// Telemetry: only count once the input has paused briefly (no intermediate states)
let trackTimer: ReturnType<typeof setTimeout> | undefined;
watch([trimmed, () => store.isSearchReady], () => {
	clearTimeout(trackTimer);
	const term = trimmed.value;
	if (term.length < 2 || !store.isSearchReady) return;
	trackTimer = setTimeout(() => {
		store.track({ name: "help_search", query_length: term.length, results: hits.value.length, surface: "page" });
		if (!hits.value.length) store.track({ name: "help_search_no_result", query: term.toLowerCase(), surface: "page" });
	}, 900);
});
onBeforeUnmount(() => {
	clearTimeout(trackTimer);
	clearTimeout(blurTimer);
});

const pick = (i: number) => {
	const hit = hits.value[i];
	if (!hit) return;
	store.track({ name: "help_search_result_click", unit: hit.unit.id, rank: i + 1, surface: "page" });
	isFocused.value = false;
	void router.push(unitPath(hit.unit.id, hit.section?.id));
};
const showAll = () => {
	isFocused.value = false;
	void router.push(searchPath(trimmed.value));
};
const onKey = (e: KeyboardEvent) => {
	if (e.key === "Enter" && !isOpen.value && trimmed.value.length >= 2) return showAll();
	if (!isOpen.value) return;
	if (e.key === "ArrowDown") {
		e.preventDefault();
		active.value = Math.min(active.value + 1, hits.value.length);
	} else if (e.key === "ArrowUp") {
		e.preventDefault();
		active.value = Math.max(active.value - 1, 0);
	} else if (e.key === "Enter") {
		e.preventDefault();
		if (active.value < hits.value.length) pick(active.value);
		else showAll();
	} else if (e.key === "Escape") isFocused.value = false;
};
</script>

<style lang="scss" scoped>
.help-search {
	position: relative;
	width: 100%;
}

.help-search--large :deep(.v-field) {
	font-size: 1.15rem;
	box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
}

.help-search--large :deep(input) {
	min-height: 60px;
}

.help-search__results {
	position: absolute;
	top: calc(100% + 6px);
	left: 0;
	right: 0;
	z-index: 20;
	max-height: min(70vh, 560px);
	overflow-y: auto;
	padding: 6px;
}

.help-search__hit {
	display: flex;
	gap: 12px;
	width: 100%;
	padding: 10px 12px;
	border-radius: 8px;
	text-align: left;
	color: inherit;
	font: inherit;
	background: none;
	border: 0;
	cursor: pointer;
}

.help-search__hit--active {
	background: rgb(var(--v-theme-primary-lighten));
}

.help-search__hit--all {
	align-items: center;
	color: rgb(var(--v-theme-primary));
	font-weight: 700;
	font-size: 0.95rem;
}
</style>
