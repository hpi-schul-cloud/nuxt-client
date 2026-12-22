import { useBoardStore } from "./Board.store";
import {
	MoveCardToBoardSuccessPayload,
	UpdateBoardLayoutRequestPayload,
} from "./boardActions/boardActionPayload.types";
import { useBoardSocketApi } from "./boardActions/boardSocketApi.composable";
import { useBoardApi } from "./BoardApi.composable";
import { useBoardFocusHandler } from "./BoardFocusHandler.composable";
import { useCardSocketApi } from "./cardActions/cardSocketApi.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { ColumnMove } from "@/types/board/DragAndDrop";
import { HttpStatusCode } from "@/types/enum/http-status-code.enum";
import {
	collaborativeTextEditorElementResponseFactory,
	createTestEnvStore,
	drawingElementResponseFactory,
	expectNotification,
	externalToolElementResponseFactory,
	mockComposable,
	mockedPiniaStoreTyping,
} from "@@/tests/test-utils";
import {
	boardResponseFactory,
	cardSkeletonResponseFactory,
	columnFullResponseFactory,
	columnResponseFactory,
} from "@@/tests/test-utils/factory";
import { cardResponseFactory } from "@@/tests/test-utils/factory/cardResponseFactory";
import { BoardLayout, CopyStatusEnum } from "@api-server";
import { useAppStore, useNotificationStore } from "@data-app";
import { useCardStore, useSharedEditMode, useSocketConnection } from "@data-board";
import { createTestingPinia } from "@pinia/testing";
import { useSharedFileSelect, useSharedLastCreatedElement } from "@util-board";
import { useErrorHandler } from "@util-error-handling";
import { AxiosError, type AxiosResponse } from "axios";
import { setActivePinia } from "pinia";
import { expect, Mocked } from "vitest";
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { createRouterMock, type RouterMock } from "vue-router-mock";

vi.mock("./BoardApi.composable");
const mockedUseBoardApi = vi.mocked(useBoardApi);

vi.mock("./boardActions/boardSocketApi.composable");
const mockedUseBoardSocketApi = vi.mocked(useBoardSocketApi);

vi.mock("@util-board");
const mockUseSharedLastCreatedElement = vi.mocked(useSharedLastCreatedElement);
const mockedUseSharedFileSelect = vi.mocked(useSharedFileSelect);

vi.mock("@data-board/edit-mode.composable");
const mockedUseSharedEditMode = vi.mocked(useSharedEditMode);

vi.mock("@util-error-handling/ErrorHandler.composable");
const mockedUseErrorHandler = vi.mocked(useErrorHandler);

vi.mock("@data-board/socket/socket");
const mockedUseSocketConnection = vi.mocked(useSocketConnection);

vi.mock("./cardActions/cardSocketApi.composable");
const mockedUseCardSocketApi = vi.mocked(useCardSocketApi);

vi.mock("./BoardFocusHandler.composable");
const mockedUseBoardFocusHandler = vi.mocked(useBoardFocusHandler);

vi.mock("vue-router");
const useRouterMock = vi.mocked(useRouter);
const useRouteMock = vi.mocked(useRoute);

vi.mock("vue-i18n", () => ({
	useI18n: () => ({ t: vi.fn().mockImplementation((key) => key) }),
}));

vi.mock("@/plugins/i18n");
const mockedUseI18nGlobal = vi.mocked(useI18nGlobal);

