import { useCallback, useEffect, useRef, useState } from "react";

import { tokenStore } from "../../lib/token";
import type { RoomMember, RoomTimer } from "../../types/api";

interface SocketState {
  connected: boolean;
  members: RoomMember[];
  timer: RoomTimer | null;
  error: string | null;
}

export function useRoomSocket(roomId: number, enabled: boolean) {
  const [connected, setConnected] = useState(false);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [timer, setTimer] = useState<RoomTimer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let disposed = false;
    let retry = 0;
    let reconnectHandle: number | undefined;

    const connect = () => {
      const token = tokenStore.get();
      if (!token || disposed) {
        return;
      }
      const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
      const socket = new WebSocket(
        `${scheme}//${window.location.host}/api/v1/ws/rooms/${roomId}`,
        ["studyspace.v1", token],
      );
      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        retry = 0;
        setConnected(true);
      };

      socket.onmessage = (event) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
        if (message.type === "snapshot") {
          setMembers((message.members as RoomMember[]) ?? []);
          setTimer((message.timer as RoomTimer) ?? null);
        } else if (message.type === "members") {
          setMembers((message.members as RoomMember[]) ?? []);
        } else if (message.type === "timer") {
          setTimer((message.timer as RoomTimer) ?? null);
        } else if (message.type === "error") {
          setError(String(message.message ?? "Ошибка"));
          window.setTimeout(() => setError(null), 4000);
        }
      };

      socket.onclose = (event) => {
        if (disposed) return;
        setConnected(false);
        if (event.code === 4401 || event.code === 4403) {
          return;
        }
        const delay = Math.min(1000 * 2 ** retry, 10000);
        retry += 1;
        reconnectHandle = window.setTimeout(connect, delay);
      };
    };

    connect();
    const pingHandle = window.setInterval(() => {
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "ping" }));
      }
    }, 25000);

    return () => {
      disposed = true;
      window.clearTimeout(reconnectHandle);
      window.clearInterval(pingHandle);
      socketRef.current?.close();
      socketRef.current = null;
      setConnected(false);
    };
  }, [roomId, enabled]);

  const send = useCallback((message: Record<string, unknown>): boolean => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  const state: SocketState = { connected, members, timer, error };
  return { ...state, send };
}
