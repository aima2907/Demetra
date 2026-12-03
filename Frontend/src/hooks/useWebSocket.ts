import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../api';
import { ENV_CONFIG, TIMING_CONFIG } from '../config';
import type { TelemetryPayload, WsConnectionStatus } from '../types/awd';

interface UseWebSocketOptions {
  onMessage: (payload: TelemetryPayload) => void;
  enabled?: boolean;
}

/**
 * Hook tunggal WebSocket dengan auto-reconnect exponential backoff dan indikator status.
 * Saat VITE_USE_MOCK=true, mengalirkan tick simulasi dari mockClient secara konsisten.
 */
export function useWebSocket({ onMessage, enabled = true }: UseWebSocketOptions) {
  const [status, setStatus] = useState<WsConnectionStatus>(
    apiClient.isMock ? 'CONNECTED' : 'CONNECTING'
  );
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!enabled) {
      setStatus('DISCONNECTED');
      return;
    }

    if (apiClient.isMock && apiClient.subscribeMockTick) {
      setStatus('CONNECTED');
      setReconnectAttempt(0);
      const unsubscribe = apiClient.subscribeMockTick((telemetry) => {
        setStatus(telemetry.device_status === 'OFFLINE' ? 'DISCONNECTED' : 'CONNECTED');
        onMessageRef.current(telemetry);
      });
      return unsubscribe;
    }

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;
    let attempts = 0;

    const resolveWsUrl = () => {
      if (ENV_CONFIG.WS_URL) return ENV_CONFIG.WS_URL;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}/ws`;
    };

    const connect = () => {
      if (unmounted) return;
      setStatus('CONNECTING');

      try {
        ws = new WebSocket(resolveWsUrl());

        ws.onopen = () => {
          if (unmounted) return;
          attempts = 0;
          setReconnectAttempt(0);
          setStatus('CONNECTED');
        };

        ws.onmessage = (event) => {
          if (unmounted) return;
          try {
            const data = JSON.parse(event.data) as TelemetryPayload;
            onMessageRef.current(data);
          } catch {
            // Abaikan frame JSON tidak valid
          }
        };

        ws.onerror = () => {
          if (unmounted) return;
          setStatus('DISCONNECTED');
        };

        ws.onclose = () => {
          if (unmounted) return;
          setStatus('DISCONNECTED');
          scheduleReconnect();
        };
      } catch {
        setStatus('DISCONNECTED');
        scheduleReconnect();
      }
    };

    const scheduleReconnect = () => {
      if (unmounted || attempts >= TIMING_CONFIG.WS_MAX_RECONNECT_ATTEMPTS) return;
      attempts += 1;
      setReconnectAttempt(attempts);
      const delay = Math.min(
        TIMING_CONFIG.WS_RECONNECT_BASE_MS * Math.pow(2, attempts - 1),
        TIMING_CONFIG.WS_RECONNECT_MAX_MS
      );
      reconnectTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [enabled]);

  return {
    wsStatus: status,
    isWsConnected: status === 'CONNECTED',
    reconnectAttempt,
  };
}
