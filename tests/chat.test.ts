import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/utils/errors';
import { interpret, vietnamDay } from '../src/modules/chat/chat-intent';
import type { Draft, Reply } from '../src/modules/chat/chat.types';

const mocks = vi.hoisted(() => ({
  sessionFor: vi.fn(),
  history: vi.fn(),
  replay: vi.fn(),
  latest: vi.fn(),
  saveTurn: vi.fn(),
  readDraft: vi.fn(),
  specialties: vi.fn(),
  slots: vi.fn(),
  classify: vi.fn(),
  appointments: vi.fn(),
  patient: vi.fn(),
  book: vi.fn(),
  hospital: vi.fn(),
}));
vi.mock('../src/modules/chat/chat-repository', () => mocks);
vi.mock('../src/modules/chat/business-tools', () => ({ business: mocks }));
vi.mock('../src/modules/chat/ai-provider', () => ({ classify: mocks.classify }));
vi.mock('../src/config/database', () => ({ db: { patient: { findFirst: mocks.patient } } }));

import { getChat, sendTurn, validateNavigation } from '../src/modules/chat/chat-service';
const key = randomUUID();
const patient = { id: randomUUID(), role: 'PATIENT' as const, patientId: randomUUID() };
let revision: number;
let latest: Reply | undefined;
let context: Draft;
const text = (message: string, actor?: typeof patient) =>
  sendTurn(key, { requestId: randomUUID(), revision, text: message }, actor);
const action = (type: string, actor?: typeof patient) => {
  const match = [
    ...(latest?.actions ?? []),
    ...(latest?.cards.flatMap((c) => c.actions ?? []) ?? []),
  ].find((a) => a.type === type);
  if (!match) throw new Error(`Missing ${type}`);
  return sendTurn(key, { requestId: randomUUID(), revision, actionId: match.id }, actor);
};
const tomorrow = () => vietnamDay(new Date(Date.now() + 86400000));
const slot = () => ({
  scheduleId: randomUUID(),
  at: `${tomorrow()}T07:30:00.000Z`,
  doctor: 'Bác sĩ An',
  doctorId: randomUUID(),
  room: '201',
});

beforeEach(() => {
  vi.resetAllMocks();
  revision = 0;
  latest = undefined;
  context = {};
  mocks.sessionFor.mockImplementation(async () => ({ revision }));
  mocks.readDraft.mockImplementation(() => structuredClone(context));
  mocks.latest.mockImplementation(async () => latest);
  mocks.specialties.mockResolvedValue([
    { id: 'cardio', name: 'Khoa Tim mạch' },
    { id: 'skin', name: 'Da liễu' },
  ]);
  mocks.slots.mockResolvedValue([slot()]);
  mocks.patient.mockResolvedValue({ id: patient.patientId, fullName: 'Bệnh nhân An' });
  mocks.book.mockResolvedValue({ id: 'confirmed-appointment' });
  mocks.saveTurn.mockImplementation(
    async (_session, _actor, _input, userText, draft, reply, confirm) => {
      const finalReply = confirm ? await confirm({}) : reply;
      context = draft;
      latest = finalReply;
      revision++;
      return { revision, userText, reply: finalReply };
    },
  );
});

