import { onScopeDispose } from "vue";

const MAX_LAYERS = 2;
const GHOST_SELECTOR = ".room-grid-item.sortable-fallback";

// Copies of selected room cards that only show what is being dragged; their container is inert, so nothing in them can
// be found or focused, and the copies carry no ids or test ids.
const toLayer = (source: HTMLElement, depth: number) => {
	const layer = source.cloneNode(true) as HTMLElement;
	for (const element of [layer, ...layer.querySelectorAll<HTMLElement>("*")]) {
		element.removeAttribute("id");
		element.removeAttribute("data-testid");
		element.removeAttribute("data-room-id");
		element.removeAttribute("tabindex");
	}
	layer.classList.add("room-drag-stack__layer", `room-drag-stack__layer--${depth}`);
	return layer;
};

/**
 * While several selected rooms are dragged, up to two more of them are stacked behind the dragged card, so the
 * pointer visibly carries a pile of rooms. The stack follows the drag image that SortableJS moves.
 */
export const useSelectedRoomsDragStack = () => {
	let stack: HTMLElement | undefined;
	// Built once per drag, also when there is nothing to stack, e.g. for a single selected room.
	let isBuilt = false;
	let frame = 0;

	const build = (ghost: HTMLElement, roomIds: string[]) => {
		const others = roomIds.filter((id) => id !== ghost.dataset.roomId).slice(0, MAX_LAYERS);
		const sources = others.flatMap((id) => {
			const source = document.querySelector<HTMLElement>(
				`.room-grid-item[data-room-id="${CSS.escape(id)}"]:not(.sortable-fallback)`
			);
			return source ? [source] : [];
		});
		if (sources.length === 0) return undefined;

		const container = document.createElement("div");
		container.className = "room-drag-stack";
		container.setAttribute("aria-hidden", "true");
		// inert also takes the cloned checkboxes and buttons out of the tab order and away from pointer interaction.
		container.setAttribute("inert", "");
		// The deepest card first, so the nearest one is painted above it.
		sources
			.map((source, index) => toLayer(source, index + 1))
			.reverse()
			.forEach((layer) => container.appendChild(layer));
		// Next to the drag image, so both share its stacking context.
		ghost.before(container);
		// Starts on top of the dragged card and fans out in the next frame.
		requestAnimationFrame(() => container.classList.add("room-drag-stack--gathered"));
		return container;
	};

	const place = () => {
		const ghost = document.querySelector<HTMLElement>(GHOST_SELECTOR);
		if (!ghost || !stack?.isConnected) return;
		const { left, top, width, height } = ghost.getBoundingClientRect();
		Object.assign(stack.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
	};

	/** Call on every pointer move of the drag; the position is read after SortableJS has moved its drag image. */
	const follow = (selectedRoomIds: string[]) => {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			if (!isBuilt) {
				const ghost = document.querySelector<HTMLElement>(GHOST_SELECTOR);
				if (!ghost) return;
				stack = build(ghost, selectedRoomIds);
				isBuilt = true;
			}
			place();
		});
	};

	const stop = () => {
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
		stack?.remove();
		stack = undefined;
		isBuilt = false;
	};

	onScopeDispose(stop);

	return { follow, stop };
};
