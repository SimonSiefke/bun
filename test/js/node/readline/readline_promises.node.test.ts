import { createTest } from "node-harness";
import { EventEmitter, getEventListeners } from "node:events";
import readlinePromises from "node:readline/promises";
import { PassThrough } from "node:stream";
const { describe, it, expect, createDoneDotAll, createCallCheckCtx, assert } = createTest(import.meta.path);

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

class FakeInput extends EventEmitter {
  output = "";
  resume() {}
  pause() {}
  write(data: any) {
    this.output += data;
  }
  end() {}
  reset() {
    this.output = "";
  }
}

// ----------------------------------------------------------------------------
// Tests
// ----------------------------------------------------------------------------

describe("readline/promises.createInterface()", () => {
  it("should throw an error when failed completion", done => {
    const createDone = createDoneDotAll(done);
    const { mustCall, mustNotCall } = createCallCheckCtx(createDone());

    const fi = new FakeInput();
    // @ts-ignore
    const rli = new readlinePromises.Interface({
      input: fi,
      output: fi,
      terminal: true,
      completer: mustCall(() => Promise.reject(new Error("message"))),
    });

    rli.on("line", mustNotCall());
    fi.emit("data", "\t");
    queueMicrotask(() => {
      expect(fi.output).toMatch(/^Tab completion error/);
      rli.close();
      done();
    });
  });

  it("should support Symbol.dispose for using statements", () => {
    const fi: any = new FakeInput();
    let closed = false;

    {
      using rl = readlinePromises.createInterface({
        input: fi,
        output: fi,
      });

      rl.on("close", () => {
        closed = true;
      });

      // Verify the interface has the Symbol.dispose method
      assert.strictEqual(typeof rl[Symbol.dispose], "function");
      assert.strictEqual(!closed, true);
    }

    // After exiting the using block, the interface should be closed
    assert.strictEqual(closed, true);
  });

  it("should support Symbol.dispose as alias for close()", () => {
    const fi: any = new FakeInput();
    let closed = false;

    const rl = readlinePromises.createInterface({
      input: fi,
      output: fi,
    });

    rl.on("close", () => {
      closed = true;
    });

    // Verify Symbol.dispose exists and works the same as close()
    assert.strictEqual(typeof rl[Symbol.dispose], "function");
    assert.strictEqual(!closed, true);

    rl[Symbol.dispose]();

    assert.strictEqual(closed, true);
    assert.strictEqual((rl as any).closed, true);
  });
});

describe("question() of readline/promises with a signal", () => {
  it("removes the abort listener when it is cancelled with Ctrl+C or asked after close()", async () => {
    const { signal } = new AbortController();
    const input = new PassThrough();
    const rl = readlinePromises.createInterface({
      input,
      output: new PassThrough(),
      terminal: true,
    });
    const question = rl.question("name?", { signal });
    expect(getEventListeners(signal, "abort")).toHaveLength(1);
    input.write("\x03");
    await expect(question).rejects.toThrow(expect.objectContaining({ name: "AbortError" }));
    expect(getEventListeners(signal, "abort")).toHaveLength(0);

    await expect(rl.question("name?", { signal })).rejects.toThrow(
      expect.objectContaining({ code: "ERR_USE_AFTER_CLOSE" }),
    );
    expect(getEventListeners(signal, "abort")).toHaveLength(0);
  });
});
