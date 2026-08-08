export type PublishStreamDone = {
  type: "done";
  ok: boolean;
  summary: string;
  itemCount: number;
  uploadedFiles: number;
};

export type PublishStreamEvent =
  | { type: "log"; line: string }
  | PublishStreamDone;

export interface PublishDialogState {
  running: boolean;
  ok: boolean | null;
  summary: string;
  lines: string[];
}

export function createPublishDialogState(): PublishDialogState {
  return {
    running: true,
    ok: null,
    summary: "Starting publish…",
    lines: [],
  };
}

export async function streamPublish(
  handlers: {
    onLine: (line: string) => void;
    onDone: (done: PublishStreamDone) => void;
  },
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/publish", {
    method: "POST",
    signal,
  });

  if (!response.ok) {
    throw new Error(`Publish request failed (${response.status})`);
  }

  if (!response.body) {
    throw new Error("Publish response had no body");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let newlineIndex = buffer.indexOf("\n");
    while (newlineIndex !== -1) {
      const raw = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      if (raw) {
        const event = JSON.parse(raw) as PublishStreamEvent;
        if (event.type === "log") {
          handlers.onLine(event.line);
        } else if (event.type === "done") {
          handlers.onDone(event);
        }
      }

      newlineIndex = buffer.indexOf("\n");
    }
  }

  const trailing = buffer.trim();
  if (trailing) {
    const event = JSON.parse(trailing) as PublishStreamEvent;
    if (event.type === "log") {
      handlers.onLine(event.line);
    } else if (event.type === "done") {
      handlers.onDone(event);
    }
  }
}
