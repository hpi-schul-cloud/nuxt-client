import { type MaybeRefOrGetter, type Ref, toValue, watchPostEffect } from "vue";

/**
 * VCheckbox only sets aria-checked="mixed" on its input, which screen readers do not reliably read for a native
 * checkbox. Setting the DOM property exposes the mixed state the same way as a native indeterminate checkbox.
 */
export const useIndeterminateCheckbox = (
	checkbox: Readonly<Ref<{ $el?: unknown } | null | undefined>>,
	indeterminate: MaybeRefOrGetter<boolean>
) => {
	watchPostEffect(() => {
		const isIndeterminate = toValue(indeterminate);
		const root = checkbox.value?.$el;
		if (!(root instanceof HTMLElement)) return;
		const input = root.querySelector<HTMLInputElement>("input[type='checkbox']");
		if (input) input.indeterminate = isIndeterminate;
	});
};
