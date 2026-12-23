const { validateAbortSignal } = require("internal/validators");

const kRemoveAbortListener = Symbol("kRemoveAbortListener");

let addAbortListener: typeof import("internal/abort_listener").default.addAbortListener | undefined;

// listen({ signal }) for net.Server and http.Server: Node's addServerAbortSignalOption in lib/net.js.
function addServerAbortSignalOption(
  self: $Node.EventEmitter & { close(): unknown },
  options: { signal?: AbortSignal } | null | undefined,
) {
  if (options?.signal === undefined) {
    return;
  }
  validateAbortSignal(options.signal, "options.signal");
  const { signal } = options;
  const onAborted = () => {
    self.close();
  };
  if (signal.aborted) {
    process.nextTick(onAborted);
  } else {
    addAbortListener ??= require("internal/abort_listener").addAbortListener;
    const disposable = addAbortListener(signal, onAborted);
    const remove = () => {
      self.removeListener("close", remove);
      disposable[Symbol.dispose]();
      if (self[kRemoveAbortListener] === remove) self[kRemoveAbortListener] = undefined;
    };
    self[kRemoveAbortListener] = remove;
    self.once("close", remove);
  }
}

// For a listen() that failed: the server never opened, so it emits no 'close' that would remove the listener.
function removeServerAbortSignalListener(self) {
  if (!self.listening) self[kRemoveAbortListener]?.();
}

export default {
  addServerAbortSignalOption,
  removeServerAbortSignalListener,
};
