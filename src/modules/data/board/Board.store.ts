import {
	CreateCardRequestPayload,
	CreateCardSuccessPayload,
	CreateColumnRequestPayload,
	CreateColumnSuccessPayload,
	DeleteBoardRequestPayload,
	DeleteBoardSuccessPayload,
	DeleteColumnRequestPayload,
	DeleteColumnSuccessPayload,
	DuplicateColumnSuccessPayload,
	FetchBoardRequestPayload,
	FetchBoardSuccessPayload,
	MoveCardRequestPayload,
	MoveCardSuccessPayload,
	MoveCardToBoardRequestPayload,
	MoveCardToBoardSuccessPayload,
	MoveColumnRequestPayload,
	MoveColumnSuccessPayload,
	UpdateBoardLayoutRequestPayload,
	UpdateBoardLayoutSuccessPayload,
	UpdateBoardTitleRequestPayload,
	UpdateBoardTitleSuccessPayload,
	UpdateBoardVisibilityRequestPayload,
	UpdateBoardVisibilitySuccessPayload,
	UpdateColumnTitleRequestPayload,
	UpdateColumnTitleSuccessPayload,
	UpdateReaderCanEditRequestPayload,
	UpdateReaderCanEditSuccessPayload,
} from "./boardActions/boardActionPayload.types";
import { useBoardSocketApi } from "./boardActions/boardSocketApi.composable";
import { useBoardApi } from "./BoardApi.composable";
import { useBoardFocusHandler } from "./BoardFocusHandler.composable";
import { useCardStore } from "./Card.store";
import { DeleteCardSuccessPayload, DuplicateCardSuccessPayload } from "./cardActions/cardActionPayload.types";
import { useSharedEditMode } from "./edit-mode.composable";
import { Board } from "@/types/board/Board";
import { BACKGROUND_REQUEST_HEADER } from "@/utils/background-request";
import { HttpStatusCode } from "@/types/enum/http-status-code.enum";
import {
	CardResponse,
	CardSkeletonResponse,
	ColumnFullResponse,
	ColumnResponse,
	ContentElementType,
	CopyStatusEnum,
} from "@api-server";
import { notifyError, notifyInfo, notifySuccess, useAppStore, useNotificationStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import { useErrorHandler, useFailedFilesNotifier } from "@util-error-handling";
import { isAxiosError } from "axios";
import { chunk, isEqual } from "lodash-es";
import { defineStore } from "pinia";
import { computed, nextTick, ref } from "vue";
import { useRouter } from "vue-router";

const EDITOR_PERMISSION_REFRESH_INTERVAL = 30000;

// These operations correspond to the server's content editing and board management rules.
const canEditBoard = ({ allowedOperations }: Board) =>
	allowedOperations?.updateElement ||
	allowedOperations?.updateBoardLayout ||
	allowedOperations?.updateReadersCanEditSetting;

type BoardRefreshScope = {
	boardId: string;
	controller: AbortController;
	requestedCards: Set<string>;
	timer?: ReturnType<typeof setTimeout>;
	inFlight: boolean;
	refreshSoon: boolean;
	failures: number;
	reloadCardsOnSocketJoin: boolean;
};

export const useBoardStore = defineStore("boardStore", () => {
	const cardStore = useCardStore();
	const board = ref<Board | undefined>(undefined);
	const isLoading = ref<boolean>(true);
	const { setFocus, forceFocus } = useBoardFocusHandler();
	const roomId = ref<string | undefined>(undefined);

	const socketApi = useBoardSocketApi();
	const isHttpBoard = ref(false);
	const httpConnected = ref(false);
	const isConnected = computed(() => (isHttpBoard.value ? httpConnected.value : socketApi.connected.value));
	let refreshScope: BoardRefreshScope | undefined;
	const pollingEnabled = () => useEnvConfig().value.FEATURE_BOARD_READ_ONLY_POLLING_ENABLED;

	const { setEditModeId } = useSharedEditMode();
	const router = useRouter();

	const { generateErrorText } = useErrorHandler();
	const { notifyFailedFiles } = useFailedFilesNotifier();

	const getLastColumnIndex = () => board.value!.columns.length - 1;

	const getColumnIndex = (columnId: string | undefined): number => {
		if (columnId === undefined) return -1;
		if (board.value === undefined) return -1;

		const columnIndex = board.value.columns.findIndex((c) => c.id === columnId);
		return columnIndex;
	};

	const getColumnId = (columnIndex: number): string | undefined => {
		if (board.value === undefined) return; // shouldn't happen because board presence is checked by callers
		if (columnIndex === undefined) return; // shouldn't happen because columnIndex is always set by type definition
		if (columnIndex < 0) return;
		if (columnIndex > board.value.columns.length - 1) return;

		if (board.value.columns[columnIndex] === undefined) return;

		return board.value.columns[columnIndex].id;
	};

	const getCardLocation = (cardId: string) => {
		if (!board.value) return;

		const columnIndex = board.value.columns.findIndex(
			(column) => column.cards.find((c) => c.cardId === cardId) !== undefined
		);
		if (columnIndex === -1) return undefined;

		const column = board.value.columns[columnIndex];
		const columnId = column.id;
		const cardIndex = column.cards.findIndex((c) => c.cardId === cardId);
		return { columnIndex, columnId, cardIndex };
	};

	const setBoard = (newBoard: Board | undefined) => {
		board.value = newBoard;
	};

	const setLoading = (loading: boolean) => {
		isLoading.value = loading;
	};

	const createCardRequest = (payload: CreateCardRequestPayload) => socketApi.createCardRequest(payload);

	const createCardSuccess = (payload: CreateCardSuccessPayload) => {
		if (!board.value) return;

		const { newCard, position } = payload;

		const columnIndex = board.value.columns.findIndex((column) => column.id === payload.columnId);
		if (columnIndex < 0) return;

		cardStore.createCardSuccess(payload);

		const cards = board.value.columns[columnIndex].cards;
		const insertIndex = position === undefined ? cards.length : Math.min(Math.max(position, 0), cards.length);

		cards.splice(insertIndex, 0, {
			cardId: newCard.id,
			height: 120,
		});
		if (payload.isOwnAction === true) {
			setFocus(newCard.id);
			setEditModeId(newCard.id);
		}
	};

	const createColumnRequest = async (payload: CreateColumnRequestPayload) => {
		socketApi.createColumnRequest(payload);
	};

	const createColumnSuccess = (payload: CreateColumnSuccessPayload) => {
		if (!board.value) return;

		const { newColumn, isOwnAction } = payload;

		board.value.columns.push(newColumn);

		if (isOwnAction === true) {
			setFocus(newColumn.id);
			setEditModeId(newColumn.id);
		}
	};

	const duplicateCardSuccess = (payload: DuplicateCardSuccessPayload) => {
		if (!board.value) return;

		const { cardId, duplicatedCard } = payload;
		const { columnIndex, cardIndex } = getCardLocation(cardId) ?? { columnIndex: 0, cardIndex: 0 };

		board.value?.columns?.[columnIndex]?.cards?.splice(cardIndex + 1, 0, {
			cardId: duplicatedCard.id,
			height: duplicatedCard.height,
		});
	};

	const duplicateColumn = socketApi.duplicateColumnRequest;

	const hasRelevantContentForDuplicationWarning = (column: ColumnFullResponse): boolean =>
		column.cards.some((card) =>
			card.elements.some((element) =>
				[
					ContentElementType.COLLABORATIVE_TEXT_EDITOR,
					ContentElementType.DRAWING,
					ContentElementType.EXTERNAL_TOOL,
				].includes(element.type)
			)
		);

	const duplicateColumnSuccess = (payload: DuplicateColumnSuccessPayload) => {
		if (!board.value) return;

		const { columnId, duplicatedColumn } = payload;
		const columnIndex = getColumnIndex(columnId);
		if (columnIndex < 0) return;

		const duplicatedColumnSkeleton: ColumnResponse = {
			...duplicatedColumn,
			cards: duplicatedColumn.cards.map((card): CardSkeletonResponse => ({
				cardId: card.id,
				height: card.height,
			})),
		};

		board.value.columns?.splice(columnIndex + 1, 0, duplicatedColumnSkeleton);

		if (payload.isOwnAction === true) {
			if (payload.failedFileNames?.length) {
				notifyFailedFiles("components.boardColumn", payload.failedFileNames);
			} else if (payload.status !== CopyStatusEnum.SUCCESS) {
				notifyError(generateErrorText("notDuplicated", "boardColumn"));
			} else {
				notifySuccess("components.board.notifications.success.columnDuplicated");
			}
			if (hasRelevantContentForDuplicationWarning(duplicatedColumn)) {
				notifyInfo("components.board.notifications.info.cardDuplicated");
			}
		}
	};

	const deleteCardSuccess = (payload: DeleteCardSuccessPayload) => {
		if (!board.value) return;
		const cardId = payload.cardId;

		const columnIndex = board.value.columns.findIndex(
			(column) => column.cards.find((c) => c.cardId === cardId) !== undefined
		);

		const { focusedId } = useBoardFocusHandler(cardId);
		if (focusedId?.value === cardId) {
			const previousId = getPreviousCardId(cardId);
			if (!previousId) return;
			forceFocus(previousId);
		}

		if (columnIndex !== -1) {
			const cardIndex = board.value.columns[columnIndex].cards.findIndex((c) => c.cardId === cardId);
			board.value.columns[columnIndex].cards.splice(cardIndex, 1);
		}
	};

	const deleteColumnRequest = async (payload: DeleteColumnRequestPayload) => {
		await socketApi.deleteColumnRequest(payload);
	};

	const deleteColumnSuccess = (payload: DeleteColumnSuccessPayload) => {
		if (!board.value) return;
		const columnId = payload.columnId;

		const { focusedId } = useBoardFocusHandler(columnId);
		if (focusedId?.value === columnId) {
			const previousId = getPreviousColumnId(columnId);
			if (!previousId) return;
			forceFocus(previousId);
		}

		const columnIndex = getColumnIndex(columnId);
		if (columnIndex !== -1) {
			board.value.columns.splice(columnIndex, 1);
		}
	};

	const updateBoardTitleRequest = async (payload: UpdateBoardTitleRequestPayload) => {
		await socketApi.updateBoardTitleRequest(payload);
	};

	const updateBoardTitleSuccess = (payload: UpdateBoardTitleSuccessPayload) => {
		if (!board.value) return;

		board.value.title = payload.newTitle;
	};

	const updateColumnTitleRequest = async (payload: UpdateColumnTitleRequestPayload) => {
		await socketApi.updateColumnTitleRequest(payload);
	};

	const updateColumnTitleSuccess = (payload: UpdateColumnTitleSuccessPayload) => {
		if (!board.value) return;
		const { columnId, newTitle } = payload;
		const columnIndex = getColumnIndex(columnId);
		if (columnIndex !== -1) {
			board.value.columns[columnIndex].title = newTitle;
		}
	};

	const updateBoardVisibilityRequest = async (payload: UpdateBoardVisibilityRequestPayload) => {
		await socketApi.updateBoardVisibilityRequest(payload);
	};

	const updateBoardVisibilitySuccess = (payload: UpdateBoardVisibilitySuccessPayload) => {
		if (!board.value) return;

		board.value.isVisible = payload.isVisible;
	};

	const updateReaderCanEditRequest = async (payload: UpdateReaderCanEditRequestPayload) => {
		await socketApi.updateReaderCanEditRequest(payload);
	};

	const updateReaderCanEditSuccess = (payload: UpdateReaderCanEditSuccessPayload) => {
		if (!board.value) return;

		const { isOwnAction, readersCanEdit } = payload;

		board.value.readersCanEdit = readersCanEdit;
		if (refreshScope) {
			scheduleRefresh(refreshScope, 0);
		} else if (!isOwnAction) {
			socketApi.fetchBoardRequest({ boardId: board.value.id });
		}
	};

	const updateBoardLayoutRequest = async (payload: UpdateBoardLayoutRequestPayload): Promise<void> => {
		await socketApi.updateBoardLayoutRequest(payload);
	};

	const updateBoardLayoutSuccess = (payload: UpdateBoardLayoutSuccessPayload): void => {
		if (!board.value) return;

		board.value.layout = payload.layout;
	};

	const moveColumnRequest = async (payload: MoveColumnRequestPayload) => {
		await socketApi.moveColumnRequest({
			targetBoardId: board.value?.id,
			...payload,
		});
	};

	const moveColumnSuccess = async (payload: MoveColumnSuccessPayload) => {
		if (!board.value) return;
		const { columnMove, byKeyboard } = payload;
		const { addedIndex, removedIndex } = columnMove;
		if (addedIndex < 0 || addedIndex > board.value.columns.length - 1) return;
		if (removedIndex === null || removedIndex === undefined) return;

		const column = board.value.columns.splice(removedIndex, 1)[0];
		/**
		 * refreshes the board to force rerendering in tracked v-for
		 * to maintain focus when moving columns by keyboard
		 */
		if (byKeyboard === true) {
			await nextTick();
		}
		board.value.columns.splice(addedIndex, 0, column);
	};

	const moveCardToNewColumn = async (cardId: string) => {
		const cardLocation = getCardLocation(cardId);
		if (cardLocation?.columnId === undefined) return;

		const { columnIndex: fromColumnIndex, columnId: fromColumnId, cardIndex: oldIndex } = cardLocation;

		await socketApi.moveCardRequest({
			cardId,
			fromColumnId,
			fromColumnIndex,
			oldIndex,
			newIndex: 0,
		});
	};

	const moveCardRequest = async (payload: MoveCardRequestPayload) => {
		await socketApi.moveCardRequest(payload);
	};

	const moveCardSuccess = async (payload: MoveCardSuccessPayload) => {
		if (!board.value) return;

		const { cardId, newIndex, oldIndex, forceNextTick, fromColumnIndex, toColumnIndex, toColumnId } = payload;

		let toColumn: ColumnResponse | undefined = board.value.columns[toColumnIndex];
		if (toColumn === undefined) {
			toColumn = board.value.columns.find((column) => column.id === toColumnId);
			if (toColumn === undefined) {
				return;
			}
		}

		const doesCardExist = board.value.columns[fromColumnIndex].cards.some((card) => card.cardId === cardId);
		if (!doesCardExist) {
			return;
		}

		const item = board.value.columns[fromColumnIndex].cards.splice(oldIndex, 1)[0];

		/**
		 * refreshes the board to force rerendering in tracked v-for
		 * to maintain focus when moving columns by keyboard
		 */
		if (forceNextTick === true) {
			await nextTick();
		}

		toColumn.cards.splice(newIndex, 0, item);
	};

	const moveCardToBoardRequest = async (payload: MoveCardToBoardRequestPayload) => {
		await socketApi.moveCardToBoardRequest(payload);
	};

	const moveCardToBoardSuccess = async (payload: MoveCardToBoardSuccessPayload) => {
		if (!board.value) return;
		const sourceColumn = board.value.columns.find((c) => c.id === payload.fromColumn.id);
		const targetColumn = board.value.columns.find((c) => c.id === payload.toColumn.id);

		if (sourceColumn) {
			const cardIndex = sourceColumn.cards.findIndex((c) => c.cardId === payload.card.cardId);
			sourceColumn.cards.splice(cardIndex, 1);
		}

		if (targetColumn) {
			targetColumn.cards.push(payload.card);
		}

		if (payload.toColumn && payload.toBoard && payload.isOwnAction) {
			useNotificationStore().notify({
				status: "success",
				text: "components.molecules.move.card.message.success",
				link: {
					to: `/boards/${payload.toBoard.id}`,
					text: payload.toBoard.title,
				},
				replace: {
					column: payload.toColumn.title,
				},
				duration: 10000,
			});
		}
	};

	const stopRefresh = () => {
		if (refreshScope) {
			clearTimeout(refreshScope.timer);
			refreshScope.controller.abort();
			refreshScope = undefined;
			document.removeEventListener("visibilitychange", onVisibilityChange);
			cardStore.disconnectSocketRequest();
		}
		isHttpBoard.value = false;
		httpConnected.value = false;
	};

	const disconnectSocketRequest = () => {
		stopRefresh();
		socketApi.disconnectSocketRequest();
	};

	const cancelSocketReconnection = () => {
		stopRefresh();
		socketApi.cancelSocketReconnection();
	};

	const scheduleRefresh = (scope: BoardRefreshScope, delay: number) => {
		if (refreshScope !== scope || (isHttpBoard.value && document.visibilityState === "hidden")) return;
		if (scope.inFlight) {
			scope.refreshSoon = true;
			return;
		}

		clearTimeout(scope.timer);
		scope.timer = setTimeout(() => refreshBoard(scope), delay);
	};

	const onVisibilityChange = () => {
		if (!refreshScope) return;
		if (document.visibilityState === "visible") {
			scheduleRefresh(refreshScope, 0);
		} else if (isHttpBoard.value) {
			clearTimeout(refreshScope.timer);
		}
	};

	const requestPolledCards = (cardIds: string[]) => {
		if (!refreshScope || !isHttpBoard.value) return;
		const scope = refreshScope;
		const newIds = cardIds.filter((id) => !scope.requestedCards.has(id));
		if (newIds.length === 0) return;
		newIds.forEach((id) => scope.requestedCards.add(id));
		scheduleRefresh(scope, 30);
	};

	const enterPolling = (snapshot: Board) => {
		if (!isHttpBoard.value) {
			isHttpBoard.value = true;
			setEditModeId(undefined);
			cardStore.disconnectSocketRequest();
			socketApi.disconnectSocketRequest();
		}
		if (!isEqual(board.value, snapshot)) setBoard(snapshot);
		setLoading(false);
	};

	const refreshCards = async (scope: BoardRefreshScope, snapshot: Board) => {
		const currentIds = new Set(snapshot.columns.flatMap((column) => column.cards.map((card) => card.cardId)));
		const requestedIds = new Set([...scope.requestedCards, ...Object.keys(cardStore.cards)]);
		const cardIds = [...requestedIds].filter((id) => currentIds.has(id));
		for (const id of requestedIds) {
			if (!currentIds.has(id)) {
				scope.requestedCards.delete(id);
				delete cardStore.cards[id];
			}
		}

		const cards: CardResponse[] = [];
		for (const ids of chunk(cardIds, 50)) {
			const batch = await useBoardApi().fetchCardsSnapshot(ids, {
				signal: scope.controller.signal,
				timeout: 10000,
				headers: { [BACKGROUND_REQUEST_HEADER]: "true" },
			});
			if (refreshScope !== scope || !isHttpBoard.value) return;
			cards.push(...batch);
		}

		const receivedIds = new Set(cards.map((card) => card.id));
		for (const id of requestedIds) {
			if (!receivedIds.has(id)) delete cardStore.cards[id];
		}
		cardStore.fetchCardSuccess({
			cards: cards.filter((card) => !isEqual(cardStore.cards[card.id], card)),
			isOwnAction: false,
		});
	};

	const applyBoardSnapshot = async (scope: BoardRefreshScope, snapshot: Board) => {
		if (!canEditBoard(snapshot)) {
			enterPolling(snapshot);
			await refreshCards(scope, snapshot);
			if (refreshScope === scope) httpConnected.value = true;
			return;
		}
		if (isHttpBoard.value) {
			isHttpBoard.value = false;
			scope.reloadCardsOnSocketJoin = true;
			socketApi.fetchBoardRequest({ boardId: scope.boardId });
		} else if (board.value?.id === scope.boardId) {
			board.value.allowedOperations = snapshot.allowedOperations;
		}
	};

	const refreshBoard = async (scope: BoardRefreshScope, initialRequest = false) => {
		if (refreshScope !== scope || scope.inFlight) return;
		scope.inFlight = true;
		scope.refreshSoon = false;
		try {
			const snapshot = await useBoardApi().fetchBoardSnapshot(scope.boardId, {
				signal: scope.controller.signal,
				timeout: 10000,
				headers: initialRequest ? undefined : { [BACKGROUND_REQUEST_HEADER]: "true" },
			});
			if (refreshScope !== scope) return;

			await applyBoardSnapshot(scope, snapshot);
			scope.failures = 0;
		} catch (error) {
			if (refreshScope !== scope) return;
			const status = isAxiosError(error) ? error.response?.status : undefined;
			if (
				status === HttpStatusCode.Unauthorized ||
				status === HttpStatusCode.Forbidden ||
				status === HttpStatusCode.NotFound
			) {
				disconnectSocketRequest();
				setBoard(undefined);
				cardStore.resetState();
				setEditModeId(undefined);
				setLoading(false);
				useAppStore().handleApplicationError(status);
				return;
			}
			httpConnected.value = false;
			scope.failures++;
		} finally {
			scope.inFlight = false;
			const interval = isHttpBoard.value
				? Math.max(5000, useEnvConfig().value.BOARD_READER_REFRESH_INTERVAL_MS)
				: EDITOR_PERMISSION_REFRESH_INTERVAL;
			const delay = Math.min(interval * 2 ** scope.failures, Math.max(interval, 60000));
			scheduleRefresh(scope, scope.refreshSoon && scope.failures === 0 ? 30 : delay + Math.random() * 500);
		}
	};

	const fetchBoardRequest = async (payload: FetchBoardRequestPayload) => {
		if (!pollingEnabled()) {
			await socketApi.fetchBoardRequest(payload);
			return;
		}
		if (refreshScope?.boardId === payload.boardId) {
			scheduleRefresh(refreshScope, 0);
			return;
		}

		disconnectSocketRequest();
		setBoard(undefined);
		cardStore.resetState();
		setEditModeId(undefined);
		setLoading(true);
		isHttpBoard.value = true;
		const scope: BoardRefreshScope = {
			boardId: payload.boardId,
			controller: new AbortController(),
			requestedCards: new Set(),
			inFlight: false,
			refreshSoon: false,
			failures: 0,
			reloadCardsOnSocketJoin: false,
		};
		refreshScope = scope;
		document.addEventListener("visibilitychange", onVisibilityChange);
		await refreshBoard(scope, true);
	};

	const reloadCardsAfterSocketJoin = (scope: BoardRefreshScope, payload: FetchBoardSuccessPayload) => {
		scope.reloadCardsOnSocketJoin = false;
		const ids = payload.columns.flatMap((column) => column.cards.map((card) => card.cardId));
		const loadedIds = ids.filter((id) => scope.requestedCards.has(id) || cardStore.cards[id]);
		const currentIds = new Set(ids);
		for (const id of Object.keys(cardStore.cards)) {
			if (!currentIds.has(id)) delete cardStore.cards[id];
		}
		if (loadedIds.length) cardStore.fetchCardRequest({ cardIds: loadedIds });
	};

	const fetchBoardSuccess = (payload: FetchBoardSuccessPayload) => {
		if (refreshScope) {
			if (payload.id !== refreshScope.boardId || isHttpBoard.value) return;
			if (!canEditBoard(payload)) {
				enterPolling(payload);
				scheduleRefresh(refreshScope, 0);
				return;
			}
			if (refreshScope.reloadCardsOnSocketJoin) {
				reloadCardsAfterSocketJoin(refreshScope, payload);
			}
		}
		setBoard(payload);
		setLoading(false);
	};

	const deleteBoardRequest = async (payload: DeleteBoardRequestPayload, paramRoomId: string | undefined) => {
		if (paramRoomId) roomId.value = paramRoomId;
		await socketApi.deleteBoardRequest(payload);
	};

	const deleteBoardSuccess = (payload: DeleteBoardSuccessPayload) => {
		if (payload.isOwnAction === true) {
			router.replace({
				name: "room-details",
				params: { id: roomId.value },
			});
			return;
		}
		useAppStore().handleApplicationError(HttpStatusCode.NotFound, "components.board.error.404");
	};

	const reloadBoard = async () => {
		if (!board.value) return;

		if (refreshScope && isHttpBoard.value) {
			scheduleRefresh(refreshScope, 0);
		} else {
			await socketApi.fetchBoardRequest({ boardId: board.value.id });
		}
	};

	const getPreviousCardId = (cardId: string): string | undefined => {
		if (!board.value) return;

		const cardLocation = getCardLocation(cardId);
		if (!cardLocation) return undefined;
		const { columnIndex, columnId, cardIndex } = cardLocation;

		return cardIndex <= 0 ? columnId : board.value.columns[columnIndex].cards[cardIndex - 1].cardId;
	};

	const getPreviousColumnId = (columnId: string): string | undefined => {
		if (!board.value) return;
		const columnIndex = getColumnIndex(columnId);

		return columnIndex <= 0 ? board.value.id : board.value.columns[columnIndex - 1].id;
	};

	const getFeatures = computed(() => {
		if (!board.value) return [];

		return board.value.features;
	});

	return {
		board,
		cancelSocketReconnection,
		isLoading,
		isConnected,
		isHttpBoard,
		requestPolledCards,
		getCardLocation,
		getColumnIndex,
		getColumnId,
		getFeatures,
		getLastColumnIndex,
		setBoard,
		setLoading,
		createCardRequest,
		createCardSuccess,
		createColumnRequest,
		createColumnSuccess,
		deleteBoardRequest,
		deleteBoardSuccess,
		duplicateCardSuccess,
		deleteCardSuccess,
		duplicateColumn,
		duplicateColumnSuccess,
		deleteColumnRequest,
		deleteColumnSuccess,
		disconnectSocketRequest,
		moveCardToNewColumn,
		moveCardRequest,
		moveCardSuccess,
		moveCardToBoardRequest,
		moveCardToBoardSuccess,
		moveColumnRequest,
		moveColumnSuccess,
		updateColumnTitleRequest,
		updateColumnTitleSuccess,
		updateBoardTitleRequest,
		updateBoardTitleSuccess,
		updateBoardVisibilityRequest,
		updateBoardVisibilitySuccess,
		updateBoardLayoutRequest,
		updateBoardLayoutSuccess,
		updateReaderCanEditSuccess,
		updateReaderCanEditRequest,
		fetchBoardRequest,
		fetchBoardSuccess,
		reloadBoard,
	};
});
