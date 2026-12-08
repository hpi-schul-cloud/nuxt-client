<template>
	<div class="room-group-name-field">
		<!-- Messages are rendered below instead of Vuetify's details, whose live region repeats every keystroke. -->
		<VTextField
			ref="fieldRef"
			v-model="name"
			:label="t('pages.rooms.groups.dialog.name.label')"
			:autofocus
			:error="errorMessage !== undefined"
			:readonly
			hide-details
			:aria-invalid="errorMessage !== undefined ? 'true' : 'false'"
			:aria-describedby="errorMessage !== undefined ? errorId : undefined"
			:data-testid="testId"
			@update:model-value="onInput"
			@blur="onBlur"
			@keydown.enter="onEnter"
		/>
		<div class="room-group-name-details d-flex ga-2 text-caption">
			<!-- Announced when an error appears or changes, not again while the same error stays. -->
			<span :id="errorId" class="flex-1-1 text-error" aria-live="polite" data-testid="room-group-name-error">{{
				errorMessage
			}}</span>
			<span
				v-if="isNearLimit"
				class="text-medium-emphasis text-no-wrap"
				:class="{ 'text-error': isTooLong }"
				aria-hidden="true"
				data-testid="room-group-name-counter"
			>
				{{ nameLength }} / {{ ROOM_GROUP_NAME_MAX_LENGTH }}
			</span>
		</div>
	</div>
</template>

<script setup lang="ts">
import {
	countRoomGroupNameLength,
	MAX_ROOM_GROUPS,
	ROOM_GROUP_NAME_MAX_LENGTH,
	RoomGroupNameErrorReason,
	validateRoomGroupName,
} from "@data-room";
import { computed, ref, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
	defineProps<{
		/** Id of the renamed group; excluded from the duplicate check. */
		groupId?: string;
		existingGroups?: { id: string; name: string }[];
		serverError?: RoomGroupNameErrorReason;
		readonly?: boolean;
		autofocus?: boolean;
		testId?: string;
	}>(),
	{
		groupId: undefined,
		existingGroups: () => [],
		serverError: undefined,
		readonly: false,
		autofocus: false,
		testId: "room-group-name-input",
	}
);

const emit = defineEmits<{
	/** Enter was pressed outside of an IME composition. */
	submit: [];
	"clear-server-error": [];
}>();

const name = defineModel<string>({ default: "" });

const { t } = useI18n();

const errorId = `room-group-name-error-${useId()}`;

const isDirty = ref(false);
/** Errors are checked on blur and submit; once one was shown, it follows the input while typing. */
const areErrorsShown = ref(false);
/** A valid name was handed over: once saved it is a duplicate of itself, which must not be reported. */
const isSubmitted = ref(false);

const validation = computed(() => validateRoomGroupName(name.value, props.existingGroups, props.groupId));

const errorReason = computed<RoomGroupNameErrorReason | undefined>(() => {
	if (props.serverError) return props.serverError;
	if (validation.value.valid || isSubmitted.value) return undefined;
	// A too long name is reported at once, the counter alone is not announced.
	if (!areErrorsShown.value && validation.value.reason !== "TOO_LONG") return undefined;
	return validation.value.reason;
});

const errorMessage = computed(() => {
	if (!errorReason.value) return undefined;
	const max = errorReason.value === "LIMIT" ? MAX_ROOM_GROUPS : ROOM_GROUP_NAME_MAX_LENGTH;
	return t(`pages.rooms.groups.validation.${errorReason.value}`, { max });
});

const COUNTER_THRESHOLD = ROOM_GROUP_NAME_MAX_LENGTH - 20;
const nameLength = computed(() => countRoomGroupNameLength(name.value));
const isNearLimit = computed(() => nameLength.value >= COUNTER_THRESHOLD);
const isTooLong = computed(() => nameLength.value > ROOM_GROUP_NAME_MAX_LENGTH);

watch(errorReason, (reason) => {
	if (reason) areErrorsShown.value = true;
});

const onInput = () => {
	isDirty.value = true;
	isSubmitted.value = false;
	if (props.serverError) emit("clear-server-error");
};

// Leaving an untouched field, e.g. towards "Cancel", does not complain about the missing name.
const onBlur = () => {
	if (isDirty.value) areErrorsShown.value = true;
};

const onEnter = (event: KeyboardEvent) => {
	if (event.isComposing || event.keyCode === 229) return;
	event.preventDefault();
	emit("submit");
};

const fieldRef = useTemplateRef("fieldRef");

const focus = () => fieldRef.value?.focus();

/** Shows all errors and resolves to the normalized name, or undefined while the name is invalid. */
const validate = () => {
	// A new attempt: an earlier valid submit must not hide that the name is no longer valid, e.g. after a reload.
	isSubmitted.value = false;
	areErrorsShown.value = true;
	const result = validation.value;
	if (!result.valid || props.serverError) return undefined;
	isSubmitted.value = true;
	return result.normalized;
};

/** Forgets that the user typed or submitted, e.g. when the surrounding dialog opens again. */
const reset = () => {
	isDirty.value = false;
	areErrorsShown.value = false;
	isSubmitted.value = false;
};

defineExpose({ focus, validate, reset });
</script>

<style scoped>
/* Same place and size as the details row of a Vuetify field. */
.room-group-name-details {
	min-height: 22px;
	padding-top: 6px;
	line-height: 1rem;
	overflow-wrap: anywhere;
}
</style>
