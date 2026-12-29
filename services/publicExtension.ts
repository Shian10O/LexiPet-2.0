const WEB = "lexipet-public-web-v2",
  EXT = "lexipet-public-extension-v2";
type Peer = {
  extensionId: string;
  version: string;
  origin: string;
  protocol: 2;
};
let peer: Peer | undefined, discovering: Promise<Peer> | undefined;
function discover(timeout: number): Promise<Peer> {
  if (peer) return Promise.resolve(peer);
  if (discovering) return discovering;
  discovering = new Promise<Peer>((resolve, reject) => {
    const id = crypto.randomUUID(),
      peers = new Map<string, Peer>();
    let settle: any;
    const finish = () => {
      clearTimeout(timer);
      clearTimeout(settle);
      window.removeEventListener("message", receive);
    };
    const choose = () => {
      finish();
      if (peers.size === 1) {
        peer = [...peers.values()][0];
        resolve(peer);
      } else
        reject(
          Error(
            "Multiple public extensions responded. Enable only the public extension you want to connect.",
          ),
        );
    };
    const receive = (e: MessageEvent) => {
      const m = e.data,
        p = m?.peer;
      if (
        e.source !== window ||
        e.origin !== location.origin ||
        m?.source !== EXT ||
        m.id !== id ||
        m.protocol !== 2 ||
        !m.ok ||
        !p?.extensionId ||
        p.origin !== location.origin ||
        p.protocol !== 2
      )
        return;
      peers.set(p.extensionId, p);
      if (!settle) settle = setTimeout(choose, 150);
    };
    const timer = setTimeout(() => {
      finish();
      reject(
        Error(
          "Update the public extension and reload this page. An old connection is not accepted.",
        ),
      );
    }, timeout);
    window.addEventListener("message", receive);
    window.postMessage(
      { source: WEB, protocol: 2, id, action: "hello" },
      location.origin,
    );
  }).finally(() => {
    discovering = undefined;
  });
  return discovering;
}
export async function publicExtensionRequest<T>(
  action: string,
  payload?: unknown,
  timeout = 2500,
): Promise<T> {
  const selected = await discover(timeout);
  return new Promise<T>((resolve, reject) => {
    const id = crypto.randomUUID();
    const finish = () => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
    };
    const receive = (e: MessageEvent) => {
      const m = e.data;
      if (
        e.source !== window ||
        e.origin !== location.origin ||
        m?.source !== EXT ||
        m.protocol !== 2 ||
        m.id !== id ||
        m.peer?.extensionId !== selected.extensionId
      )
        return;
      finish();
      if (m.ok)
        resolve({
          ...m.data,
          extensionId: selected.extensionId,
          version: selected.version,
          origin: selected.origin,
        } as T);
      else {
        peer = undefined;
        reject(Error(m.error || "The extension did not respond."));
      }
    };
    const timer = setTimeout(() => {
      finish();
      peer = undefined;
      reject(Error("Reload the public extension and this page to reconnect."));
    }, timeout);
    window.addEventListener("message", receive);
    window.postMessage(
      {
        source: WEB,
        protocol: 2,
        extensionId: selected.extensionId,
        id,
        action,
        payload,
      },
      location.origin,
    );
  });
}

/** Old web collections may reference a capture no longer held by this extension. */
export async function publicExtensionHasCapture(id: string): Promise<boolean> {
  const snapshot = await publicExtensionRequest<{
    captures: Array<{ id: string; active: boolean }>;
  }>("captures");
  if (!Array.isArray(snapshot.captures))
    throw Error("The extension collection could not be read. Existing words are safe.");
  return snapshot.captures.some((capture) => capture.id === id && capture.active);
}
