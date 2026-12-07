import RoomSelectionToolbar from "./RoomSelectionToolbar.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { KebabMenuAction } from "@ui-kebab-menu";
import { flushPromises } from "@vue/test-utils";
import { ComponentProps } from "vue-component-type-helpers";
import { VCheckbox } from "vuetify/components";

describe("RoomSelectionToolbar", () => {
	let wrapper: ReturnType<typeof mount<typeof RoomSelectionToolbar>> | undefined;

	const setWindowWidth = (width: number) =>
		Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });

	afterEach(() => {
		wrapper?.unmount();
		setWindowWidth(1024);
	});

	const setup = (props: Partial<ComponentProps<typeof RoomSelectionToolbar>> = {}) => {
		wrapper = mount(RoomSelectionToolbar, {
			props: { totalCount: 6, isActive: false, ...props },
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
			attachTo: document.body,
		});
		return wrapper;
	};

	const selecting = (props: Partial<ComponentProps<typeof RoomSelectionToolbar>> = {}) =>
		setup({
			isActive: true,
			selectableCount: 4,
			showArchive: true,
			canArchive: true,
			canDelete: true,
			...props,
		});

	const isDisabled = (testId: string) => wrapper!.get(`[data-testid='${testId}']`).attributes("disabled") !== undefined;

	describe("while not selecting", () => {
		it("shows the total room count and the start button in a sticky bar", () => {
			setup();

			const bar = wrapper!.get("[data-testid='room-selection-bar']");
			expect(wrapper!.get("[data-testid='room-selection-band']").classes()).toContain("room-selection-band");
			expect(bar.classes()).toContain("room-selection-toolbar");
			expect(bar.attributes("role")).toBe("region");
			expect(wrapper!.get("[data-testid='room-selection-total']").text()).toBe("pages.rooms.groups.roomCount");
			expect(wrapper!.get("[data-testid='room-selection-start']").text()).toBe(
				"pages.rooms.groups.selection.startShort"
			);
			expect(wrapper!.find("[data-testid='room-selection-all']").exists()).toBe(false);
		});

		it("stays sticky on phones", () => {
			setWindowWidth(400);
			setup();

			expect(wrapper!.get("[data-testid='room-selection-band']").classes()).toContain("room-selection-band");
		});

		it("emits start and can be disabled", async () => {
			setup();
			await wrapper!.get("[data-testid='room-selection-start']").trigger("click");
			expect(wrapper!.emitted("start")).toHaveLength(1);

			await wrapper!.setProps({ canStart: false });
			expect(isDisabled("room-selection-start")).toBe(true);
		});
	});

	describe("while selecting", () => {
		it("is highlighted and shows the select all checkbox, the count, all actions and the end button", () => {
			selecting({ selectedCount: 2 });

			const bar = wrapper!.get("[data-testid='room-selection-bar']");
			expect(bar.classes()).toContain("bg-primary-lighten");
			expect(bar.classes()).toContain("rounded-lg");
			expect(wrapper!.getComponent(VCheckbox).props("label")).toBe("pages.rooms.groups.selection.all");
			expect(wrapper!.get("[data-testid='room-selection-count']").text()).toBe("pages.rooms.groups.selection.count");
			for (const testId of ["room-selection-move", "room-selection-archive", "room-selection-delete"]) {
				expect(isDisabled(testId)).toBe(false);
			}
			const end = wrapper!.get("[data-testid='room-selection-end']");
			expect(end.text()).toBe("");
			expect(end.attributes("aria-label")).toBe("pages.rooms.groups.selection.end");
		});

		it("disables all actions while nothing is selected, without an extra hint", () => {
			selecting({ selectedCount: 0 });

			expect(wrapper!.find("[data-testid='room-selection-hint']").exists()).toBe(false);
			for (const testId of ["room-selection-move", "room-selection-archive", "room-selection-delete"]) {
				expect(isDisabled(testId)).toBe(true);
				expect(wrapper!.get(`[data-testid='${testId}']`).attributes("aria-describedby")).toBeUndefined();
			}
		});

		it("gives moving the primary color only while it is available", async () => {
			selecting({ selectedCount: 0 });
			const move = () => wrapper!.get("[data-testid='room-selection-move']").classes();
			expect(move()).not.toContain("text-primary");

			await wrapper!.setProps({ selectedCount: 1 });
			expect(move()).toContain("text-primary");
		});

		it("does not describe enabled actions by the hint", () => {
			selecting({ selectedCount: 2, canArchive: false, showOwnerHint: true });

			expect(wrapper!.get("[data-testid='room-selection-move']").attributes("aria-describedby")).toBeUndefined();
			expect(wrapper!.get("[data-testid='room-selection-archive']").attributes("aria-describedby")).toBe(
				wrapper!.get("[data-testid='room-selection-hint']").attributes("id")
			);
		});

		it("disables archiving and deleting for rooms the user does not own and explains why", () => {
			selecting({ selectedCount: 2, canArchive: false, canDelete: false, showOwnerHint: true });

			expect(isDisabled("room-selection-move")).toBe(false);
			expect(isDisabled("room-selection-archive")).toBe(true);
			expect(isDisabled("room-selection-delete")).toBe(true);
			expect(wrapper!.get("[data-testid='room-selection-hint']").text()).toBe("pages.rooms.groups.selection.ownerHint");
		});

		it("hides archiving when the archive feature is off", () => {
			selecting({ selectedCount: 1, showArchive: false });

			expect(wrapper!.find("[data-testid='room-selection-archive']").exists()).toBe(false);
		});

		it("disables moving above the request limit and names the limit", () => {
			selecting({ selectedCount: 501, moveLimit: 500 });

			expect(isDisabled("room-selection-move")).toBe(true);
			expect(isDisabled("room-selection-delete")).toBe(false);
			expect(wrapper!.get("[data-testid='room-selection-hint']").text()).toBe("pages.rooms.groups.selection.moveLimit");
		});

		it("shows one hint at a time: the move limit before the owner restriction", async () => {
			selecting({ selectedCount: 501, moveLimit: 500, showOwnerHint: true });
			const hint = () => wrapper!.get("[data-testid='room-selection-hint']").text();
			expect(hint()).toBe("pages.rooms.groups.selection.moveLimit");

			await wrapper!.setProps({ selectedCount: 3 });
			expect(hint()).toBe("pages.rooms.groups.selection.ownerHint");

			await wrapper!.setProps({ showOwnerHint: false });
			expect(wrapper!.find("[data-testid='room-selection-hint']").exists()).toBe(false);
		});

		it("does not mention dragging, which is part of the announcement when selecting starts", () => {
			setWindowWidth(1440);
			selecting({ selectedCount: 1 });

			expect(wrapper!.find("[data-testid='room-selection-hint']").exists()).toBe(false);
		});

		it.each([
			{ testId: "room-selection-move", event: "move" },
			{ testId: "room-selection-archive", event: "archive" },
			{ testId: "room-selection-delete", event: "delete" },
			{ testId: "room-selection-end", event: "end" },
		])("emits $event", async ({ testId, event }) => {
			selecting({ selectedCount: 1 });

			await wrapper!.get(`[data-testid='${testId}']`).trigger("click");

			expect(wrapper!.emitted(event)).toHaveLength(1);
		});

		it("selects or clears all rooms with the select all checkbox", async () => {
			selecting({ selectedCount: 0 });

			await wrapper!.get("[data-testid='room-selection-all'] input").setValue(true);
			expect(wrapper!.emitted("select-all")).toEqual([[true]]);
		});

		it("exposes the mixed state on the native checkbox", async () => {
			selecting({ selectedCount: 2 });
			await flushPromises();

			const input = wrapper!.get<HTMLInputElement>("[data-testid='room-selection-all'] input").element;
			expect(input.indeterminate).toBe(true);
			expect(wrapper!.getComponent(VCheckbox).props("indeterminate")).toBe(true);

			await wrapper!.setProps({ selectedCount: 4 });
			expect(input.indeterminate).toBe(false);
			expect(wrapper!.getComponent(VCheckbox).props("modelValue")).toBe(true);
		});

		it("locks the selection while an action runs", () => {
			selecting({ selectedCount: 2, disabled: true, isBusy: true });

			expect(wrapper!.get("[data-testid='room-selection-bar']").attributes("aria-busy")).toBe("true");
			expect(wrapper!.getComponent(VCheckbox).props("disabled")).toBe(true);
			for (const testId of ["room-selection-move", "room-selection-delete", "room-selection-end"]) {
				expect(isDisabled(testId)).toBe(true);
			}
		});

		describe("on phones", () => {
			beforeEach(() => setWindowWidth(400));

			const overflowActions = async () => {
				await wrapper!.get("[data-testid='room-selection-menu']").trigger("click");
				await flushPromises();
				const actions = wrapper!.findAllComponents(KebabMenuAction);
				return (testId: string) => actions.find((action) => action.attributes("data-testid") === testId);
			};

			it("keeps moving visible, puts archiving and deleting into a menu and ends with an icon button", async () => {
				selecting({ selectedCount: 1 });

				expect(wrapper!.get("[data-testid='room-selection-move']").text()).toBe(
					"pages.rooms.groups.roomMenu.moveToGroup"
				);
				const end = wrapper!.get("[data-testid='room-selection-end']");
				expect(end.text()).toBe("");
				expect(end.attributes("aria-label")).toBe("pages.rooms.groups.selection.end");

				const action = await overflowActions();
				expect(action("room-selection-archive")?.props("disabled")).toBe(false);
				expect(action("room-selection-delete")?.props("disabled")).toBe(false);
			});

			it("applies the same rules to the actions in the menu", async () => {
				selecting({ selectedCount: 1, canArchive: false, canDelete: true, showOwnerHint: true });

				const action = await overflowActions();
				expect(action("room-selection-archive")?.props("disabled")).toBe(true);
				expect(action("room-selection-delete")?.props("disabled")).toBe(false);
			});

			it("disables the menu itself while none of its actions is available", () => {
				selecting({ selectedCount: 1, canArchive: false, canDelete: false, showOwnerHint: true });

				const menuButton = wrapper!.get("button[data-testid='room-selection-menu']");
				expect(menuButton.attributes("disabled")).toBeDefined();
				expect(menuButton.attributes("aria-describedby")).toBe(
					wrapper!.get("[data-testid='room-selection-hint']").attributes("id")
				);
			});

			it("disables the menu while nothing is selected", () => {
				selecting({ selectedCount: 0 });

				expect(wrapper!.get("button[data-testid='room-selection-menu']").attributes("disabled")).toBeDefined();
			});

			it("puts the actions on a row of their own below the selection row", () => {
				selecting({ selectedCount: 1 });

				const rows = wrapper!.findAll(".room-selection-row");
				expect(rows).toHaveLength(1);
				expect(rows[0].find("[data-testid='room-selection-move']").exists()).toBe(false);
				expect(rows[0].find("[data-testid='room-selection-end']").exists()).toBe(true);
				expect(
					wrapper!.get("[data-testid='room-selection-actions']").find("[data-testid='room-selection-move']").exists()
				).toBe(true);
			});
		});
	});
	describe("layout", () => {
		it("keeps all controls in one row where they fit, with the end button where the start button was", () => {
			setWindowWidth(1440);
			selecting({ selectedCount: 2 });

			const row = wrapper!.get(".room-selection-row");
			for (const testId of [
				"room-selection-all",
				"room-selection-count",
				"room-selection-move",
				"room-selection-end",
			]) {
				expect(row.find(`[data-testid='${testId}']`).exists()).toBe(true);
			}
			expect(wrapper!.findAll(".v-divider")).toHaveLength(0);
			// Visual order equals DOM order: the end button is the last control.
			const controls = wrapper!.findAll("[data-testid^='room-selection-']").map((c) => c.attributes("data-testid"));
			expect(controls.at(-1)).toBe("room-selection-end");
		});

		it("keeps the selection row in front of the actions in the DOM order", () => {
			setWindowWidth(800);
			selecting({ selectedCount: 2 });

			const order = wrapper!
				.findAll("[data-testid^='room-selection-']")
				.map((c) => c.attributes("data-testid"))
				.filter((id) => ["room-selection-all", "room-selection-count", "room-selection-move"].includes(id ?? ""));
			expect(order).toEqual(["room-selection-all", "room-selection-count", "room-selection-move"]);
		});

		it("does not pad the scrolling of the whole page, which would scroll whenever a bar button gets focus", () => {
			setup();
			expect(document.documentElement.classList).not.toContain("room-selection-scroll-padding");
			expect(document.documentElement.style.scrollPaddingTop).toBe("");
		});

		it("removes its published height when it is removed", () => {
			setup();
			document.documentElement.style.setProperty("--room-selection-toolbar-height", "56px");

			wrapper!.unmount();
			wrapper = undefined;
			expect(document.documentElement.style.getPropertyValue("--room-selection-toolbar-height")).toBe("");
		});
	});

	describe("announcements", () => {
		const announcement = () => wrapper!.get("[data-testid='room-selection-announcement']");

		it("is a polite live region that exists before selecting starts", () => {
			setup();

			expect(announcement().attributes("aria-live")).toBe("polite");
			expect(announcement().text()).toBe("");
		});

		it("does not announce the empty count when selecting starts", async () => {
			setup();
			await wrapper!.setProps({ isActive: true, selectableCount: 4 });

			expect(announcement().text()).toBe("");
			expect(wrapper!.get("[data-testid='room-selection-count']").attributes("aria-live")).toBeUndefined();
		});

		it("announces later changes of the count", async () => {
			selecting({ selectedCount: 0 });
			await wrapper!.setProps({ selectedCount: 2 });

			expect(announcement().text()).toBe("pages.rooms.groups.selection.count");
		});

		it("announces once when the selection crosses the move limit", async () => {
			selecting({ selectedCount: 500, moveLimit: 500 });
			await wrapper!.setProps({ selectedCount: 501 });
			expect(announcement().text()).toBe("pages.rooms.groups.selection.count pages.rooms.groups.selection.moveLimit");

			await wrapper!.setProps({ selectedCount: 502 });
			expect(announcement().text()).toBe("pages.rooms.groups.selection.count");
		});
	});

	describe("escape", () => {
		const pressEscape = async () => {
			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
			await flushPromises();
		};

		it("ends the selection and confirms it for screen readers when rooms were selected", async () => {
			// Like the overview, which ends the selection right away.
			selecting({ selectedCount: 2, onEnd: () => void wrapper!.setProps({ isActive: false }) });
			await pressEscape();

			expect(wrapper!.emitted("end")).toHaveLength(1);
			expect(wrapper!.get("[data-testid='room-selection-announcement']").text()).toBe(
				"pages.rooms.groups.selection.ended"
			);
		});

		it("ends an empty selection without an announcement", async () => {
			selecting({ selectedCount: 0 });
			await pressEscape();
			await wrapper!.setProps({ isActive: false });

			expect(wrapper!.emitted("end")).toHaveLength(1);
			expect(wrapper!.get("[data-testid='room-selection-announcement']").text()).toBe("");
		});

		it("is left to an open menu or dialog", async () => {
			selecting({ selectedCount: 2 });
			const overlay = document.createElement("div");
			overlay.className = "v-overlay v-overlay--active v-menu";
			document.body.appendChild(overlay);

			await pressEscape();
			overlay.remove();

			expect(wrapper!.emitted("end")).toBeUndefined();
		});

		it("is left to a dialog that already closed when the key reaches the page", async () => {
			selecting({ selectedCount: 2 });
			// The dialog handled Escape and is no longer active, but the key started inside it.
			const overlay = document.createElement("div");
			overlay.className = "v-overlay";
			const button = document.createElement("button");
			overlay.appendChild(button);
			document.body.appendChild(overlay);

			button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
			await flushPromises();
			overlay.remove();

			expect(wrapper!.emitted("end")).toBeUndefined();
		});

		it("is not blocked by a tooltip", async () => {
			selecting({ selectedCount: 2 });
			const tooltip = document.createElement("div");
			tooltip.className = "v-overlay v-overlay--active v-tooltip";
			document.body.appendChild(tooltip);

			await pressEscape();
			tooltip.remove();

			expect(wrapper!.emitted("end")).toHaveLength(1);
		});

		it("does nothing while not selecting or while an action runs", async () => {
			setup();
			await pressEscape();
			expect(wrapper!.emitted("end")).toBeUndefined();

			await wrapper!.setProps({ isActive: true, disabled: true });
			await pressEscape();
			expect(wrapper!.emitted("end")).toBeUndefined();
		});
	});
	describe("next to the page's floating create button", () => {
		const rect = (left: number, top: number, width: number, height: number) =>
			({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
		let floatingButton: HTMLElement;

		beforeEach(() => {
			const container = document.createElement("div");
			container.className = "wireframe-menu-container";
			floatingButton = document.createElement("a");
			floatingButton.className = "v-btn";
			container.appendChild(floatingButton);
			document.body.appendChild(container);
		});

		afterEach(() => {
			floatingButton.parentElement?.remove();
			vi.restoreAllMocks();
		});

		const layout = (buttonTop: number) =>
			vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
				if (this === floatingButton) return rect(1260, buttonTop, 160, 44);
				if (this.dataset.testid === "room-selection-bar") return rect(280, 50, 1136, 56);
				return rect(0, 0, 0, 0);
			});
		const inset = () => wrapper!.get<HTMLElement>("[data-testid='room-selection-bar']").element.style.paddingInlineEnd;

		it("keeps clear of the button when both stick at the top", async () => {
			layout(72);
			selecting({ selectedCount: 1 });
			window.dispatchEvent(new Event("scroll"));
			await flushPromises();

			// 1416 - 1260 + 16
			expect(inset()).toBe("172px");
		});

		it("uses its normal padding when the button is elsewhere, e.g. in the page header", async () => {
			layout(400);
			selecting({ selectedCount: 1 });
			window.dispatchEvent(new Event("scroll"));
			await flushPromises();

			expect(inset()).toBe("");
		});
	});
});
