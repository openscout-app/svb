/**
 * Durable IAP registry backed by `@vercel/board`'s `scout/control` channel
 * (`scout-iap@1`). Works identically across Vercel Serverless cold starts and
 * local `@vercel/board/backend-local` with zero external database.
 */
import { createIdentityRegistry } from "./dpop.mjs";
import { loadBoardIapState, saveBoardIapState } from "./control-plane.mjs";

export async function openDurableRegistry(env = process.env, upstream = globalThis.fetch) {
  const boardState = await loadBoardIapState(env, upstream);
  const registry = createIdentityRegistry({
    env,
    initialState: {
      hosts: boardState.hosts,
      invites: boardState.invites,
      requests: boardState.requests,
    },
  });
  let currentMessageId = boardState.messageId;
  let currentRevision = boardState.revision;

  return {
    registry,
    boardId: boardState.boardId,
    async save() {
      if (!boardState.boardId) return { saved: false };
      const exported = registry.exportState();
      const res = await saveBoardIapState(
        {
          hosts: exported.hosts,
          invites: exported.invites,
          requests: exported.requests,
          messageId: currentMessageId,
          revision: currentRevision,
        },
        env,
        upstream,
      );
      if (res?.saved) {
        currentMessageId = res.messageId;
        currentRevision = res.revision;
      }
      return res;
    },
  };
}
