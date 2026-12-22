import { useCardStore } from "./Card.store";
import { AnyContentElement } from "@/types/board/ContentElement";
import { debounceFilter, watchIgnorable } from "@vueuse/core";
import { cloneDeep } from "lodash-es";
import { computed, ComputedRef, Ref, ref, toRef, watch } from "vue";

export const useContentElementState = <T extends AnyContentElement>(
	props: {
		element: T;
		isEditMode: boolean;
	},
	options: { autoSaveDebounce?: number } = { autoSaveDebounce: 300 }
) => {
	const cardStore = useCardStore();
	const _elementRef: Ref<T> = toRef(props, "element");

	const modelValue: Ref<T["content"]> = ref(cloneDeep(_elementRef.value.content));

	const computedElement: ComputedRef<T> = computed(() => _elementRef.value);

	const { ignoreUpdates } = watchIgnorable(
		modelValue,
		async (modelValue: T["content"]): Promise<void> => {
			await cardStore.updateElementRequest({
				element: {
					..._elementRef.value,
					content: modelValue,
				},
			});
		},
		{ deep: true, eventFilter: debounceFilter(options.autoSaveDebounce ?? 300, { maxWait: 2500 }) }
	);

	// Server snapshots update the displayed content without saving it back.
	// Keep a separate local copy so socket mutations cannot trigger autosave.
	watch(
		() => _elementRef.value.content,
		(content) => {
			if (!props.isEditMode) {
				ignoreUpdates(() => {
					modelValue.value = cloneDeep(content);
				});
			}
		},
		{ deep: true }
	);

	return {
		/**
		 * Contains the content property of the element.
		 * Will be saved automatically after a debounce
		 */
		modelValue,
		/**
		 * Contains the whole element as it is currently known in the backend
		 */
		computedElement,
	};
};
