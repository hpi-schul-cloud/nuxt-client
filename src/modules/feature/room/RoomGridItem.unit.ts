import RoomGridItem from "./RoomGridItem.vue";
import { RoomColor } from "@/types/room/Room";
import { createTestEnvStore, roomItemFactory } from "@@/tests/test-utils";
import { createTestSchoolStore } from "@@/tests/test-utils/factory/school-test.utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoomItemResponseAllowedOperations } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { KebabMenuAction } from "@ui-kebab-menu";
import { mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { beforeEach } from "vitest";
import { ComponentProps } from "vue-component-type-helpers";
import { VBadge } from "vuetify/lib/components/index";

describe("@feature-room/RoomGridItem", () => {
	const SCHOOL_ID = "school-123";
	const mockRoom = roomItemFactory.build({
		color: RoomColor.MAGENTA,
		isLocked: false,
		name: "Mathe",
		schoolId: SCHOOL_ID,
	});

	beforeEach(() => {
		setActivePinia(createTestingPinia());
		createTestSchoolStore({ schoolDetails: { id: SCHOOL_ID } });
	});

	const setup = (props?: ComponentProps<typeof RoomGridItem>) => {
		const wrapper = mount(RoomGridItem, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: ["RouterLink"],
			},
			props,
		});
		return { wrapper };
	};

	it("should render avatar with correct color class", () => {
		const { wrapper } = setup({ room: mockRoom, index: 0 });
		const icon = wrapper.find(".room-color--magenta");
		expect(icon.exists()).toBe(true);
	});

	it("should compute short title (first two characters of name)", () => {
		const { wrapper } = setup({ room: mockRoom, index: 0 });
		const shortTitleEl = wrapper.get("[data-testid=room-short-title-0]");
		expect(shortTitleEl.text()).toEqual("Ma");
	});

	it("should render full title", () => {
		const { wrapper } = setup({ room: mockRoom, index: 0 });
		const fullTitleEl = wrapper.get("[data-testid=room--title-0]");
		expect(fullTitleEl.text()).toBe(mockRoom.name);
	});

	it("should show locked badge when room is locked", () => {
		const { wrapper } = setup({ room: { ...mockRoom, isLocked: true }, index: 0 });
		const badge = wrapper.findComponent(VBadge);
		expect(badge.props("modelValue")).toBe(true);
	});

	describe("external school chip", () => {
		it("should not show external chip when room belongs to user's school", () => {
			const { wrapper } = setup({ room: { ...mockRoom, schoolId: SCHOOL_ID }, index: 0 });
			expect(wrapper.find("[data-testid=room--external-school-0]").exists()).toBe(false);
		});

		it("should show external chip when room belongs to a different school", () => {
			const { wrapper } = setup({ room: { ...mockRoom, schoolId: "other-school-456" }, index: 0 });
			expect(wrapper.find("[data-testid=room--external-school-0]").exists()).toBe(true);
		});
	});

	describe("arrange menu", () => {
		const arrangeableRoom = {
			...mockRoom,
			allowedOperations: { arrangeRooms: true } as unknown as RoomItemResponseAllowedOperations,
		};

		it("is not shown outside the grouped overview", () => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 0 });
			expect(wrapper.find("[data-testid=room-card-menu]").exists()).toBe(false);
		});

		it("is hidden for rooms that cannot be arranged", () => {
			const { wrapper } = setup({ room: mockRoom, index: 0, showArrangeMenu: true });
			expect(wrapper.find("[data-testid=room-card-menu]").exists()).toBe(false);
			expect(wrapper.find("[data-testid=room-open-button-0]").exists()).toBe(true);
		});

		it.each([false, true])("shows the open button and the menu at once (compact %s)", (compact) => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true, compact });

			expect(wrapper.get("[data-testid=room-open-button-0]").text()).toBe("pages.room.boardCard.label.openItem");
			expect(wrapper.find("[data-testid=room-card-menu]").exists()).toBe(true);
		});

		it("keeps the existing test ids and adds the room id", () => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 4, showArrangeMenu: true });
			const card = wrapper.get("[data-testid=board-grid-item-4]");
			expect(card.attributes("data-room-id")).toBe(mockRoom.id);
			expect(wrapper.find("[data-testid=room-card-menu]").exists()).toBe(true);
		});

		it.each([
			{ testId: "room-card-menu-move-to-group", event: "move-to-group" },
			{ testId: "room-card-menu-move-earlier", event: "move-earlier" },
			{ testId: "room-card-menu-move-later", event: "move-later" },
		])("emits $event", async ({ testId, event }) => {
			const { wrapper } = setup({
				room: arrangeableRoom,
				index: 0,
				showArrangeMenu: true,
				canMoveEarlier: true,
				canMoveLater: true,
			});
			await wrapper.get("[data-testid=room-card-menu]").trigger("click");
			await wrapper
				.findAllComponents(KebabMenuAction)
				.find((a) => a.attributes("data-testid") === testId)
				?.trigger("click");

			expect(wrapper.emitted(event)).toHaveLength(1);
		});

		it("hides moving to another section when there is none", async () => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true, canMoveToGroup: false });
			await wrapper.get("[data-testid=room-card-menu]").trigger("click");

			const testIds = wrapper.findAllComponents(KebabMenuAction).map((a) => a.attributes("data-testid"));
			expect(testIds).not.toContain("room-card-menu-move-to-group");
			expect(testIds).toContain("room-card-menu-move-later");
		});

		it("disables moving beyond the section boundaries", async () => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true, canMoveLater: true });
			await wrapper.get("[data-testid=room-card-menu]").trigger("click");

			const actions = wrapper.findAllComponents(KebabMenuAction);
			const byTestId = (testId: string) => actions.find((a) => a.attributes("data-testid") === testId);
			expect(byTestId("room-card-menu-move-earlier")?.props("disabled")).toBe(true);
			expect(byTestId("room-card-menu-move-later")?.props("disabled")).toBe(false);
		});

		it("labels archiving and deleting with the room, for rooms the user may archive and delete", async () => {
			createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
			const ownedRoom = {
				...mockRoom,
				allowedOperations: {
					arrangeRooms: true,
					archiveRoom: true,
					deleteRoom: true,
				} as unknown as RoomItemResponseAllowedOperations,
			};
			const { wrapper } = setup({ room: ownedRoom, index: 0, showArrangeMenu: true });
			await wrapper.get("[data-testid=room-card-menu]").trigger("click");

			const actions = wrapper.findAllComponents(KebabMenuAction);
			const byTestId = (testId: string) => actions.find((a) => a.attributes("data-testid") === testId);
			expect(byTestId("room-card-menu-archive")?.text()).toBe("pages.rooms.groups.roomMenu.archive");
			expect(byTestId("room-card-menu-delete")?.text()).toBe("pages.rooms.groups.roomMenu.delete");

			await byTestId("room-card-menu-delete")?.trigger("click");
			expect(wrapper.emitted("delete-room")).toHaveLength(1);
		});

		it("does not offer archiving or deleting rooms the user does not own", async () => {
			createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: true });
			const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true });
			await wrapper.get("[data-testid=room-card-menu]").trigger("click");

			const testIds = wrapper.findAllComponents(KebabMenuAction).map((a) => a.attributes("data-testid"));
			expect(testIds).not.toContain("room-card-menu-archive");
			expect(testIds).not.toContain("room-card-menu-delete");
		});

		it("keeps the initials out of the link name", () => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true });

			expect(wrapper.get("[data-testid=room-avatar-0]").attributes("aria-hidden")).toBe("true");
		});

		it("separates the name and the member count in the link name", () => {
			const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true });

			const separator = wrapper.get(".room-link-item .d-sr-only");
			expect(separator.text()).toBe(",");
			const text = wrapper.get(".room-link-item").text();
			expect(text.indexOf(arrangeableRoom.name)).toBeLessThan(text.indexOf(","));
		});

		it("disables all arrange actions while a change is being saved", async () => {
			const { wrapper } = setup({
				room: arrangeableRoom,
				index: 0,
				showArrangeMenu: true,
				arrangeDisabled: true,
			});
			await wrapper.get("[data-testid=room-card-menu]").trigger("click");

			const disabledStates = wrapper.findAllComponents(KebabMenuAction).map((action) => action.props("disabled"));
			expect(disabledStates).toEqual([true, true, true]);
		});

		describe("selection mode", () => {
			it("shows an accessible checkbox instead of the menu and emits the selection", async () => {
				const { wrapper } = setup({ room: arrangeableRoom, index: 0, showArrangeMenu: true, selectable: true });

				expect(wrapper.find("[data-testid=room-card-menu]").exists()).toBe(false);
				const input = wrapper.get("[data-testid=room-card-select] input");
				expect(input.attributes("aria-label")).toBe("pages.rooms.groups.selection.selectRoom");
				await input.setValue(true);

				expect(wrapper.emitted("select")).toEqual([[true]]);
				expect(wrapper.find("[data-testid=room-open-button-0]").exists()).toBe(true);
			});

			it("does not offer selecting rooms that cannot be arranged", () => {
				const { wrapper } = setup({ room: mockRoom, index: 0, selectable: true });

				expect(wrapper.find("[data-testid=room-card-select]").exists()).toBe(false);
			});
		});
	});

	describe("selection mode card behaviour", () => {
		const arrangeable = {
			...mockRoom,
			allowedOperations: { arrangeRooms: true } as unknown as RoomItemResponseAllowedOperations,
		};

		it("toggles the selection when the card body is clicked", async () => {
			const { wrapper } = setup({ room: arrangeable, index: 0, selectable: true, selected: false });

			await wrapper.get(".v-card-item").trigger("click");

			expect(wrapper.emitted("select")).toEqual([[true]]);
		});

		it("moves focus to the checkbox after a click on the card body", async () => {
			const wrapper = mount(RoomGridItem, {
				global: { plugins: [createTestingVuetify(), createTestingI18n()], stubs: ["RouterLink"] },
				props: { room: arrangeable, index: 0, selectable: true },
				attachTo: document.body,
			});

			await wrapper.get(".v-card-item").trigger("click");

			expect(document.activeElement).toBe(wrapper.get("[data-testid=room-card-select] input").element);
			wrapper.unmount();
		});

		it("does not toggle twice when the checkbox itself is clicked", async () => {
			const { wrapper } = setup({ room: arrangeable, index: 0, selectable: true, selected: true });

			// The checkbox reports its own change; its click must not also reach the card body toggle.
			await wrapper.get(".room-card-menu").trigger("click");

			expect(wrapper.emitted("select")).toBeUndefined();
		});

		it("toggles once when the checkbox input is clicked", async () => {
			const { wrapper } = setup({ room: arrangeable, index: 0, selectable: true, selected: false });

			// The checkbox reports its change, then its click bubbles up to the card body.
			const input = wrapper.get("[data-testid=room-card-select] input");
			await input.setValue(true);
			await input.trigger("click");

			expect(wrapper.emitted("select")).toEqual([[true]]);
		});

		it("makes the card body inert and keeps the open button", async () => {
			const { wrapper } = setup({ room: arrangeable, index: 0, selectable: true });

			expect(wrapper.find("div.room-link-item").exists()).toBe(true);
			const openButton = wrapper.get("[data-testid=room-open-button-0]");
			await openButton.trigger("click");
			expect(wrapper.emitted("select")).toBeUndefined();
		});

		it("marks a selected card visibly", () => {
			const { wrapper } = setup({ room: arrangeable, index: 0, selectable: true, selected: true });

			expect(wrapper.get("[data-testid=board-grid-item-0]").classes()).toContain("room-grid-item--selected");
		});

		it("keeps the room link outside selection mode", () => {
			const { wrapper } = setup({ room: arrangeable, index: 0 });

			expect(wrapper.findComponent({ name: "RouterLink" }).exists()).toBe(true);
		});
	});
});
