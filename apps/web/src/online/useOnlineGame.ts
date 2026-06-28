import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Axial, Status } from "@yavalath/engine";
import type { Seat } from "@yavalath/match";
import { deserializeRoomDto } from "../../convex/matchSerialization";
import type { RedactedMatch, RoomDto, RoomStateDto } from "../../convex/matchSerialization";
import { api } from "../../convex/_generated/api";
import { getGuestId } from "./identity";

export type ConnectionState = "idle" | "loading" | "connected" | "error";

export interface RoomStateSnapshot {
  readonly roomDto: RoomDto | null;
  readonly mySeat: Seat | null;
  readonly connectionState: ConnectionState;
}

export interface RoomSeat {
  readonly roomCode: string;
  readonly seat: Seat;
}

export interface OnlineMoveCommand {
  readonly roomCode: string;
  readonly seat: Seat;
  readonly move: Axial;
  readonly expectedPly: number;
}

export interface OnlineBackend {
  useRoomState(roomCode: string | null): RoomStateSnapshot;
  createRoom(): Promise<RoomSeat>;
  joinRoom(roomCode: string): Promise<RoomSeat>;
  makeMove(command: OnlineMoveCommand): Promise<RoomStateDto>;
  rematch(roomCode: string): Promise<RoomStateDto>;
}

export interface OnlineGame {
  readonly match: RedactedMatch | null;
  readonly mySeat: Seat | null;
  readonly isMyTurn: boolean;
  readonly roomCode: string | null;
  readonly status: Status | "idle";
  readonly connectionState: ConnectionState;
  readonly waitingForOpponent: boolean;
  readonly lastMove?: Axial;
  readonly error: string | null;
  createRoom(): Promise<void>;
  joinRoom(roomCode: string): Promise<void>;
  sendMove(move: Axial): Promise<boolean>;
  rematch(): Promise<void>;
}

function normalizeRoomCode(roomCode: string): string {
  return roomCode.trim().toUpperCase();
}

function errorMessage(error: unknown): string {
  const data = (error as { readonly data?: unknown }).data;
  if (typeof data === "object" && data !== null) {
    const record = data as Record<string, unknown>;
    if (record.kind === "move_error" && typeof record.error === "string") {
      return record.error;
    }
    if (typeof record.kind === "string") return record.kind;
  }
  if (error instanceof Error) return error.message;
  return "online_error";
}

export function useOnlineGame(backend: OnlineBackend): OnlineGame {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const snapshot = backend.useRoomState(roomCode);

  const match = useMemo(
    () => (snapshot.roomDto === null ? null : deserializeRoomDto(snapshot.roomDto)),
    [snapshot.roomDto],
  );
  const mySeat = snapshot.mySeat;
  const lastMove =
    match !== null && match.moves.length > 0
      ? match.moves[match.moves.length - 1]?.move
      : undefined;
  const waitingForOpponent = match !== null && !match.seats.b.occupied;
  const isMyTurn =
    match !== null &&
    mySeat !== null &&
    !waitingForOpponent &&
    match.status.kind === "in_progress" &&
    match.seats[mySeat].player === match.game.toMove;

  const createRoom = useCallback(async () => {
    try {
      setError(null);
      const result = await backend.createRoom();
      setRoomCode(normalizeRoomCode(result.roomCode));
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [backend]);

  const joinRoom = useCallback(
    async (code: string) => {
      try {
        setError(null);
        const normalized = normalizeRoomCode(code);
        const result = await backend.joinRoom(normalized);
        setRoomCode(normalizeRoomCode(result.roomCode));
      } catch (caught) {
        setError(errorMessage(caught));
      }
    },
    [backend],
  );

  const sendMove = useCallback(
    async (move: Axial): Promise<boolean> => {
      if (match === null || mySeat === null || roomCode === null) return false;
      if (!isMyTurn) return false;
      try {
        setError(null);
        await backend.makeMove({
          roomCode,
          seat: mySeat,
          move,
          expectedPly: match.ply,
        });
        return true;
      } catch (caught) {
        setError(errorMessage(caught));
        return false;
      }
    },
    [backend, isMyTurn, match, mySeat, roomCode],
  );

  const rematch = useCallback(async () => {
    if (roomCode === null) return;
    try {
      setError(null);
      await backend.rematch(roomCode);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [backend, roomCode]);

  return {
    match,
    mySeat,
    isMyTurn,
    roomCode,
    status: match?.status ?? "idle",
    connectionState: snapshot.connectionState,
    waitingForOpponent,
    lastMove,
    error,
    createRoom,
    joinRoom,
    sendMove,
    rematch,
  };
}

function useConvexRoomState(roomCode: string | null): RoomStateSnapshot {
  const result = useQuery(
    api.rooms.roomState,
    roomCode === null ? "skip" : { roomCode, guestId: getGuestId() },
  ) as RoomStateDto | null | undefined;
  if (roomCode === null) return { roomDto: null, mySeat: null, connectionState: "idle" };
  if (result === undefined) return { roomDto: null, mySeat: null, connectionState: "loading" };
  if (result === null) return { roomDto: null, mySeat: null, connectionState: "connected" };
  return {
    roomDto: result.roomDto,
    mySeat: result.mySeat,
    connectionState: "connected",
  };
}

export function useConvexOnlineBackend(): OnlineBackend {
  const createRoomMutation = useMutation(api.rooms.createRoom);
  const joinRoomMutation = useMutation(api.rooms.joinRoom);
  const makeMoveMutation = useMutation(api.rooms.makeMove);
  const rematchMutation = useMutation(api.rooms.rematch);

  return useMemo(
    () => ({
      useRoomState: useConvexRoomState,
      createRoom: async () =>
        (await createRoomMutation({ guestId: getGuestId() })) as RoomSeat,
      joinRoom: async (roomCode: string) =>
        (await joinRoomMutation({
          roomCode: normalizeRoomCode(roomCode),
          guestId: getGuestId(),
        })) as RoomSeat,
      makeMove: async (command: OnlineMoveCommand) =>
        (await makeMoveMutation({
          roomCode: command.roomCode,
          guestId: getGuestId(),
          seat: command.seat,
          move: command.move,
          expectedPly: command.expectedPly,
        })) as RoomStateDto,
      rematch: async (roomCode: string) =>
        (await rematchMutation({
          roomCode,
          guestId: getGuestId(),
        })) as RoomStateDto,
    }),
    [createRoomMutation, joinRoomMutation, makeMoveMutation, rematchMutation],
  );
}
