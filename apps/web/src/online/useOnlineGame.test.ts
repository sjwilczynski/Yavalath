// @vitest-environment jsdom
import { useSyncExternalStore } from "react";
import { renderHook, act, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { applyMoveCommand, createMatch } from "@yavalath/match";
import type { Match, Seat } from "@yavalath/match";
import { serializeMatch } from "../../convex/matchSerialization";
import type { RoomDto, RoomStateDto } from "../../convex/matchSerialization";
import { useOnlineGame } from "./useOnlineGame";
import type { OnlineBackend, RoomStateSnapshot } from "./useOnlineGame";

const ROOM_CODE = "ABC23";
const OPEN_SEAT = "__open__";

function makeMatch(seatB = "user:b"): Match {
  return createMatch({
    id: "match-1",
    roomCode: ROOM_CODE,
    seatA: "user:a",
    seatB,
    now: 1,
  });
}

function roomDto(match: Match): RoomDto {
  const serialized = serializeMatch(match);
  return {
    ...serialized,
    seats: {
      a: {
        seat: "a",
        player: serialized.seats.a.player,
        occupied: serialized.seats.a.userId !== OPEN_SEAT,
      },
      b: {
        seat: "b",
        player: serialized.seats.b.player,
        occupied: serialized.seats.b.userId !== OPEN_SEAT,
      },
    },
  };
}

function roomStateDto(match: Match, mySeat: Seat): RoomStateDto {
  return { roomDto: roomDto(match), mySeat };
}

interface StubBackend extends OnlineBackend {
  readonly createRoom: ReturnType<typeof vi.fn>;
  readonly joinRoom: ReturnType<typeof vi.fn>;
  readonly makeMove: ReturnType<typeof vi.fn>;
  readonly rematch: ReturnType<typeof vi.fn>;
  emit(
    roomDto: RoomDto | null,
    mySeat: Seat | null,
    connectionState?: RoomStateSnapshot["connectionState"],
  ): void;
  snapshot(): RoomStateSnapshot;
}

function createStubBackend(): StubBackend {
  let snapshot: RoomStateSnapshot = {
    roomDto: null,
    mySeat: null,
    connectionState: "idle",
  };
  const listeners = new Set<() => void>();

  function emit(
    roomDto: RoomDto | null,
    mySeat: Seat | null,
    connectionState: RoomStateSnapshot["connectionState"] = "connected",
  ) {
    snapshot = { roomDto, mySeat, connectionState };
    for (const listener of listeners) listener();
  }

  function readSnapshot(): RoomStateSnapshot {
    return snapshot;
  }

  function useRoomState(): RoomStateSnapshot {
    return useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => snapshot,
      () => snapshot,
    );
  }

  const createRoom = vi.fn(async () => {
    emit(roomDto(makeMatch(OPEN_SEAT)), "a");
    return { roomCode: ROOM_CODE, seat: "a" as Seat };
  });
  const joinRoom = vi.fn(async () => {
    emit(roomDto(makeMatch()), "b");
    return { roomCode: ROOM_CODE, seat: "b" as Seat };
  });
  const makeMove = vi.fn(async () => roomStateDto(makeMatch(), "a"));
  const rematch = vi.fn(async () => roomStateDto(makeMatch(), "a"));

  return { useRoomState, createRoom, joinRoom, makeMove, rematch, emit, snapshot: readSnapshot };
}

describe("useOnlineGame", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("createRoom stores my seat and waits for the opponent", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));

    await act(async () => {
      await result.current.createRoom();
    });

    expect(result.current.roomCode).toBe(ROOM_CODE);
    expect(result.current.mySeat).toBe("a");
    expect(result.current.waitingForOpponent).toBe(true);
    expect(result.current.isMyTurn).toBe(false);
  });

  it("joinRoom sets my seat and derives turns from the server match", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));

    await act(async () => {
      await result.current.joinRoom(ROOM_CODE);
    });

    expect(result.current.roomCode).toBe(ROOM_CODE);
    expect(result.current.mySeat).toBe("b");
    expect(result.current.waitingForOpponent).toBe(false);
    expect(result.current.isMyTurn).toBe(false);
  });

  it("sendMove calls the backend with my seat and the current expectedPly", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));

    await act(async () => {
      await result.current.createRoom();
      backend.emit(roomDto(makeMatch()), "a");
    });

    await act(async () => {
      await result.current.sendMove({ q: 0, r: 0 });
    });

    expect(backend.makeMove).toHaveBeenCalledWith({
      roomCode: ROOM_CODE,
      seat: "a",
      move: { q: 0, r: 0 },
      expectedPly: 0,
    });
  });

  it("sendMove is a no-op when it is not my turn", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));

    await act(async () => {
      await result.current.joinRoom(ROOM_CODE);
    });

    await act(async () => {
      await result.current.sendMove({ q: 0, r: 0 });
    });

    expect(backend.makeMove).not.toHaveBeenCalled();
  });

  it("renders from emitted server state without applying moves locally", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));

    await act(async () => {
      await result.current.createRoom();
      backend.emit(roomDto(makeMatch()), "a");
    });

    await act(async () => {
      await result.current.sendMove({ q: 0, r: 0 });
    });

    expect(result.current.match?.ply).toBe(0);
    const applied = applyMoveCommand(
      makeMatch(),
      { seat: "a", move: { q: 0, r: 0 }, expectedPly: 0 },
      2,
    );
    if (!applied.ok) throw new Error(applied.error);

    await act(async () => {
      backend.emit(roomDto(applied.value), "a");
      backend.emit(roomDto(applied.value), "a");
    });

    await waitFor(() => {
      expect(result.current.match?.ply).toBe(1);
    });
    expect(result.current.match?.game.history).toHaveLength(1);
    expect(result.current.lastMove).toEqual({ q: 0, r: 0 });
  });

  it("surfaces move_error failures without throwing through React", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));
    backend.makeMove.mockRejectedValueOnce({
      data: { kind: "move_error", error: "out_of_turn" },
    });

    await act(async () => {
      await result.current.createRoom();
      backend.emit(roomDto(makeMatch()), "a");
    });

    await act(async () => {
      await result.current.sendMove({ q: 0, r: 0 });
    });

    expect(result.current.error).toBe("out_of_turn");
  });

  it("consumes room snapshots without user or guest identifiers", async () => {
    const backend = createStubBackend();
    const { result } = renderHook(() => useOnlineGame(backend));

    await act(async () => {
      await result.current.createRoom();
    });

    const consumedSnapshot = JSON.stringify(backend.snapshot());
    expect(consumedSnapshot).not.toContain("user:a");
    expect(consumedSnapshot).not.toContain("user:b");
    expect(consumedSnapshot).not.toContain("userId");
    expect(result.current.mySeat).toBe("a");
  });
});
