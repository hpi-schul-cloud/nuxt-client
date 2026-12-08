import RoomGroupNameDialog from "./RoomGroupNameDialog.vue";
import RoomGroupNameField from "./RoomGroupNameField.vue";
import RoomMoveDialog from "./RoomMoveDialog.vue";
import { mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoomArrangementMutationResult, useRoomArrangementStore } from "@data-room";
import { createTestingPinia } from "@pinia/testing";
import { SvsDialog } from "@ui-dialog";
import { flushPromises } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { ComponentProps } from "vue-component-type-helpers";
import { VExpandTransition, VRadio, VRadioGroup } from "vuetify/components";

describe("RoomMoveDialog", () => {
	let wrapper: ReturnType<typeof mount<typeof RoomMoveDialog>> | undefined;

	const targets = [
		{ key: "ungrouped", label: "Nicht gruppiert", testId: "room-move-target-ungrouped" },
		{ key: "group-a", label: "Informatik", testId: "room-move-target-0" },
		{ key: "group-b", label: "Deutsch", testId: "room-move-target-1" },
	];
	const createdTarget = { key: "new-group", label: "Physik", testId: "room-move-target-2" };

	beforeEach(() => {
		setActivePinia(createTestingPinia());
		mockedPiniaStoreTyping(useRoomArrangementStore).groups = [
			{ id: "group-a", name: "Informatik", roomIds: [], collapsed: false },
			{ id: "group-b", name: "Deutsch", roomIds: [], collapsed: false },
		];
	});

	afterEach(() => {
		wrapper?.unmount();
	});

	const setup = (props: Partial<ComponentProps<typeof RoomMoveDialog>> = {}) => {
		wrapper = mount(RoomMoveDialog, {
			props: { modelValue: true, roomName: "Mathe", targets, currentKey: "group-a", ...props },
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: { UseFocusTrap: true },
			},
			attachTo: document.body,
		});
		return wrapper;
	};

	const dialog = () => wrapper!.findComponent(SvsDialog);
	const confirm = async () => {
		dialog().vm.$emit("confirm");
		await flushPromises();
	};
	const radio = (testId: string) =>
		wrapper!.findAllComponents(VRadio).find((r) => r.attributes("data-testid") === testId);
	const nameField = () => wrapper!.findComponent(RoomGroupNameField);
	const nameInput = () => document.querySelector<HTMLInputElement>("[data-testid='room-move-new-group-name'] input");
	const errorText = () => document.querySelector("[data-testid='room-group-name-error']")?.textContent ?? "";
	const note = () => document.querySelector("[data-testid='room-move-created-not-moved']");

	const chooseNewGroup = async (detail = 0) => {
		await wrapper!.findComponent(VRadioGroup).setValue("new-room-group");
		radio("room-move-target-new")!.vm.$emit("click", new MouseEvent("click", { detail }));
		await flushPromises();
		// The name field is revealed by an expand transition.
		wrapper!.findComponent(VExpandTransition).vm.$emit("after-enter");
		await flushPromises();
	};

	const typeNewName = async (name: string) => {
		const input = nameInput()!;
		input.value = name;
		input.dispatchEvent(new Event("input"));
		await flushPromises();
	};

	const mockCreate = (result: RoomArrangementMutationResult) =>
		vi.mocked(useRoomArrangementStore().createGroup).mockResolvedValue(result);

	const created = {
		success: true,
		createdGroupId: "new-group",
		arrangement: { groups: [{ id: "new-group", name: "Physik" }] },
	} as unknown as RoomArrangementMutationResult;

	describe("targets", () => {
		it("lists the ungrouped section, all groups and the option to create a group last", () => {
			setup();

			const testIds = wrapper!.findAllComponents(VRadio).map((r) => r.attributes("data-testid"));
			expect(testIds).toEqual([
				"room-move-target-ungrouped",
				"room-move-target-0",
				"room-move-target-1",
				"room-move-target-new",
			]);
			const newOption = radio("room-move-target-new")!;
			expect(newOption.text()).toContain("pages.rooms.groups.moveDialog.newGroup");
			expect(newOption.find(".v-icon").attributes("aria-hidden")).toBe("true");
		});

		it("marks and disables the current location", () => {
			setup();

			const current = radio("room-move-target-0");
			expect(current?.props("disabled")).toBe(true);
			expect(current?.props("label")).toBe("pages.rooms.groups.moveDialog.current");
		});

		it("asks for a target of several rooms from different sections without a current location", () => {
			setup({ roomName: "", roomCount: 3, currentKey: undefined });

			expect(dialog().props("title")).toBe("pages.rooms.groups.moveDialog.titleMany");
			expect(document.querySelector("[data-testid='room-move-dialog']")?.textContent).toContain(
				"pages.rooms.groups.moveDialog.textMany"
			);
			expect(wrapper!.findAllComponents(VRadio).every((r) => r.props("disabled") !== true)).toBe(true);
		});

		it("disables the common section of several rooms as their current location", () => {
			setup({ roomName: "", roomCount: 3, currentKey: "ungrouped" });

			expect(radio("room-move-target-ungrouped")?.props("disabled")).toBe(true);
		});

		it("keeps its actions reachable when many groups exist by scrolling only the list", () => {
			setup();

			expect(dialog().props("scrollable")).toBe(true);
		});

		it("labels the target list with the question", () => {
			setup();

			const radioGroup = document.body.querySelector("[role='radiogroup']");
			const question = document.getElementById(radioGroup?.getAttribute("aria-labelledby") ?? "");
			expect(question?.textContent).toContain("pages.rooms.groups.moveDialog.text");
		});

		it("focuses the first enabled target when the dialog has opened", () => {
			setup();

			dialog().vm.$emit("after-enter");

			expect(document.activeElement?.closest("[data-testid]")?.getAttribute("data-testid")).toBe(
				"room-move-target-ungrouped"
			);
		});
	});

	describe("confirming an existing target", () => {
		it("does not allow confirming without a target", async () => {
			setup();

			expect(dialog().props("confirmBtnDisabled")).toBe(true);
			await confirm();
			expect(wrapper!.emitted("confirm")).toBeUndefined();
		});

		it("emits the selected target with the move label", async () => {
			setup();
			await wrapper!.findComponent(VRadioGroup).setValue("ungrouped");

			expect(dialog().props("confirmBtnLangKey")).toBe("common.actions.move");
			await confirm();
			expect(wrapper!.emitted("confirm")).toEqual([["ungrouped"]]);
		});

		it("is busy and cannot be closed while moving", () => {
			setup({ isMoving: true });

			expect(dialog().props("isLoading")).toBe(true);
			expect(dialog().props("persistent")).toBe(true);
			expect(dialog().props("areActionsDisabled")).toBe(true);
		});
	});

	describe("creating a group", () => {
		it("shows the name field only for the new group option, outside of the radio group", async () => {
			setup();
			expect(nameField().exists()).toBe(false);

			await chooseNewGroup();

			expect(nameField().exists()).toBe(true);
			expect(nameInput()?.closest("[role='radiogroup']")).toBeNull();
			expect(dialog().props("confirmBtnDisabled")).toBe(false);
			expect(dialog().props("confirmBtnLangKey")).toBe("pages.rooms.groups.moveDialog.createAndMove");
			expect(wrapper!.findComponent(RoomGroupNameDialog).exists()).toBe(false);
		});

		it("moves focus to the name when the option is chosen with a pointer", async () => {
			setup();
			await chooseNewGroup(1);

			expect(document.activeElement).toBe(nameInput());
		});

		it("keeps the focus on the options when the option is reached with arrow keys", async () => {
			setup();
			const option = document.querySelector<HTMLInputElement>("[data-testid='room-move-target-new'] input")!;
			option.focus();
			await chooseNewGroup(0);

			expect(document.activeElement).toBe(option);
		});

		it("asks for a name before creating anything", async () => {
			setup();
			await chooseNewGroup();
			await confirm();

			expect(useRoomArrangementStore().createGroup).not.toHaveBeenCalled();
			expect(errorText()).toBe("pages.rooms.groups.validation.REQUIRED");
			expect(document.activeElement).toBe(nameInput());
			expect(wrapper!.emitted("confirm")).toBeUndefined();
		});

		it("rejects a name that is already used without creating anything", async () => {
			setup();
			await chooseNewGroup();
			await typeNewName(" deutsch ");
			await confirm();

			expect(useRoomArrangementStore().createGroup).not.toHaveBeenCalled();
			expect(errorText()).toBe("pages.rooms.groups.validation.DUPLICATE");
		});

		it("shows a duplicate name reported by the server at the field and does not move", async () => {
			setup();
			mockCreate({ success: false, failure: "name", nameError: "DUPLICATE" });
			await chooseNewGroup();
			await typeNewName("Physik");
			await confirm();

			expect(errorText()).toBe("pages.rooms.groups.validation.DUPLICATE");
			expect(document.activeElement).toBe(nameInput());
			expect(wrapper!.emitted("confirm")).toBeUndefined();
		});

		it("names the limit and does not offer the option when no further group is possible", () => {
			mockedPiniaStoreTyping(useRoomArrangementStore).isGroupLimitReached = true;
			setup();

			const option = radio("room-move-target-new")!;
			expect(option.props("disabled")).toBe(true);
			const hint = document.querySelector("[data-testid='room-move-new-group-limit']");
			expect(hint?.textContent).toContain("pages.rooms.groups.validation.LIMIT");
			expect(option.find("input").attributes("aria-describedby")).toBe(hint?.id);
		});

		it("creates the group with the normalized name and moves into it", async () => {
			setup();
			mockCreate(created);
			await chooseNewGroup();
			await typeNewName("  Physik ");
			await confirm();

			expect(useRoomArrangementStore().createGroup).toHaveBeenCalledWith("Physik");
			expect(wrapper!.emitted("confirm")).toEqual([["new-group"]]);
		});

		it("submits the name with Enter, but not while an IME composition is running", async () => {
			setup();
			mockCreate(created);
			await chooseNewGroup();
			await typeNewName("物理");

			nameInput()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
			await flushPromises();
			expect(useRoomArrangementStore().createGroup).not.toHaveBeenCalled();

			nameInput()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
			await flushPromises();
			expect(useRoomArrangementStore().createGroup).toHaveBeenCalledWith("物理");
		});

		it("is busy while the group is created and ignores a second confirm", async () => {
			setup();
			let resolve: (result: RoomArrangementMutationResult) => void = () => undefined;
			vi.mocked(useRoomArrangementStore().createGroup).mockReturnValue(new Promise((r) => (resolve = r)));
			await chooseNewGroup();
			await typeNewName("Physik");

			dialog().vm.$emit("confirm");
			await flushPromises();
			expect(dialog().props("persistent")).toBe(true);
			expect(dialog().props("areActionsDisabled")).toBe(true);
			expect(nameField().props("readonly")).toBe(true);

			dialog().vm.$emit("confirm");
			resolve(created);
			await flushPromises();
			expect(useRoomArrangementStore().createGroup).toHaveBeenCalledTimes(1);
		});

		it("keeps the created group chosen after a failed move and retries without creating it again", async () => {
			setup();
			mockCreate(created);
			await chooseNewGroup();
			await typeNewName("Physik");
			await confirm();
			// The parent adds the new group to the targets and runs the move, which fails.
			await wrapper!.setProps({ targets: [...targets, createdTarget], isMoving: true });
			await wrapper!.setProps({ isMoving: false });

			expect(wrapper!.findComponent(VRadioGroup).props("modelValue")).toBe("new-group");
			expect(nameField().exists()).toBe(false);
			expect(note()?.textContent).toContain("pages.rooms.groups.moveDialog.createdNotMoved");
			expect(note()?.getAttribute("role")).toBe("status");
			// The name field that had focus is gone; focus moves to the created group's option.
			await flushPromises();
			const checked = document.querySelector("[data-testid='room-move-dialog'] input[type='radio']:checked");
			expect(checked).not.toBeNull();
			expect(document.activeElement).toBe(checked);

			await confirm();
			expect(useRoomArrangementStore().createGroup).toHaveBeenCalledTimes(1);
			expect(wrapper!.emitted("confirm")).toEqual([["new-group"], ["new-group"]]);
		});

		it("does not report a failure when the move succeeds and the dialog closes", async () => {
			setup();
			mockCreate(created);
			await chooseNewGroup();
			await typeNewName("Physik");
			await confirm();
			await wrapper!.setProps({ targets: [...targets, createdTarget], isMoving: true });
			await wrapper!.setProps({ isMoving: false, modelValue: false });

			expect(note()?.textContent?.trim() ?? "").toBe("");
			expect(errorText()).toBe("");
		});

		it("starts over when it is opened again", async () => {
			setup();
			mockCreate({ success: false, failure: "name", nameError: "DUPLICATE" });
			await chooseNewGroup();
			await typeNewName("Physik");
			await confirm();
			await wrapper!.setProps({ modelValue: false });
			await wrapper!.setProps({ modelValue: true });
			await flushPromises();

			expect(wrapper!.findComponent(VRadioGroup).props("modelValue")).toBeNull();
			expect(nameField().exists()).toBe(false);
			await chooseNewGroup();
			expect(nameInput()?.value).toBe("");
			expect(errorText()).toBe("");
		});
	});
});
