import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../api';
import { ENV_CONFIG, TIMING_CONFIG } from '../config';
import type { TelemetryPayload, WsConnectionStatus } from '../types/awd';

interface WsTypedMessage {
  type?: 'telemetry' | 'device' | 'weather';
  data?: unknown;
}

interface UseWebSocketOptions {
  onMessage: (payload: TelemetryPayload) => void;
  onDeviceStatus?: (online: boolean) => void;
  onWeatherUpdate?: (data: Record<string, unknown>) => void;
  onReconnect?: () => void;
  enabled?: boolean;
}

/**
 * Hook tunggal WebSocket dengan auto-reconnect exponential backoff dan indikator status.
 * Mendukung frame bertipe PRD §7 ({ type: 'telemetry' | 'device' | 'weather', data })
 * maupun payload TelemetryPayload langsung, serta memicu onReconnect saat pulih.
 */
export function useWebSocket({
  onMessage,
  onDeviceStatus,
  onWeatherUpdate,
  onReconnect,
  enabled = true,
}: UseWebSocketOptions) {
  const [status, setStatus] = useState<WsConnectionStatus>(
    apiClient.isMock ? 'CONNECTED' : 'CONNECTING'
  );
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;
  const onDeviceStatusRef = useRef(onDeviceStatus);
  onDeviceStatusRef.current = onDeviceStatus;
  const onWeatherUpdateRef = useRef(onWeatherUpdate);
  onWeatherUpdateRef.current = onWeatherUpdate;
  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;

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
    let hasConnectedOnce = false;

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
          const isReconnecting = hasConnectedOnce;
          hasConnectedOnce = true;
          attempts = 0;
          setReconnectAttempt(0);
          setStatus('CONNECTED');
          if (isReconnecting && onReconnectRef.current) {
            onReconnectRef.current();
          }
        };

        ws.onmessage = (event) => {
          if (unmounted) return;
          try {
            const parsed = JSON.parse(event.data) as WsTypedMessage & TelemetryPayload;
            if (parsed && typeof parsed === 'object' && 'type' in parsed && 'data' in parsed) {
              if (parsed.type === 'telemetry' && parsed.data) {
                onMessageRef.current(parsed.data as TelemetryPayload);
              } else if (parsed.type === 'device' && parsed.data && onDeviceStatusRef.current) {
                const d = parsed.data as { online?: boolean };
                onDeviceStatusRef.current(Boolean(d.online));
              } else if (parsed.type === 'weather' && parsed.data && onWeatherUpdateRef.current) {
                onWeatherUpdateRef.current(parsed.data as Record<string, unknown>);
              }
              return;
            }
            onMessageRef.current(parsed as TelemetryPayload);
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