describe('Vietnamese chat', () => {
  it('resolves relative date across the Vietnamese midnight and clock format', () => {
    const now = new Date('2026-11-16T18:00:00Z');
    expect(vietnamDay(now)).toBe('2026-11-17');
    expect(interpret('Tôi muốn khám tim mạch ngày mai lúc 3h30 chiều.', now)).toMatchObject({
      intent: 'BOOK_APPOINTMENT',
      date: '2026-11-18',
      period: 'pm',
      time: '15:30',
    });
  });

  it('mixes text with actions and retains date and period when changing specialty', async () => {
    expect((await text('Đặt lịch tim mạch ngày mai')).reply.state).toBe('WAITING_FOR_PERIOD');
    expect((await text('Chiều')).reply.state).toBe('WAITING_FOR_SLOT');
    expect((await text('Đổi lịch sang buổi chiều')).reply.state).toBe('WAITING_FOR_SLOT');
    await text('Thôi, đổi sang da liễu');
    expect(mocks.slots).toHaveBeenLastCalledWith(
      expect.objectContaining({
        specialtyId: 'skin',
        date: tomorrow(),
        period: 'pm',
      }),
    );
    expect((await action('SELECT_SLOT')).reply.state).toBe('WAITING_FOR_PROFILE');
    expect(mocks.book).not.toHaveBeenCalled();
    expect((await text('Tiếp tục', patient)).reply.state).toBe('WAITING_FOR_CONFIRMATION');
    expect((await action('CONFIRM_BOOKING', patient)).reply.cards[0].detail).toContain(
      'confirmed-appointment',
    );
    expect(mocks.book).toHaveBeenCalledOnce();
  });

  it('refreshes choices after the slot fills during confirmation', async () => {
    await text('Đặt lịch tim mạch ngày mai buổi chiều', patient);
    await action('SELECT_SLOT', patient);
    mocks.book.mockRejectedValue(new ApiError(409, 'SLOT_FULL', 'Slot full'));
    mocks.slots.mockResolvedValue([]);
    const turn = await action('CONFIRM_BOOKING', patient);
    expect(turn.reply.state).toBe('WAITING_FOR_SLOT');
    expect(turn.reply.cards).toEqual([]);
    expect(turn.reply.message).toContain('không còn khả dụng');
  });

  it('keeps private reads behind a verified profile and routes a validated support action', async () => {
    await text('Xem lịch khám của tôi');
    expect(mocks.appointments).not.toHaveBeenCalled();
    mocks.patient.mockResolvedValue(null);
    await text('Xem lịch khám của tôi', patient);
    expect(mocks.appointments).not.toHaveBeenCalled();
    mocks.hospital.mockResolvedValue({ phone: '0238 123 4567' });
    const support = await text('Tôi muốn gặp nhân viên');
    const call = support.reply.actions.find((a) => a.type === 'CALL');
    expect(await validateNavigation(key, revision, call!.id)).toMatchObject({
      value: '02381234567',
    });
    await text('Cảm ơn');
    await expect(validateNavigation(key, revision, call!.id)).rejects.toMatchObject({
      code: 'CHAT_STALE',
    });
  });

  it('shows only the price information configured by the hospital', async () => {
    mocks.hospital.mockResolvedValue({ phone: '', pricingInfo: 'Khám tổng quát: 150.000 đồng' });
    expect((await text('Khám tổng quát hết bao nhiêu tiền?')).reply.cards[0].detail).toBe(
      'Khám tổng quát: 150.000 đồng',
    );
    mocks.hospital.mockResolvedValue(null);
    expect((await text('Cho tôi xin bảng giá')).reply.cards).toEqual([]);
  });

  it('uses a fixed emergency reply and falls back when classification is unavailable', async () => {
    expect((await text('Người nhà tôi bất tỉnh')).reply.actions[0].value).toBe('115');
    expect(mocks.classify).not.toHaveBeenCalled();
    expect((await text('asdkfjh')).reply.intent).toBe('UNKNOWN');
    expect((await text('Bên mình mai còn chỗ khám tim mạch không?')).reply.state).toBe(
      'WAITING_FOR_PERIOD',
    );
  });

  it('rejects an unissued action and returns a saved replay before stale revision validation', async () => {
    await expect(
      sendTurn(key, { revision, requestId: randomUUID(), actionId: randomUUID() }),
    ).rejects.toMatchObject({ code: 'CHAT_STALE' });
    const completed = await text('Cảm ơn');
    mocks.replay.mockResolvedValueOnce(completed);
    expect(await sendTurn(key, { requestId: randomUUID(), revision: 0, text: 'Cảm ơn' })).toEqual(
      completed,
    );
    expect(mocks.saveTurn).toHaveBeenCalledOnce();
  });

  it('accepts an opening action returned by GET', async () => {
    mocks.history.mockResolvedValue([]);
    const first = (await getChat(key)).welcome.actions[0];
    expect(
      (await sendTurn(key, { revision, requestId: randomUUID(), actionId: first.id })).reply.state,
    ).toBe('WAITING_FOR_SPECIALTY');
  });
});
