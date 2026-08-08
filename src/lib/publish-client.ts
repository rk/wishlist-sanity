import {
  createPublishDialogState,
  streamPublish,
  type PublishDialogState,
} from "$lib/publish-stream";

export function startPublishStream(
  onStateChange: (state: PublishDialogState | null) => void,
): AbortController {
  const abort = new AbortController();
  let state = createPublishDialogState();
  onStateChange(state);

  streamPublish(
    {
      onLine: (line) => {
        state = {
          ...state,
          lines: [...state.lines, line],
        };
        onStateChange(state);
      },
      onDone: (done) => {
        state = {
          ...state,
          running: false,
          ok: done.ok,
          summary: done.summary,
        };
        onStateChange(state);
      },
    },
    abort.signal,
  ).catch((error) => {
    if (abort.signal.aborted) return;

    const message = error instanceof Error ? error.message : "Publish failed.";
    state = {
      ...state,
      running: false,
      ok: false,
      summary: message,
      lines: state.lines.length
        ? [...state.lines, `ERROR: ${message}`]
        : [`ERROR: ${message}`],
    };
    onStateChange(state);
  });

  return abort;
}
