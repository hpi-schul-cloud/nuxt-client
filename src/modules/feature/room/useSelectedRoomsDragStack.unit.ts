import { useSelectedRoomsDragStack } from "./useSelectedRoomsDragStack";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";

describe("useSelectedRoomsDragStack", () => {
	const card = (roomId: string, extraClass?: string) => {
		const element = document.createElement("div");
		element.className = ["room-grid-item", extraClass].filter(Boolean).join(" ");
		element.dataset.roomId = roomId;
		element.dataset.testid = `card-${roomId}`;
		element.innerHTML = `<button id="menu-${roomId}" data-testid="menu" tabindex="0">menu</button>`;
		return element;
	};

	let grid: HTMLElement;
	let ghost: HTMLElement;

	const nextFrame = () => vi.runOnlyPendingTimers();
	const layers = () => [...document.querySelectorAll<HTMLElement>(".room-drag-stack__layer")];

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
		vi.stubGlobal("CSS", { escape: (value: string) => value });
		grid = document.createElement("div");
		grid.append(card("room-a"), card("room-b"), card("room-c"), card("room-d"));
		ghost = card("room-a", "sortable-fallback");
		ghost.getBoundingClientRect = () => ({ left: 10, top: 20, width: 300, height: 80 }) as DOMRect;
		grid.append(ghost);
		document.body.append(grid);
	});

	afterEach(() => {
		grid.remove();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	const setup = () => {
		const scope = effectScope();
		const stack = scope.run(() => useSelectedRoomsDragStack())!;
		return { stack, scope };
	};

	it("stacks up to two other selected rooms behind the dragged card and follows it", () => {
		const { stack } = setup();

		stack.follow(["room-a", "room-b", "room-c", "room-d"]);
		nextFrame();

		const container = document.querySelector<HTMLElement>(".room-drag-stack");
		expect(container?.nextElementSibling).toBe(ghost);
		expect(container?.getAttribute("aria-hidden")).toBe("true");
		expect(layers().map((layer) => layer.classList.contains("room-drag-stack__layer--1"))).toEqual([false, true]);
		expect(container?.style).toMatchObject({ left: "10px", top: "20px", width: "300px", height: "80px" });

		nextFrame();
		expect(container?.classList).toContain("room-drag-stack--gathered");
	});

	it("leaves nothing in the copies that could be found or focused", () => {
		const { stack } = setup();

		stack.follow(["room-a", "room-b"]);
		nextFrame();

		const [layer] = layers();
		expect(layer.querySelector("[id], [data-testid], [data-room-id], [tabindex]")).toBeNull();
		expect(layer.hasAttribute("data-testid")).toBe(false);
		// Native controls such as the selection checkboxes stay focusable without a tabindex; inert excludes them.
		expect(layer.closest(".room-drag-stack")?.hasAttribute("inert")).toBe(true);
	});

	it("shows no stack for a single selected room", () => {
		const { stack } = setup();

		stack.follow(["room-a"]);
		nextFrame();

		expect(document.querySelector(".room-drag-stack")).toBeNull();
	});

	it("waits for the drag image, which appears with the first move", () => {
		ghost.remove();
		const { stack } = setup();

		stack.follow(["room-a", "room-b"]);
		nextFrame();
		expect(document.querySelector(".room-drag-stack")).toBeNull();

		grid.append(ghost);
		stack.follow(["room-a", "room-b"]);
		nextFrame();
		expect(layers()).toHaveLength(1);
	});

	it("removes the stack when the drag ends or the scope ends", () => {
		const { stack, scope } = setup();
		stack.follow(["room-a", "room-b"]);
		nextFrame();

		stack.stop();
		expect(document.querySelector(".room-drag-stack")).toBeNull();

		stack.follow(["room-a", "room-b"]);
		nextFrame();
		scope.stop();
		expect(document.querySelector(".room-drag-stack")).toBeNull();
	});
});
