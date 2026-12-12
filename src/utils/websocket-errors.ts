/** Whether the Home Assistant websocket client lost the connection before giving a result. */
export function connectionLost(error: unknown): boolean {
  // The client uses numeric ERR_CONNECTION_LOST for transport failures, unlike server results.
  return (
    error === 3 ||
    (error as { code?: unknown } | null)?.code === 3 ||
    (error as { error?: { code?: unknown } } | null)?.error?.code === 3
  );
}