describe("BoardStore", () => {
	let mockedBoardSocketApi: Mocked<ReturnType<typeof useBoardSocketApi>>;
	let mockedSharedEditMode: Mocked<ReturnType<typeof useSharedEditMode>>;
	let mockedBoardFocusApi: Mocked<ReturnType<typeof useBoardFocusHandler>>;
	let router: RouterMock;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));

		mockedUseErrorHandler.mockReturnValue(mockComposable(useErrorHandler));
		mockedUseBoardApi.mockReturnValue(mockComposable(useBoardApi));
		mockedUseI18nGlobal.mockReturnValue({ t: (key: string) => key } as unknown as ReturnType<typeof useI18nGlobal>);

		mockedUseSocketConnection.mockReturnValue(
			mockComposable(useSocketConnection, {
				connected: computed(() => false),
			})
		);

		mockedBoardSocketApi = mockComposable(useBoardSocketApi);
		mockedUseBoardSocketApi.mockReturnValue(mockedBoardSocketApi);

		mockedUseCardSocketApi.mockReturnValue(
			mockComposable(useCardSocketApi, {
				dispatch: vi.fn().mockResolvedValue(undefined),
			})
		);

		mockedSharedEditMode = mockComposable(useSharedEditMode, {
			editModeId: ref(undefined),
			isInEditMode: computed(() => true),
		});
		mockedUseSharedEditMode.mockReturnValue(mockedSharedEditMode);

		mockUseSharedLastCreatedElement.mockReturnValue(
			mockComposable(useSharedLastCreatedElement, {
				lastCreatedElementId: computed(() => "element-id"),
			})
		);

		mockedUseSharedFileSelect.mockReturnValue(
			mockComposable(useSharedFileSelect, {
				isFileSelectOnMountEnabled: ref(true),
			})
		);

		mockedBoardFocusApi = mockComposable(useBoardFocusHandler, {
			focusedId: ref<string | undefined>(undefined),
		});
		mockedUseBoardFocusHandler.mockReturnValue(mockedBoardFocusApi);

		router = createRouterMock();
		useRouterMock.mockReturnValue(router);
		useRouteMock.mockReturnValue(router.currentRoute.value);
	});

	const setup = (options?: { createBoard?: boolean }) => {
		const { createBoard } = {
			createBoard: true,
			...options,
		};

		const cards = cardSkeletonResponseFactory.buildList(3);
		const firstColumn = columnResponseFactory.build({ cards });
		const secondColumn = columnResponseFactory.build({});
		const board = boardResponseFactory.build({
			columns: [firstColumn, secondColumn],
		});

		createTestEnvStore();

		const boardStore = useBoardStore();
		if (createBoard) {
			boardStore.board = board;
		}

		const cardStore = mockedPiniaStoreTyping(useCardStore);

		return { boardStore, board, firstColumn, secondColumn, cards, cardStore };
	};

	describe("permission-based HTTP polling", () => {
		let boardStore: ReturnType<typeof useBoardStore>;

		beforeEach(() => {
			vi.useFakeTimers();
			vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
		});

		afterEach(() => {
			boardStore?.disconnectSocketRequest();
			createTestEnvStore({ FEATURE_BOARD_READ_ONLY_POLLING_ENABLED: false });
			vi.useRealTimers();
			vi.restoreAllMocks();
		});

		const setupPolling = () => {
			const context = setup({ createBoard: false });
			boardStore = context.boardStore;
			createTestEnvStore({
				FEATURE_BOARD_READ_ONLY_POLLING_ENABLED: true,
				BOARD_READER_REFRESH_INTERVAL_MS: 5000,
			});
			const snapshot = { ...context.board, isVisible: true };
			const api = vi.mocked(mockedUseBoardApi());
			api.fetchBoardSnapshot.mockResolvedValue(snapshot);
			api.fetchCardsSnapshot.mockResolvedValue([]);
			return { ...context, snapshot, api };
		};

		it("loads the reader over HTTP and refreshes card content without opening a socket", async () => {
			const { snapshot, api, cardStore, cards } = setupPolling();
			const card = cardResponseFactory.build({ id: cards[0].cardId });
			api.fetchCardsSnapshot.mockResolvedValue([card]);

			await boardStore.fetchBoardRequest({ boardId: snapshot.id });
			await cardStore.fetchCardRequest({ cardIds: [card.id] });
			await vi.advanceTimersByTimeAsync(30);

			expect(boardStore.isHttpBoard).toBe(true);
			expect(boardStore.isConnected).toBe(true);
			expect(cardStore.cards[card.id]).toEqual(card);
			expect(api.fetchCardsSnapshot).toHaveBeenCalledWith(
				[card.id],
				expect.objectContaining({
					headers: { "X-SC-Background-Request": "true" },
				})
			);

			const updatedCard = { ...card, title: "Updated content" };
			api.fetchCardsSnapshot.mockResolvedValue([updatedCard]);
			await vi.advanceTimersByTimeAsync(5500);

			expect(cardStore.cards[card.id]).toEqual(updatedCard);
			expect(mockedBoardSocketApi.fetchBoardRequest).not.toHaveBeenCalled();
			expect(mockedUseCardSocketApi().fetchCardRequest).not.toHaveBeenCalled();
		});

		it("uses the configured reader interval", async () => {
			const { snapshot, api } = setupPolling();
			createTestEnvStore({
				FEATURE_BOARD_READ_ONLY_POLLING_ENABLED: true,
				BOARD_READER_REFRESH_INTERVAL_MS: 15000,
			});
			await boardStore.fetchBoardRequest({ boardId: snapshot.id });
			await vi.advanceTimersByTimeAsync(14500);
			expect(api.fetchBoardSnapshot).toHaveBeenCalledTimes(1);
			await vi.advanceTimersByTimeAsync(1000);
			expect(api.fetchBoardSnapshot).toHaveBeenCalledTimes(2);
		});

		it("switches to WebSocket when editing is granted and returns to polling when revoked", async () => {
			const { snapshot, api } = setupPolling();
			await boardStore.fetchBoardRequest({ boardId: snapshot.id });
			const editable = boardResponseFactory.build({ ...snapshot, allowedOperations: { updateElement: true } });
			api.fetchBoardSnapshot.mockResolvedValue(editable);
			await vi.advanceTimersByTimeAsync(5500);

			expect(boardStore.isHttpBoard).toBe(false);
			expect(mockedBoardSocketApi.fetchBoardRequest).toHaveBeenCalledWith({ boardId: snapshot.id });
			boardStore.fetchBoardSuccess(editable);
			api.fetchBoardSnapshot.mockResolvedValue(snapshot);
			boardStore.updateReaderCanEditSuccess({ boardId: snapshot.id, readersCanEdit: false, isOwnAction: false });
			await vi.advanceTimersByTimeAsync(1);

			expect(boardStore.isHttpBoard).toBe(true);
			expect(boardStore.board?.allowedOperations?.updateElement).toBe(false);
			expect(mockedBoardSocketApi.disconnectSocketRequest).toHaveBeenCalled();
		});

		it("joins the socket immediately when the initial permissions allow editing", async () => {
			const { snapshot, api } = setupPolling();
			const editable = boardResponseFactory.build({ ...snapshot, allowedOperations: { updateElement: true } });
			api.fetchBoardSnapshot.mockResolvedValue(editable);

			await boardStore.fetchBoardRequest({ boardId: snapshot.id });

			expect(boardStore.isHttpBoard).toBe(false);
			expect(mockedBoardSocketApi.fetchBoardRequest).toHaveBeenCalledWith({ boardId: snapshot.id });
			expect(api.fetchCardsSnapshot).not.toHaveBeenCalled();
		});

		it("ignores a refresh result after navigating to a different board", async () => {
			const { snapshot, api } = setupPolling();
			let resolveOldBoard: (board: typeof snapshot) => void = () => undefined;
			api.fetchBoardSnapshot.mockReturnValueOnce(
				new Promise((resolve) => {
					resolveOldBoard = resolve;
				})
			);
			const oldRequest = boardStore.fetchBoardRequest({ boardId: snapshot.id });
			const newBoard = { ...snapshot, id: "another-board" };
			api.fetchBoardSnapshot.mockResolvedValue(newBoard);

			await boardStore.fetchBoardRequest({ boardId: newBoard.id });
			resolveOldBoard(snapshot);
			await oldRequest;

			expect(boardStore.board?.id).toBe(newBoard.id);
			expect(api.fetchBoardSnapshot.mock.calls[0][1]?.signal?.aborted).toBe(true);
		});

		it("pauses refreshes while hidden and resumes on visibility", async () => {
			const { snapshot, api } = setupPolling();
			await boardStore.fetchBoardRequest({ boardId: snapshot.id });
			vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
			document.dispatchEvent(new Event("visibilitychange"));
			await vi.advanceTimersByTimeAsync(30000);
			expect(api.fetchBoardSnapshot).toHaveBeenCalledTimes(1);

			vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
			document.dispatchEvent(new Event("visibilitychange"));
			await vi.advanceTimersByTimeAsync(1);
			expect(api.fetchBoardSnapshot).toHaveBeenCalledTimes(2);
		});

		it("clears content and stops polling after access is revoked", async () => {
			const { snapshot, api, cardStore } = setupPolling();
			await boardStore.fetchBoardRequest({ boardId: snapshot.id });
			api.fetchBoardSnapshot.mockRejectedValue(
				new AxiosError("Forbidden", undefined, undefined, undefined, {
					status: 403,
				} as AxiosResponse)
			);
			await vi.advanceTimersByTimeAsync(5500);

			expect(boardStore.board).toBeUndefined();
			expect(cardStore.cards).toEqual({});
			await vi.advanceTimersByTimeAsync(30000);
			expect(api.fetchBoardSnapshot).toHaveBeenCalledTimes(2);
		});
	});

	const focusSetup = (id: string) => {
		const focusedId = ref<string | undefined>(id);
		const mockSetFocus = vi.fn().mockImplementation((id: string) => {
			focusedId.value = id;
		});
		const mockForceFocus = vi.fn();
		mockedUseBoardFocusHandler.mockReturnValue({
			setFocus: mockSetFocus,
			forceFocus: mockForceFocus,
			focusedId,
		});

		return { setFocus: mockSetFocus, forceFocus: mockForceFocus };
	};

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("getLastColumnIndex", () => {
		it("should return last column index", () => {
			const { boardStore } = setup();

			const lastColumnIndex = boardStore.getLastColumnIndex();

			expect(lastColumnIndex).toEqual(1);
		});
	});

	describe("getColumnIndex", () => {
		it("should return -1 when columnId is undefined", () => {
			const { boardStore } = setup();

			const columnIndex = boardStore.getColumnIndex(undefined);

			expect(columnIndex).toEqual(-1);
		});

		it("should return -1 when board is undefined", () => {
			const { boardStore } = setup({ createBoard: false });

			const columnIndex = boardStore.getColumnIndex("columnId");

			expect(columnIndex).toEqual(-1);
		});

		it("should return column index of first column", () => {
			const { boardStore, firstColumn } = setup();

			const columnIndex = boardStore.getColumnIndex(firstColumn.id);

			expect(columnIndex).toEqual(0);
		});
	});

	describe("getColumnId", () => {
		it("should return undefined when board is undefined", () => {
			const { boardStore } = setup({ createBoard: false });

			const columnId = boardStore.getColumnId(0);

			expect(columnId).toBeUndefined();
		});

		it("should return undefined when columnIndex is undefined", () => {
			const { boardStore } = setup();

			//@ts-expect-error - Testing edge case of impossible undefined value
			const columnId = boardStore.getColumnId(undefined);

			expect(columnId).toBeUndefined();
		});

		it("should return undefined when columnIndex is negative", () => {
			const { boardStore } = setup();

			const columnId = boardStore.getColumnId(-1);

			expect(columnId).toBeUndefined();
		});

		it("should return undefined when columnIndex is greater than columns length", () => {
			const { boardStore } = setup();

			const columnId = boardStore.getColumnId(2);

			expect(columnId).toBeUndefined();
		});

		it("should return column id of first column", () => {
			const { boardStore, firstColumn } = setup();

			const columnId = boardStore.getColumnId(0);

			expect(columnId).toEqual(firstColumn.id);
		});
	});

	describe("setBoard", () => {
		it("should set board", () => {
			const { boardStore } = setup();

			const newBoard = boardResponseFactory.build();

			boardStore.setBoard(newBoard);

			expect(boardStore.board).toEqual(newBoard);
		});
	});

	describe("setLoading", () => {
		it("should set loading", () => {
			const { boardStore } = setup();

			boardStore.setLoading(true);

			expect(boardStore.isLoading).toBe(true);
		});
	});

	describe("createCardSuccess", () => {
		const NEW_CARD = cardResponseFactory.build();

		it("should not create a card when board is not loaded (= has no state)", () => {
			const { boardStore, firstColumn } = setup({ createBoard: false });

			boardStore.createCardSuccess({
				newCard: NEW_CARD,
				columnId: firstColumn.id,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should create a card", () => {
			const { boardStore, firstColumn } = setup();

			boardStore.createCardSuccess({
				newCard: NEW_CARD,
				columnId: firstColumn.id,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns[0].cards[3]).toEqual({
				cardId: NEW_CARD.id,
				height: NEW_CARD.height,
			});
		});

		it("should create a card at the provided position", () => {
			const { boardStore, firstColumn } = setup();

			boardStore.createCardSuccess({
				newCard: NEW_CARD,
				columnId: firstColumn.id,
				position: 1,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns[0].cards[1]).toEqual({
				cardId: NEW_CARD.id,
				height: NEW_CARD.height,
			});
		});

		it("should call setEditModeId", () => {
			const { boardStore, firstColumn } = setup();

			boardStore.createCardRequest({ columnId: firstColumn.id });
			boardStore.createCardSuccess({
				newCard: NEW_CARD,
				columnId: firstColumn.id,
				isOwnAction: true,
			});

			expect(mockedSharedEditMode.setEditModeId).toHaveBeenCalled();
		});
	});

	describe("createColumnSuccess", () => {
		const NEW_COLUMN = columnResponseFactory.build();
		it("should not create Column when board value is undefined", () => {
			const { boardStore } = setup({ createBoard: false });

			boardStore.createColumnSuccess({
				newColumn: NEW_COLUMN,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should create a column", () => {
			const { boardStore } = setup();

			boardStore.createColumnSuccess({
				newColumn: NEW_COLUMN,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns[2]).toEqual(NEW_COLUMN);
		});

		it("should set focus if user initiated create column", () => {
			const { boardStore } = setup();

			boardStore.createColumnSuccess({
				newColumn: NEW_COLUMN,
				isOwnAction: true,
			});

			expect(mockedSharedEditMode.setEditModeId).toHaveBeenCalledWith(NEW_COLUMN.id);
		});
	});

	describe("deleteCardSuccess", () => {
		it("should not delete a card when a board is undefined", () => {
			const { boardStore, cards } = setup({ createBoard: false });

			boardStore.deleteCardSuccess({
				cardId: cards[0].cardId,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should not delete a card if cardId does not exists", () => {
			const { boardStore } = setup();

			boardStore.deleteCardSuccess({
				cardId: "unknown cardId",
				isOwnAction: true,
			});

			expect(boardStore.board?.columns[0].cards.length).toEqual(3);
		});

		it("should delete a card", () => {
			const { boardStore, cards } = setup();

			const firstCardId = cards[0].cardId;
			const secondCardId = cards[1].cardId;

			boardStore.deleteCardSuccess({ cardId: firstCardId, isOwnAction: true });

			const firstCardIdAfterDeletion = boardStore.board?.columns[0].cards[0].cardId;

			expect(firstCardIdAfterDeletion).not.toEqual(firstCardId);
			expect(firstCardIdAfterDeletion).toEqual(secondCardId);
		});

		describe("when previous card needs to be focused", () => {
			afterEach(() => {
				vi.resetAllMocks();
			});
			describe("when the card is first element", () => {
				it('should call "forceFocus" if already focused card is deleted', () => {
					const { boardStore, cards, firstColumn } = setup();
					const firstCardId = cards[0].cardId;

					const { setFocus } = focusSetup(firstCardId);
					setFocus(firstCardId);

					boardStore.deleteCardSuccess({
						cardId: firstCardId,
						isOwnAction: true,
					});

					expect(mockedBoardFocusApi.forceFocus).toHaveBeenCalledWith(firstColumn.id);
				});
			});

			describe("when the card is not the first element", () => {
				it('should call "forceFocus" if already focused card is deleted', () => {
					const { boardStore, cards } = setup();
					const firstCardId = cards[0].cardId;
					const secondCardId = cards[1].cardId;

					const { setFocus } = focusSetup(secondCardId);
					setFocus(secondCardId);

					boardStore.deleteCardSuccess({
						cardId: secondCardId,
						isOwnAction: true,
					});

					expect(mockedBoardFocusApi.forceFocus).toHaveBeenCalledWith(firstCardId);
				});
			});
		});
	});

	describe("duplicateCardSuccess", () => {
		it("should not duplicate card when a board is undefined", () => {
			const { boardStore, cards } = setup({ createBoard: false });

			boardStore.duplicateCardSuccess({
				cardId: cards[0].cardId,
				duplicatedCard: cardResponseFactory.build(),
				status: CopyStatusEnum.SUCCESS,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should duplicate a card", () => {
			const { boardStore, cards } = setup();
			const firstCardId = cards[0].cardId;

			const duplicatedCard = cardResponseFactory.build();
			boardStore.duplicateCardSuccess({
				cardId: firstCardId,
				duplicatedCard,
				status: CopyStatusEnum.SUCCESS,
				isOwnAction: true,
			});

			const secondCard = boardStore.board?.columns[0].cards[1];

			expect(secondCard).toEqual({
				cardId: duplicatedCard.id,
				height: duplicatedCard.height,
			});
		});
	});

	describe("duplicateColumnSuccess", () => {
		describe("when isOwnAction is true", () => {
			describe("when board is undefined", () => {
				it("should not duplicate column", () => {
					const { boardStore, firstColumn } = setup({ createBoard: false });
					const duplicatedColumn = columnFullResponseFactory.build();

					boardStore.duplicateColumnSuccess({
						columnId: firstColumn.id,
						duplicatedColumn,
						status: CopyStatusEnum.SUCCESS,
						isOwnAction: true,
					});

					expect(boardStore.board).toBe(undefined);
				});
			});

			it("should duplicate a column and insert it after the original", () => {
				const { boardStore, firstColumn, secondColumn } = setup();
				const duplicatedColumn = columnFullResponseFactory.build();

				boardStore.duplicateColumnSuccess({
					columnId: firstColumn.id,
					duplicatedColumn,
					status: CopyStatusEnum.SUCCESS,
					isOwnAction: true,
				});

				expect(boardStore.board?.columns.length).toBe(3);
				expect(boardStore.board?.columns[0]).toEqual(firstColumn);
				expect(boardStore.board?.columns[1]).toEqual(duplicatedColumn);
				expect(boardStore.board?.columns[2]).toEqual(secondColumn);
			});

			describe("when copy was successful", () => {
				it("should show success notification", () => {
					const { boardStore, firstColumn } = setup();
					const duplicatedColumn = columnFullResponseFactory.build();

					boardStore.duplicateColumnSuccess({
						columnId: firstColumn.id,
						duplicatedColumn,
						status: CopyStatusEnum.SUCCESS,
						isOwnAction: true,
					});

					expectNotification("success");
				});
			});

			describe("when copy was not fully successful", () => {
				it("should show error notification", () => {
					const { boardStore, firstColumn } = setup();
					const duplicatedColumn = columnFullResponseFactory.build();

					boardStore.duplicateColumnSuccess({
						columnId: firstColumn.id,
						duplicatedColumn,
						status: CopyStatusEnum.PARTIAL,
						isOwnAction: true,
					});

					expectNotification("error");
				});
			});

			describe("when files could not be copied", () => {
				it("should show warning notification ", () => {
					const { boardStore, firstColumn } = setup();
					const duplicatedColumn = columnFullResponseFactory.build();

					boardStore.duplicateColumnSuccess({
						columnId: firstColumn.id,
						duplicatedColumn,
						status: CopyStatusEnum.PARTIAL,
						failedFileNames: ["video.mp4"],
						isOwnAction: true,
					});

					expectNotification("warning");
					expect(useNotificationStore().notify).not.toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
				});
			});

			it("should show info notification when column contains external tool element", () => {
				const { boardStore, firstColumn } = setup();
				const element = externalToolElementResponseFactory.build();
				const card = cardResponseFactory.build({ elements: [element] });
				const duplicatedColumn = columnFullResponseFactory.build({ cards: [card] });

				boardStore.duplicateColumnSuccess({
					columnId: firstColumn.id,
					duplicatedColumn,
					status: CopyStatusEnum.SUCCESS,
					isOwnAction: true,
				});

				expectNotification("info");
			});

			it("should show info notification when column contains collaborative editor element", () => {
				const { boardStore, firstColumn } = setup();
				const element = collaborativeTextEditorElementResponseFactory.build();
				const card = cardResponseFactory.build({ elements: [element] });
				const duplicatedColumn = columnFullResponseFactory.build({ cards: [card] });

				boardStore.duplicateColumnSuccess({
					columnId: firstColumn.id,
					duplicatedColumn,
					status: CopyStatusEnum.SUCCESS,
					isOwnAction: true,
				});

				expectNotification("info");
			});

			it("should show info notification when column contains drawing element", () => {
				const { boardStore, firstColumn } = setup();
				const element = drawingElementResponseFactory.build();
				const card = cardResponseFactory.build({ elements: [element] });
				const duplicatedColumn = columnFullResponseFactory.build({ cards: [card] });

				boardStore.duplicateColumnSuccess({
					columnId: firstColumn.id,
					duplicatedColumn,
					status: CopyStatusEnum.SUCCESS,
					isOwnAction: true,
				});

				expectNotification("info");
			});
		});

		describe("when isOwnAction is false", () => {
			it("should not show notification", () => {
				const { boardStore, firstColumn } = setup();
				const duplicatedColumn = columnFullResponseFactory.build();

				boardStore.duplicateColumnSuccess({
					columnId: firstColumn.id,
					duplicatedColumn,
					status: CopyStatusEnum.SUCCESS,
					isOwnAction: false,
				});

				expect(boardStore.board?.columns.length).toBe(3);
			});
		});
	});

	describe("deleteColumnSuccess", () => {
		it("should not delete a column when board value is undefined", () => {
			const { boardStore, firstColumn } = setup({ createBoard: false });

			boardStore.deleteColumnSuccess({
				columnId: firstColumn.id,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should not delete a column when column id is unkown", () => {
			const { boardStore } = setup();

			boardStore.deleteColumnSuccess({
				columnId: "unknownId",
				isOwnAction: true,
			});

			expect(boardStore.board?.columns.length).toEqual(2);
		});

		it("should delete a column", () => {
			const { boardStore, firstColumn, secondColumn } = setup();

			boardStore.deleteColumnSuccess({
				columnId: firstColumn.id,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns[0]).not.toEqual(firstColumn);
			expect(boardStore.board?.columns[0]).toEqual(secondColumn);
			expect(boardStore.board?.columns.length).toEqual(1);
		});

		describe("when previous column needs to be focused", () => {
			afterEach(() => {
				vi.resetAllMocks();
			});
			describe("when the column is the first element", () => {
				it('should call "forceFocus" if already focused column is deleted', () => {
					const { boardStore, firstColumn } = setup();

					const { setFocus } = focusSetup(firstColumn.id);

					setFocus(firstColumn.id);

					boardStore.deleteColumnSuccess({
						columnId: firstColumn.id,
						isOwnAction: true,
					});

					expect(mockedBoardFocusApi.forceFocus).toHaveBeenCalledWith(boardStore.board?.id);
				});
			});

			describe("when the column is not the first element", () => {
				it('should call "forceFocus" if already focused column is deleted', () => {
					const { boardStore, firstColumn, secondColumn } = setup();

					const { setFocus } = focusSetup(secondColumn.id);
					setFocus(secondColumn.id);

					boardStore.deleteColumnSuccess({
						columnId: secondColumn.id,
						isOwnAction: true,
					});

					expect(mockedBoardFocusApi.forceFocus).toHaveBeenCalledWith(firstColumn.id);
				});
			});

			it("should not call forceFocus if column is not focused", () => {
				const { boardStore, firstColumn } = setup();

				const { setFocus, forceFocus } = focusSetup("unknownId");

				setFocus("unknownId");

				boardStore.deleteColumnSuccess({
					columnId: firstColumn.id,
					isOwnAction: true,
				});

				expect(forceFocus).not.toHaveBeenCalledWith(firstColumn.id);
			});
		});
	});

	describe("updateBoardTitleSuccess", () => {
		const NEW_TITLE = "newTitle";
		it("should not update board title when board value is undefined", () => {
			const { boardStore } = setup({ createBoard: false });

			boardStore.updateBoardTitleSuccess({
				boardId: "boardId",
				newTitle: NEW_TITLE,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should update board title", () => {
			const { boardStore } = setup();

			boardStore.updateBoardTitleSuccess({
				boardId: "boardId",
				newTitle: NEW_TITLE,
				isOwnAction: true,
			});

			expect(boardStore.board?.title).toStrictEqual(NEW_TITLE);
		});
	});

	describe("updateColumnTitleSuccess", () => {
		const NEW_TITLE = "newTitle";
		it("should not update column title when board value is undefined", () => {
			const { boardStore, firstColumn } = setup({ createBoard: false });

			boardStore.updateColumnTitleSuccess({
				columnId: firstColumn.id,
				newTitle: NEW_TITLE,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should update column title", () => {
			const { boardStore, firstColumn } = setup();

			boardStore.updateColumnTitleSuccess({
				columnId: firstColumn.id,
				newTitle: NEW_TITLE,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns[0].title).toStrictEqual(NEW_TITLE);
		});
	});

	describe("updateBoardVisibilitySuccess", () => {
		it("should not update board title when board value is undefined", () => {
			const { boardStore } = setup({ createBoard: false });

			boardStore.updateBoardVisibilitySuccess({
				boardId: "boardId",
				isVisible: true,
				isOwnAction: true,
			});
			expect(boardStore.board).toBe(undefined);
		});
		it("should update board visibility", () => {
			const { boardStore } = setup();

			boardStore.updateBoardVisibilitySuccess({
				boardId: "boardId",
				isVisible: true,
				isOwnAction: true,
			});

			expect(boardStore.board?.isVisible).toStrictEqual(true);
		});
	});

	describe("@updateReaderCanEditSuccess", () => {
		const payload = {
			boardId: "boardId",
			readersCanEdit: true,
		};

		it("should not update readersCanEdit when board value is undefined", () => {
			const { boardStore } = setup({ createBoard: false });
			boardStore.updateReaderCanEditSuccess({ ...payload, isOwnAction: true });
			expect(boardStore.board).toBe(undefined);
		});

		it("should update readersCanEdit", () => {
			const { boardStore } = setup();
			boardStore.updateReaderCanEditSuccess({
				...payload,
				isOwnAction: true,
			});
			expect(boardStore.board?.readersCanEdit).toBe(true);
			expect(mockedBoardSocketApi.fetchBoardRequest).not.toHaveBeenCalled();
		});

		it("should fetch board when isOwnAction is false", () => {
			const { boardStore } = setup();
			boardStore.updateReaderCanEditSuccess({
				...payload,
				isOwnAction: false,
			});
			expect(mockedBoardSocketApi.fetchBoardRequest).toHaveBeenCalled();
		});
	});

	describe("updateBoardLayoutSuccess", () => {
		describe("when board value is undefined", () => {
			it("should not update the board layout", () => {
				const { boardStore } = setup({ createBoard: false });

				boardStore.updateBoardLayoutSuccess({
					boardId: "boardId",
					layout: BoardLayout.COLUMNS,
					isOwnAction: true,
				});

				expect(boardStore.board).toBe(undefined);
			});
		});

		describe("when board is defined", () => {
			it("should update the board layout", () => {
				const { boardStore } = setup();

				boardStore.updateBoardLayoutSuccess({
					boardId: "boardId",
					layout: BoardLayout.LIST,
					isOwnAction: true,
				});

				expect(boardStore.board?.layout).toStrictEqual(BoardLayout.LIST);
			});
		});
	});

	describe("moveColumnSuccess", () => {
		it("should not move a column when board value is undefined", async () => {
			const { boardStore, firstColumn } = setup({ createBoard: false });

			const columnMove: ColumnMove = {
				addedIndex: 0,
				removedIndex: 0,
				columnId: firstColumn.id,
			};

			await boardStore.moveColumnSuccess({
				columnMove,
				byKeyboard: false,
				isOwnAction: true,
			});

			expect(boardStore.board).toBe(undefined);
		});

		it("should move a column", async () => {
			const { boardStore, firstColumn, secondColumn } = setup();

			const columnMove: ColumnMove = {
				addedIndex: 0,
				removedIndex: 1,
				columnId: secondColumn.id,
			};

			await boardStore.moveColumnSuccess({
				columnMove,
				byKeyboard: false,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns).toEqual([secondColumn, firstColumn]);
		});

		it("should move a column by Keyboard", async () => {
			const { boardStore, firstColumn, secondColumn } = setup();

			const columnMove: ColumnMove = {
				addedIndex: 0,
				removedIndex: 1,
				columnId: secondColumn.id,
			};

			await boardStore.moveColumnSuccess({
				columnMove,
				byKeyboard: true,
				isOwnAction: true,
			});

			expect(boardStore.board?.columns).toEqual([secondColumn, firstColumn]);
		});
	});

	describe("moveCardToNewColumn", () => {
		it("should not call moveCardRequest when board value is undefined", async () => {
			const { boardStore } = setup({ createBoard: false });

			await boardStore.moveCardToNewColumn("cardId");

			expect(mockedBoardSocketApi.moveCardRequest).not.toHaveBeenCalled();
		});

		it("should not call moveCardRequest when card ID is undefined", async () => {
			const { boardStore } = setup();

			await boardStore.moveCardToNewColumn("cardId");

			expect(mockedBoardSocketApi.moveCardRequest).not.toHaveBeenCalled();
		});

		it("should call moveCardRequest from socket api", async () => {
			const { boardStore, firstColumn } = setup();

			const cardId = firstColumn.cards[0].cardId;

			await boardStore.moveCardToNewColumn(cardId);

			expect(mockedBoardSocketApi.moveCardRequest).toHaveBeenCalledWith({
				cardId,
				fromColumnId: firstColumn.id,
				fromColumnIndex: 0,
				oldIndex: 0,
				newIndex: 0,
			});
		});
	});

	describe("moveCardSuccess", () => {
		it("should not move Card when board value is undefined", async () => {
			const { boardStore } = setup({ createBoard: false });

			const cardPayload = {
				cardId: "cardId",
				oldIndex: 0,
				newIndex: 1,
				fromColumnId: "columnId",
				fromColumnIndex: 0,
				toColumnId: "columnId",
				toColumnIndex: 0,
				isOwnAction: true,
			};

			await boardStore.moveCardSuccess(cardPayload);

			expect(boardStore.board).toBe(undefined);
		});

		it("should move a card in the same column", async () => {
			const { boardStore, firstColumn, cards } = setup();

			const [firstCardId, secondCardId, thirdCardId] = cards.map((card) => card.cardId);
			const firstColumnId = firstColumn.id;

			const cardPayload = {
				cardId: firstCardId,
				oldIndex: 0,
				newIndex: 1,
				fromColumnId: firstColumnId,
				fromColumnIndex: 0,
				toColumnId: firstColumnId,
				toColumnIndex: 0,
				isOwnAction: true,
			};

			await boardStore.moveCardSuccess(cardPayload);

			const firstColumnCardsAfterMove = boardStore.board?.columns[0].cards;

			expect(firstColumnCardsAfterMove?.map((card) => card.cardId)).toEqual([secondCardId, firstCardId, thirdCardId]);
		});

		it("should move a card in the same column when forceNextTick is true", async () => {
			const { boardStore, firstColumn, cards } = setup();

			const [firstCardId, secondCardId, thirdCardId] = cards.map((card) => card.cardId);
			const firstColumnId = firstColumn.id;

			const cardPayload = {
				cardId: firstCardId,
				oldIndex: 0,
				newIndex: 1,
				fromColumnId: firstColumnId,
				fromColumnIndex: 0,
				toColumnId: firstColumnId,
				toColumnIndex: 0,
				forceNextTick: true,
				isOwnAction: true,
			};

			await boardStore.moveCardSuccess(cardPayload);

			const firstColumnCardsAfterMove = boardStore.board?.columns[0].cards;

			expect(firstColumnCardsAfterMove?.map((card) => card.cardId)).toEqual([secondCardId, firstCardId, thirdCardId]);
		});

		it("should move a card to another column", async () => {
			const { boardStore, firstColumn, secondColumn, cards } = setup();

			const [firstCardId, secondCardId, thirdCardId] = cards.map((card) => card.cardId);

			const cardPayload = {
				cardId: secondCardId,
				oldIndex: 1,
				newIndex: 0,
				fromColumnId: firstColumn.id,
				fromColumnIndex: 0,
				toColumnId: secondColumn.id,
				toColumnIndex: 1,
			};

			await boardStore.moveCardSuccess({ ...cardPayload, isOwnAction: true });

			const firstColumnCardsAfterMove = boardStore.board?.columns[0].cards;
			const secondColumnCardsAfterMove = boardStore.board?.columns[1].cards;

			expect(secondColumnCardsAfterMove?.map((card) => card.cardId)).toEqual([secondCardId]);
			expect(firstColumnCardsAfterMove?.map((card) => card.cardId)).toEqual([firstCardId, thirdCardId]);
		});
	});

	describe("moveCardToBoardSuccess", () => {
		const setupMoveCard = (createBoard = true) => {
			const { boardStore, board, firstColumn, secondColumn, cards } = setup({ createBoard });
			const movedCard = cards[0];

			const successPayload: MoveCardToBoardSuccessPayload = {
				card: movedCard,
				fromColumn: {
					id: firstColumn.id,
					title: "any",
				},
				toColumn: {
					id: secondColumn.id,
					title: "any",
				},
				fromBoard: {
					id: board.id,
					title: board.title,
				},
				toBoard: {
					id: board.id,
					title: board.title,
				},
				isOwnAction: true,
			};
			return { successPayload, movedCard, boardStore, firstColumn, secondColumn };
		};

		it("should not move card when board value is undefined", async () => {
			const { boardStore, successPayload } = setupMoveCard(false);
			await boardStore.moveCardToBoardSuccess(successPayload);
			expect(boardStore.board).toBe(undefined);
		});

		it("should remove a card from the fromColumn if present", async () => {
			const { boardStore, successPayload, firstColumn, movedCard } = setupMoveCard();
			await boardStore.moveCardToBoardSuccess(successPayload);

			expect(firstColumn.cards.find((c) => c.cardId === movedCard.cardId)).toBeUndefined();
		});

		it("should add a card to the target column", async () => {
			const { boardStore, firstColumn, secondColumn, successPayload, movedCard } = setupMoveCard();
			await boardStore.moveCardToBoardSuccess(successPayload);

			expect(firstColumn.cards.find((c) => c.cardId === movedCard.cardId)).toBeUndefined();
			expect(secondColumn.cards.find((c) => c.cardId === movedCard.cardId)).toBeDefined();

			expectNotification("success");
		});
	});

	describe("fetchBoardSuccess", () => {
		it("should fetch board", () => {
			const { boardStore } = setup();

			const newBoard = boardResponseFactory.build();
			boardStore.fetchBoardSuccess(newBoard);

			expect(boardStore.board).toEqual(newBoard);
		});
	});

	describe("cancelSocketReconnection", () => {
		it("should call cancelSocketReconnection on active api", () => {
			const { boardStore } = setup();

			boardStore.cancelSocketReconnection();

			expect(mockedBoardSocketApi.cancelSocketReconnection).toHaveBeenCalled();
		});
	});

	describe("socket action routing", () => {
		describe("@createCardRequest", () => {
			const payload = { columnId: "testColumnId" };

			it("should call socketApi.createCardRequest", async () => {
				const { boardStore } = setup();

				await boardStore.createCardRequest(payload);

				expect(mockedBoardSocketApi.createCardRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@createColumnRequest", () => {
			it("should call socketApi.createColumnRequest", async () => {
				const { boardStore } = setup();
				const payload = { boardId: "testBoardId" };

				await boardStore.createColumnRequest(payload);

				expect(mockedBoardSocketApi.createColumnRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@deleteColumnRequest", () => {
			const payload = { columnId: "testId" };

			it("should call socketApi.deleteColumnRequest", async () => {
				const { boardStore } = setup();

				await boardStore.deleteColumnRequest(payload);

				expect(mockedBoardSocketApi.deleteColumnRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@duplicateColumn", () => {
			const payload = { columnId: "testColumnId" };

			it("should call socketApi.duplicateColumnRequest", async () => {
				const { boardStore } = setup();

				await boardStore.duplicateColumn(payload);

				expect(mockedBoardSocketApi.duplicateColumnRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@updateBoardTitleRequest", () => {
			const payload = { boardId: "boardId", newTitle: "newTitle" };

			it("should call socketApi.updateBoardTitleRequest", async () => {
				const { boardStore } = setup();

				await boardStore.updateBoardTitleRequest(payload);

				expect(mockedBoardSocketApi.updateBoardTitleRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@updateColumnTitleRequest", () => {
			const payload = { columnId: "columnId", newTitle: "newTitle" };

			it("should call socketApi.updateColumnTitleRequest", async () => {
				const { boardStore } = setup();

				await boardStore.updateColumnTitleRequest(payload);

				expect(mockedBoardSocketApi.updateColumnTitleRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@updateBoardVisibilityRequest", () => {
			const payload = { boardId: "boardId", isVisible: true };

			it("should call socketApi.updateBoardVisibilityRequest", async () => {
				const { boardStore } = setup();

				await boardStore.updateBoardVisibilityRequest(payload);

				expect(mockedBoardSocketApi.updateBoardVisibilityRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@updateReadersRequest", () => {
			const payload = { boardId: "boardId", readersCanEdit: true };
			it("should call socketApi.updateReaderCanEditRequest", async () => {
				const { boardStore } = setup();

				await boardStore.updateReaderCanEditRequest(payload);

				expect(mockedBoardSocketApi.updateReaderCanEditRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@updateBoardLayoutRequest", () => {
			const payload: UpdateBoardLayoutRequestPayload = {
				boardId: "boardId",
				layout: BoardLayout.COLUMNS,
			};

			it("should call socketApi.updateBoardLayoutRequest", async () => {
				const { boardStore } = setup();

				await boardStore.updateBoardLayoutRequest(payload);

				expect(mockedBoardSocketApi.updateBoardLayoutRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@moveColumnRequest", () => {
			const payload = {
				columnMove: {
					addedIndex: 1,
					removedIndex: 0,
					columnId: "testColumnId",
				},
				targetBoardId: "testBoardId",
				byKeyboard: false,
			};

			it("should call socketApi.moveColumnRequest", async () => {
				const { boardStore } = setup();

				await boardStore.moveColumnRequest(payload);

				expect(mockedBoardSocketApi.moveColumnRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@moveCardRequest", () => {
			it("should call socketApi.moveCardRequest", async () => {
				const { boardStore } = setup();

				const payload = {
					cardId: boardStore.board?.columns[0].cards[0].cardId ?? "cardId",
					oldIndex: 0,
					newIndex: 1,
					fromColumnId: boardStore.board?.columns[0].id ?? "columnId",
					fromColumnIndex: 0,
					toColumnId: boardStore.board?.columns[0].id ?? "columnId",
					toColumnIndex: 0,
					forceNextTick: false,
				};

				await boardStore.moveCardRequest(payload);

				expect(mockedBoardSocketApi.moveCardRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@fetchBoardRequest", () => {
			const payload = { boardId: "boardId" };
			it("should call socketApi.fetchBoardRequest", async () => {
				const { boardStore } = setup();

				await boardStore.fetchBoardRequest(payload);
				expect(mockedBoardSocketApi.fetchBoardRequest).toHaveBeenCalledWith(payload);
			});
		});

		describe("@disconnectSocketRequest", () => {
			it("should call socketApi.disconnectSocketRequest", () => {
				const { boardStore } = setup();

				boardStore.disconnectSocketRequest();

				expect(mockedBoardSocketApi.disconnectSocketRequest).toHaveBeenCalled();
			});
		});

		describe("@reloadBoard", () => {
			it("should not reload board when board value is undefined", async () => {
				const { boardStore } = setup({ createBoard: false });

				await boardStore.reloadBoard();

				expect(mockedBoardSocketApi.fetchBoardRequest).not.toHaveBeenCalled();
			});

			it("should call socketApi.fetchBoardRequest", async () => {
				const { boardStore } = setup();

				await boardStore.reloadBoard();

				expect(mockedBoardSocketApi.fetchBoardRequest).toHaveBeenCalledWith({
					boardId: boardStore.board?.id,
				});
			});
		});

		describe("@deleteBoardRequest", () => {
			it("should call socketApi.deleteBoardRequest", async () => {
				const { boardStore } = setup();

				await boardStore.deleteBoardRequest({ boardId: "boardId" }, "roomId");

				expect(mockedBoardSocketApi.deleteBoardRequest).toHaveBeenCalledWith({
					boardId: "boardId",
				});
			});
		});

		describe("@deleteBoardSuccess", () => {
			it("should redirect to page if 'isOwnAction' is true", async () => {
				const { boardStore } = setup();
				await boardStore.deleteBoardRequest({ boardId: "boardId" }, "roomId");

				boardStore.deleteBoardSuccess({
					boardId: "boardId",
					isOwnAction: true,
				});

				expect(router.replace).toHaveBeenCalledWith({
					name: "room-details",
					params: { id: "roomId" },
				});
			});

			it('should call handleApplicationError if "isOwnAction" is false', async () => {
				const { boardStore } = setup();
				await boardStore.deleteBoardRequest({ boardId: "boardId" }, "roomId");

				boardStore.deleteBoardSuccess({
					boardId: "boardId",
					isOwnAction: false,
				});

				expect(useAppStore().handleApplicationError).toHaveBeenCalledWith(
					HttpStatusCode.NotFound,
					"components.board.error.404"
				);
			});
		});
	});
});
