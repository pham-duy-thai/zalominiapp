import { createHash } from 'node:crypto';
import { ChatSession } from '@prisma/client';
import { db, transaction } from '../../config/database';
import { Actor } from '../../utils/access';
import { assert } from '../../utils/errors';
import { Draft, Reply, TurnInput } from './chat.types';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');

function checkOwner(session: ChatSession, actor?: Actor) {
  assert(
    !session.userId || (session.userId === actor?.id && session.patientId === actor?.patientId),
    404,
    'CHAT_NOT_FOUND',
    'Chat session not found',
  );
}

export async function sessionFor(key: string, actor?: Actor) {
  const id = digest(key);
  const existing = await db.chatSession.findUnique({ where: { id } });
  if (existing && (existing.userId || !actor?.patientId)) {
    checkOwner(existing, actor);
    return existing;
  }
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.chat_sessions WHERE id = ${id} FOR UPDATE`;
    const session = await tx.chatSession.findUnique({ where: { id } });
    if (!session)
      return tx.chatSession.create({
        data: {
          id,
          userId: actor?.patientId ? actor.id : undefined,
          patientId: actor?.patientId,
          draft: '{}',
        },
      });
    checkOwner(session, actor);
    if (!session.userId && actor?.patientId)
      return tx.chatSession.update({
        where: { id },
        data: { userId: actor.id, patientId: actor.patientId },
      });
    return session;
  });
}

export function readReply(value: string): Reply {
  return JSON.parse(value) as Reply;
}
export function readDraft(session: ChatSession): Draft {
  return JSON.parse(session.draft) as Draft;
}

export async function history(session: ChatSession) {
  const messages = await db.chatMessage.findMany({
    where: { sessionId: session.id, revision: { lte: session.revision } },
    orderBy: { revision: 'desc' },
    take: 40,
    select: { revision: true, userText: true, reply: true },
  });
  return messages.reverse().map((entry) => ({
    revision: entry.revision,
    userText: entry.userText,
    reply: readReply(entry.reply),
  }));
}

export async function replay(session: ChatSession, input: TurnInput) {
  const previous = await db.chatMessage.findUnique({
    where: { sessionId_requestId: { sessionId: session.id, requestId: input.requestId } },
  });
  if (!previous) return;
  checkRequest(previous.inputHash, input);
  return {
    revision: previous.revision,
    userText: previous.userText,
    reply: readReply(previous.reply),
  };
}

function checkRequest(inputHash: string, input: TurnInput) {
  assert(
    inputHash === digest(JSON.stringify(input)),
    409,
    'CHAT_REQUEST_CONFLICT',
    'Request ID already used',
  );
}

export async function saveTurn(
  session: ChatSession,
  actor: Actor | undefined,
  input: TurnInput,
  userText: string,
  draft: Draft,
  reply: Reply,
  confirm?: Parameters<typeof transaction<Reply>>[0],
) {
  return transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM hospital.chat_sessions WHERE id = ${session.id} FOR UPDATE`;
    const current = await tx.chatSession.findUniqueOrThrow({ where: { id: session.id } });
    checkOwner(current, actor);
    const previous = await tx.chatMessage.findUnique({
      where: { sessionId_requestId: { sessionId: session.id, requestId: input.requestId } },
    });
    if (previous) {
      checkRequest(previous.inputHash, input);
      return {
        revision: previous.revision,
        userText: previous.userText,
        reply: readReply(previous.reply),
      };
    }
    assert(current.revision === input.revision, 409, 'CHAT_STALE', 'Conversation has changed');
    const finalReply = confirm ? await confirm(tx) : reply;
    const revision = current.revision + 1;
    await tx.chatSession.update({
      where: { id: session.id },
      data: { revision, draft: JSON.stringify(draft) },
    });
    await tx.chatMessage.create({
      data: {
        sessionId: session.id,
        revision,
        requestId: input.requestId,
        inputHash: digest(JSON.stringify(input)),
        userText,
        reply: JSON.stringify(finalReply),
      },
    });
    return { revision, userText, reply: finalReply };
  });
}

export async function latest(session: ChatSession) {
  if (!session.revision) return;
  const row = await db.chatMessage.findUnique({
    where: { sessionId_revision: { sessionId: session.id, revision: session.revision } },
    select: { reply: true },
  });
  return row ? readReply(row.reply) : undefined;
}
