import { RoomCreateParams } from "@/types/room/Room";
import { createTestRoomStore, mockApiResponse, roomItemFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoomColor } from "@api-server";
import { RoomForm } from "@feature-room";
import { RoomCreatePage } from "@page-room";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, getRouter, injectRouterMock } from "vue-router-mock";

describe("@pages/RoomCreate.page.vue", () => {
	const setup = (initialLocation = "/rooms/new") => {
		injectRouterMock(createRouterMock({ initialLocation }));

		const wrapper = mount(RoomCreatePage, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
		});

		const { roomStore } = createTestRoomStore();
		const roomFormComponent = wrapper.findComponent(RoomForm);

		return {
			wrapper,
			roomStore,
			roomFormComponent,
		};
	};

	beforeAll(() => {
		setActivePinia(createTestingPinia());
	});

	it("should have roomFormComponent", () => {
		const { roomFormComponent } = setup();
		expect(roomFormComponent).toBeDefined();
	});

	it("should navigate to 'room-details' with correct room id on save", async () => {
		const { roomFormComponent, roomStore } = setup();

		const roomParams: RoomCreateParams = {
			name: "test",
			color: RoomColor.BLUE,
			features: [],
		};

		roomStore.createRoom.mockResolvedValue({
			result: mockApiResponse({ data: roomItemFactory.build({ id: "123" }) }),
			success: true,
		});
		roomFormComponent.vm.$emit("save", { room: roomParams });
		await flushPromises();

		expect(roomStore.createRoom).toHaveBeenCalledWith(roomParams);
		expect(getRouter().push).toHaveBeenCalledWith({
			name: "room-details",
			params: { id: "123" },
		});
	});

	it("should start with the name passed in the address", () => {
		const { roomFormComponent } = setup("/rooms/new?name=%20Theater-AG%20");

		expect(roomFormComponent.props("room").name).toBe("Theater-AG");
	});

	it("should take a new name passed while the page is open", async () => {
		const { wrapper } = setup("/rooms/new?name=Theater-AG");

		await getRouter().setQuery({ name: "Physik 7b" });
		await flushPromises();

		expect(wrapper.findComponent(RoomForm).props("room").name).toBe("Physik 7b");
	});

	it("should start with an empty name otherwise", () => {
		const { roomFormComponent } = setup();

		expect(roomFormComponent.props("room").name).toBe("");
	});

	it("should navigate to 'rooms' on cancel", () => {
		const { roomFormComponent } = setup();
		roomFormComponent.vm.$emit("cancel");
		expect(getRouter().push).toHaveBeenCalledWith({ name: "rooms" });
	});
});
