import { randomUUID } from 'node:crypto';
import { db, Tx } from '../../config/database';
import { Actor, selectedPatientScope } from '../../utils/access';
import { ApiError, assert } from '../../utils/errors';
import { classify } from './ai-provider';
import { business } from './business-tools';
import { interpret, normalize, vietnamDay } from './chat-intent';
import * as repo from './chat-repository';
import { Action, ActionType, Card, Draft, Intent, Reply, TurnInput } from './chat.types';

const button = (type: ActionType, label: string, value?: string): Action => ({
  id: randomUUID(),
  type,
  label,
  value,
});
const task = (label: string, intent: Intent) => button('INTENT', label, intent);
const link = (label: string, route: string) => button('LINK', label, route);
const cancel = () => button('CANCEL', 'Hủy thao tác');
const back = (label: string, value: string) => button('BACK', label, value);
const reply = (
  intent: Intent,
  message: string,
  actions: Action[] = [],
  cards: Card[] = [],
  state: Reply['state'] = 'IDLE',
): Reply => ({ intent, message, actions, cards, state });
const startActions = () => [
  task('Đặt lịch khám', 'BOOK_APPOINTMENT'),
  task('Tìm bác sĩ', 'DOCTORS'),
  task('Xem xét nghiệm', 'RESULTS'),
  task('Gặp nhân viên', 'SUPPORT'),
];
const welcome = (actions = startActions()) =>
  reply('GREETING', 'Xin chào! Bạn muốn đặt lịch, tìm bác sĩ hay tra cứu thông tin khám?', actions);
const dates = () => [
  button('SELECT_DATE', 'Hôm nay', vietnamDay()),
  button('SELECT_DATE', 'Ngày mai', vietnamDay(new Date(Date.now() + 86400000))),
  button('OPEN_DATE_PICKER', 'Chọn ngày khác'),
];
const periods = () => [
  button('SELECT_PERIOD', 'Buổi sáng', 'am'),
  button('SELECT_PERIOD', 'Buổi chiều', 'pm'),
  button('SELECT_PERIOD', 'Cả ngày', 'all'),
];
const localSlot = (at: string) =>
  new Date(at).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
const dateLabel = (day: string) => day.split('-').reverse().join('/');
const insideBooking = (draft: Draft) => draft.mode === 'BOOK_APPOINTMENT';

const privateTools = {
  APPOINTMENTS: { path: '/appointments', label: 'Lịch khám' },
  RECORDS: { call: business.records, path: '/records', label: 'Lịch sử khám' },
  RESULTS: { call: business.results, path: '/results', label: 'Kết quả xét nghiệm' },
  INVOICES: { path: '/invoices', label: 'Viện phí và thanh toán' },
} as const;

async function profile(actor?: Actor) {
  if (!actor?.patientId) return;
  return db.patient.findFirst({
    where: selectedPatientScope(actor),
    select: { id: true, fullName: true },
  });
}
function needProfile(actor?: Actor) {
  return actor ? link('Chọn hồ sơ', '/profiles') : link('Đăng nhập', '/login');
}
async function support(intent: 'SUPPORT' | 'PRICES' | 'SERVICES' | 'HOSPITAL') {
  const hospital = await business.hospital();
  const phone = hospital?.phone.replace(/[ ().-]/g, '');
  const actions = [
    ...(phone && /^\+?\d{3,15}$/.test(phone) ? [button('CALL', 'Gọi bệnh viện', phone)] : []),
    link('Thông tin bệnh viện', '/hospital'),
  ];
  if (intent === 'PRICES' && hospital?.pricingInfo)
    return reply(intent, 'Đây là bảng giá bệnh viện đã công bố trên Mini App.', actions, [
      { title: 'Bảng giá', detail: hospital.pricingInfo },
    ]);
  if (intent === 'SERVICES')
    return reply(
      intent,
      hospital?.serviceInfo
        ? 'Đây là thông tin dịch vụ do bệnh viện cung cấp.'
        : 'Bệnh viện chưa cập nhật danh mục dịch vụ.',
      [task('Xem chuyên khoa', 'SPECIALTIES'), ...actions],
      hospital?.serviceInfo ? [{ title: 'Dịch vụ', detail: hospital.serviceInfo }] : [],
    );
  if (intent === 'PRICES')
    return reply(
      intent,
      'Mini App chưa có bảng giá chính thức. Bạn có thể hỏi nhân viên bệnh viện về chi phí dịch vụ.',
      actions,
    );
  if (intent === 'SUPPORT')
    return reply(intent, 'Bạn có thể liên hệ nhân viên bệnh viện qua thông tin bên dưới.', actions);
  return reply(
    intent,
    hospital
      ? 'Đây là thông tin bệnh viện đã công bố trên Mini App.'
      : 'Bệnh viện chưa cập nhật thông tin liên hệ.',
    actions,
    hospital
      ? [
          {
            title: hospital.name,
            detail: [hospital.address, hospital.workingHours, hospital.phone]
              .filter(Boolean)
              .join('\n'),
          },
        ]
      : [],
  );
}

async function booking(draft: Draft, actor?: Actor): Promise<Reply> {
  const intent = draft.rescheduleId ? 'RESCHEDULE' : 'BOOK_APPOINTMENT';
  const catalog = await business.specialties();
  const specialty = catalog.find((s) => s.id === draft.specialtyId);
  if (!specialty) {
    const offset = draft.offset ?? 0;
    return reply(
      intent,
      catalog.length
        ? 'Bạn muốn đặt lịch ở chuyên khoa nào?'
        : 'Hiện chưa có chuyên khoa mở đặt lịch.',
      [...(offset + 4 < catalog.length ? [button('MORE', 'Xem thêm')] : []), cancel()],
      catalog
        .slice(offset, offset + 4)
        .map((s) => ({ title: s.name, actions: [button('SELECT_SPECIALTY', 'Chọn khoa', s.id)] })),
      'WAITING_FOR_SPECIALTY',
    );
  }
  if (
    !draft.date ||
    draft.date < vietnamDay() ||
    draft.date > vietnamDay(new Date(Date.now() + 366 * 86400000))
  ) {
    delete draft.date;
    delete draft.selected;
    return reply(
      intent,
      `Bạn muốn khám ${specialty.name} ngày nào?`,
      [...dates(), button('INTENT', 'Xem bác sĩ', 'DOCTORS'), cancel()],
      [],
      'WAITING_FOR_DATE',
    );
  }
  if (!draft.period && !draft.time && draft.offset === undefined)
    return reply(
      intent,
      `Bạn muốn khám ${specialty.name} vào buổi nào ngày ${dateLabel(draft.date)}?`,
      [...periods(), back('Đổi ngày', 'date'), cancel()],
      [],
      'WAITING_FOR_PERIOD',
    );

  if (draft.selected) {
    const p = await profile(actor);
    if (!p)
      return reply(
        intent,
        'Bạn cần đăng nhập và chọn hồ sơ để xác nhận lịch. Giờ khám sẽ được kiểm tra lại khi bạn quay lại.',
        [
          needProfile(actor),
          task('Tiếp tục đặt lịch', 'BOOK_APPOINTMENT'),
          back('Chọn giờ khác', 'slot'),
          cancel(),
        ],
        [],
        'WAITING_FOR_PROFILE',
      );
    const { at, doctor, room } = draft.selected;
    return reply(
      intent,
      draft.rescheduleId
        ? 'Bạn kiểm tra giờ khám mới rồi xác nhận đổi lịch.'
        : 'Bạn kiểm tra thông tin rồi nhấn xác nhận để gửi yêu cầu đặt lịch.',
      [
        button('CONFIRM_BOOKING', draft.rescheduleId ? 'Xác nhận đổi lịch' : 'Xác nhận đặt lịch'),
        back('Chọn giờ khác', 'slot'),
        cancel(),
      ],
      [
        {
          title: doctor,
          detail: [specialty.name, localSlot(at), room, `Hồ sơ: ${p.fullName}`]
            .filter(Boolean)
            .join('\n'),
        },
      ],
      'WAITING_FOR_CONFIRMATION',
    );
  }
  const slots = await business.slots(draft);
  const offset = Math.min(draft.offset ?? 0, Math.max(0, Math.ceil(slots.length / 4) - 1));
  draft.offset = offset;
  draft.options = slots.slice(offset * 4, offset * 4 + 4);
  const choices = draft.options.map((slot, index) => ({
    title: localSlot(slot.at),
    detail: [slot.doctor, slot.room].filter(Boolean).join(' · '),
    actions: [button('SELECT_SLOT', 'Chọn giờ', String(index))],
  }));
  return reply(
    intent,
    choices.length
      ? `Đây là các giờ còn chỗ của ${specialty.name} ngày ${dateLabel(draft.date)}.`
      : 'Không còn giờ trống phù hợp. Bạn có thể đổi ngày hoặc buổi khám.',
    [
      ...(offset * 4 + 4 < slots.length ? [button('MORE', 'Giờ tiếp theo')] : []),
      back('Đổi ngày', 'date'),
      back('Đổi buổi', 'period'),
      ...(draft.doctorId ? [back('Xem mọi bác sĩ', 'doctor')] : []),
      cancel(),
    ],
    choices,
    'WAITING_FOR_SLOT',
  );
}

async function directory(draft: Draft, intent: 'DOCTORS' | 'SPECIALTIES', detailId?: string) {
  const offset = draft.offset ?? 0;
  if (intent === 'SPECIALTIES') {
    const specialties = await business.specialties();
    return reply(
      intent,
      specialties.length
        ? 'Các chuyên khoa đang hoạt động tại bệnh viện.'
        : 'Chưa có dữ liệu chuyên khoa.',
      offset * 4 + 4 < specialties.length ? [button('MORE', 'Xem thêm')] : [],
      specialties.slice(offset * 4, offset * 4 + 4).map((s) => ({
        title: s.name,
        actions: [button('SELECT_SPECIALTY', 'Xem bác sĩ', s.id)],
      })),
    );
  }
  const doctorCard = (d: Awaited<ReturnType<typeof business.doctor>>, detailed: boolean): Card => ({
    title: d.fullName,
    detail: [d.specialty.name, detailed ? d.biography : null].filter(Boolean).join('\n'),
    actions: [
      ...(detailed ? [] : [button('SHOW_DOCTOR', 'Xem chi tiết', d.id)]),
      button('BOOK_DOCTOR', 'Đặt lịch', d.id),
    ],
  });
  if (detailId)
    return reply(
      intent,
      'Thông tin bác sĩ do bệnh viện cung cấp.',
      [back('Về danh sách bác sĩ', 'directory')],
      [doctorCard(await business.doctor(detailId), true)],
    );
  const listing = await business.doctors(draft.specialtyId, offset);
  return reply(
    intent,
    listing.data.length
      ? 'Bạn có thể xem chi tiết hoặc chọn bác sĩ để đặt lịch.'
      : 'Chưa tìm thấy bác sĩ phù hợp.',
    [
      ...(listing.meta.total > (offset + 1) * 4 ? [button('MORE', 'Xem thêm')] : []),
      ...(draft.specialtyId ? [task('Xem chuyên khoa', 'SPECIALTIES')] : []),
    ],
    listing.data.map((d) => doctorCard(d, false)),
  );
}

async function run(intent: Intent, draft: Draft, actor?: Actor): Promise<Reply> {
  switch (intent) {
    case 'BOOK_APPOINTMENT':
      return booking(draft, actor);
    case 'DOCTORS':
    case 'SPECIALTIES':
      return directory(draft, intent);
    case 'APPOINTMENTS':
    case 'RECORDS':
    case 'RESULTS':
    case 'INVOICES': {
      const tool = privateTools[intent];
      if (!actor || !(await profile(actor)))
        return reply(intent, 'Bạn cần đăng nhập và chọn hồ sơ để tra cứu.', [
          needProfile(actor),
          task('Tra cứu lại', intent),
        ]);
      if (intent === 'APPOINTMENTS') {
        const { data } = await business.appointments(actor);
        const labels: Record<string, string> = {
          PENDING: 'Chờ xác nhận',
          CONFIRMED: 'Đã xác nhận',
          CANCELLED: 'Đã hủy',
          COMPLETED: 'Đã khám',
        };
        return reply(
          intent,
          data.length
            ? 'Đây là lịch khám gần nhất trên hồ sơ đang chọn.'
            : 'Hồ sơ đang chọn chưa có lịch khám.',
          [link(tool.label, tool.path), ...(data.length ? [task('Đổi lịch', 'RESCHEDULE')] : [])],
          data.map((item) => ({
            title: item.schedule.doctor.fullName,
            detail: [localSlot(item.startsAt.toISOString()), labels[item.status]]
              .filter(Boolean)
              .join('\n'),
          })),
        );
      }
      if (intent === 'INVOICES') {
        const { data } = await business.invoices(actor);
        const labels: Record<string, string> = {
          UNPAID: 'Chưa thanh toán',
          PAID: 'Đã thanh toán',
          VOID: 'Đã vô hiệu',
        };
        return reply(
          intent,
          data.length
            ? 'Đây là trạng thái hóa đơn mới nhất tại thời điểm tra cứu.'
            : 'Hồ sơ đang chọn chưa có hóa đơn.',
          [link(tool.label, tool.path)],
          data.map((item) => ({
            title: labels[item.status] ?? 'Hóa đơn',
            detail: new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
              Number(item.total),
            ),
          })),
        );
      }
      const result = await privateTools[intent].call(actor);
      if (!result.meta.total)
        return reply(intent, 'Chưa có dữ liệu cho hồ sơ đang chọn.', [link(tool.label, tool.path)]);
      return reply(
        intent,
        'Có dữ liệu cho hồ sơ đang chọn. Bạn có thể mở mục bên dưới để xem chi tiết.',
        [link(tool.label, tool.path)],
      );
    }
    case 'RESCHEDULE': {
      if (!actor || !(await profile(actor)))
        return reply(intent, 'Bạn cần chọn hồ sơ để đổi lịch đã đặt.', [
          needProfile(actor),
          task('Tiếp tục đổi lịch', intent),
        ]);
      const page = (draft.offset ?? 0) + 1;
      const { data, meta } = await business.upcoming(actor, page);
      return reply(
        intent,
        data.length ? 'Bạn muốn đổi lịch hẹn nào?' : 'Hồ sơ đang chọn chưa có lịch hẹn sắp tới.',
        [...(page * 4 < meta.total ? [button('MORE', 'Xem thêm')] : []), cancel()],
        data.map((item) => ({
          title: item.schedule.doctor.fullName,
          detail: localSlot(item.startsAt.toISOString()),
          actions: [button('SELECT_APPOINTMENT', 'Chọn lịch này', item.id)],
        })),
      );
    }
    case 'SERVICES':
    case 'PRICES':
    case 'SUPPORT':
    case 'HOSPITAL':
      return support(intent);
    case 'HELP':
      return reply(
        intent,
        'Bạn có thể đặt lịch, chọn hồ sơ và tra cứu các kết quả đã được bệnh viện công bố trong Mini App.',
        [link('Xem hướng dẫn', '/help'), task('Gặp nhân viên', 'SUPPORT')],
      );
    case 'EMERGENCY':
      return reply(
        intent,
        'Nếu có tình trạng cấp cứu, hãy gọi 115 ngay hoặc nhờ người bên cạnh gọi giúp.',
        [button('CALL', 'Gọi 115', '115')],
      );
    case 'MEDICAL':
      return reply(
        intent,
        'Tôi có thể hỗ trợ tìm chuyên khoa và đặt lịch. Bạn nên trao đổi với nhân viên y tế để được hướng dẫn về triệu chứng hoặc thuốc.',
        [task('Gặp nhân viên', 'SUPPORT'), task('Xem chuyên khoa', 'SPECIALTIES')],
      );
    case 'CANCEL':
      return reply(
        intent,
        'Đã dừng yêu cầu đang thực hiện. Bạn muốn tôi hỗ trợ gì tiếp?',
        startActions(),
      );
    case 'THANKS':
      return reply(intent, 'Rất vui được hỗ trợ bạn.', startActions().slice(0, 2));
    case 'GREETING':
      return welcome();
    default:
      return reply(
        intent,
        'Bạn có thể nói rõ hơn, ví dụ “Tôi muốn khám Tim mạch ngày mai” hoặc “Xem kết quả xét nghiệm”.',
        [...startActions()],
      );
  }
}

function clearSlot(draft: Draft) {
  delete draft.options;
  delete draft.selected;
  delete draft.offset;
}
function applyDate(draft: Draft, date?: string) {
  assert(
    date && date >= vietnamDay() && date <= vietnamDay(new Date(Date.now() + 366 * 86400000)),
    422,
    'CHAT_INVALID_DATE',
    'Select a date within the next year',
  );
  draft.date = date;
  clearSlot(draft);
}

function confirmation(draft: Draft, actor?: Actor) {
  const { selected, specialtyId } = draft;
  assert(
    actor?.patientId && selected && specialtyId,
    409,
    'CHAT_STALE',
    'Choose a slot and profile first',
  );
  return async (tx: Tx) => {
    const appointment = await business.book(
      actor,
      {
        patientId: actor.patientId!,
        scheduleId: selected.scheduleId,
        specialtyId,
        startsAt: new Date(selected.at),
        rescheduleId: draft.rescheduleId,
      },
      tx,
    );
    return reply(
      draft.rescheduleId ? 'RESCHEDULE' : 'BOOK_APPOINTMENT',
      draft.rescheduleId
        ? 'Đã đổi giờ khám. Lịch đang chờ bệnh viện xác nhận lại.'
        : 'Đã gửi yêu cầu đặt lịch. Lịch đang chờ bệnh viện xác nhận.',
      [link('Mở lịch khám', '/appointments')],
      [
        {
          title: selected.doctor,
          detail: `${localSlot(selected.at)}\nMã lịch hẹn: ${appointment.id}`,
        },
      ],
    );
  };
}
export async function getChat(key: string, actor?: Actor) {
  const session = await repo.sessionFor(key, actor);
  return {
    revision: session.revision,
    welcome: welcome(initialActions),
    history: await repo.history(session),
  };
}
export async function sendTurn(key: string, input: TurnInput, actor?: Actor) {
  assert(
    Boolean(input.text) !== Boolean(input.actionId) && (!input.date || input.actionId),
    422,
    'VALIDATION_ERROR',
    'Send one text or action',
  );
  const session = await repo.sessionFor(key, actor);
  const replay = await repo.replay(session, input);
  if (replay) return replay;
  assert(session.revision === input.revision, 409, 'CHAT_STALE', 'Conversation has changed');
  let draft = repo.readDraft(session);
  const recent = (await repo.latest(session)) ?? welcome(initialActions);
  let response: Reply;
  let userText = input.text ?? '';
  if (input.actionId) {
    const active = [...recent.actions, ...recent.cards.flatMap((c) => c.actions ?? [])];
    const action = active.find((a) => a.id === input.actionId);
    assert(action, 409, 'CHAT_STALE', 'Action expired');
    assert(
      !input.date || action.type === 'OPEN_DATE_PICKER',
      422,
      'CHAT_INVALID_DATE',
      'Unexpected date',
    );
    userText = action.label;
    switch (action.type) {
      case 'CONFIRM_BOOKING':
        assert(
          recent.state === 'WAITING_FOR_CONFIRMATION',
          409,
          'CHAT_STALE',
          'Confirmation expired',
        );
        try {
          return await repo.saveTurn(
            session,
            actor,
            input,
            userText,
            {},
            recent,
            confirmation(draft, actor),
          );
        } catch (error) {
          if (
            !(error instanceof ApiError) ||
            ![
              'SLOT_FULL',
              'PATIENT_CONFLICT',
              'PAST_SLOT',
              'INVALID_SLOT',
              'NOT_FOUND',
              'SAME_SLOT',
              'RESCHEDULE_UNAVAILABLE',
            ].includes(error.code)
          )
            throw error;
          if (error.code === 'RESCHEDULE_UNAVAILABLE') {
            draft = {};
            response = reply(
              'RESCHEDULE',
              'Lịch này hiện không thể đổi qua chat. Bạn có thể liên hệ nhân viên để được hỗ trợ.',
              [link('Mở lịch khám', '/appointments'), task('Gặp nhân viên', 'SUPPORT')],
            );
          } else {
            delete draft.selected;
            response = await booking(draft, actor);
            response.message =
              (error.code === 'PATIENT_CONFLICT'
                ? 'Bạn đã có lịch trùng giờ. '
                : error.code === 'SAME_SLOT'
                  ? 'Bạn đang chọn giờ cũ. '
                  : 'Giờ đã chọn không còn khả dụng. ') + response.message;
          }
        }
        break;
      case 'SELECT_DATE':
      case 'OPEN_DATE_PICKER':
        applyDate(draft, action.value ?? input.date);
        userText = dateLabel(draft.date!);
        response = await booking(draft, actor);
        break;
      case 'SELECT_PERIOD':
        clearSlot(draft);
        delete draft.time;
        draft.period = action.value === 'all' ? undefined : (action.value as Draft['period']);
        draft.offset = 0;
        response = await booking(draft, actor);
        break;
      case 'SELECT_SPECIALTY':
        clearSlot(draft);
        delete draft.doctorId;
        draft.specialtyId = action.value;
        if (!insideBooking(draft)) draft.mode = 'DOCTORS';
        response = await run(draft.mode!, draft, actor);
        break;
      case 'SELECT_APPOINTMENT': {
        assert(
          actor?.patientId && recent.intent === 'RESCHEDULE',
          409,
          'CHAT_STALE',
          'Choose a profile first',
        );
        const appointment = await business.appointment(actor, action.value!);
        if (
          appointment.ticket ||
          appointment.startsAt <= new Date() ||
          !['PENDING', 'CONFIRMED'].includes(appointment.status)
        ) {
          response = reply('RESCHEDULE', 'Lịch này hiện không thể đổi qua chat.', [
            task('Chọn lịch khác', 'RESCHEDULE'),
            task('Gặp nhân viên', 'SUPPORT'),
          ]);
          break;
        }
        const doctor = await business.doctor(appointment.schedule.doctorId);
        draft = {
          ...draft,
          mode: 'BOOK_APPOINTMENT',
          offset: undefined,
          rescheduleId: appointment.id,
          specialtyId: doctor.specialtyId,
          doctorId: doctor.id,
          date:
            draft.date ??
            (draft.period || draft.time ? vietnamDay(appointment.startsAt) : undefined),
        };
        response = await booking(draft, actor);
        break;
      }
      case 'SELECT_SLOT':
        draft.selected = draft.options?.[Number(action.value)];
        assert(draft.selected, 409, 'CHAT_STALE', 'Slot expired');
        userText = `Chọn ${localSlot(draft.selected.at)}`;
        response = await booking(draft, actor);
        break;
      case 'BOOK_DOCTOR': {
        const doctor = await business.doctor(action.value!);
        const { date, period, time } = draft;
        draft = {
          mode: 'BOOK_APPOINTMENT',
          rescheduleId: draft.rescheduleId,
          doctorId: doctor.id,
          specialtyId: doctor.specialty.id,
          date,
          period,
          time,
        };
        response = await booking(draft, actor);
        break;
      }
      case 'SHOW_DOCTOR':
        response = await directory(draft, 'DOCTORS', action.value);
        break;
      case 'MORE':
        draft.offset = (draft.offset ?? 0) + (recent.state === 'WAITING_FOR_SPECIALTY' ? 4 : 1);
        response = await run(draft.mode!, draft, actor);
        break;
      case 'BACK':
        if (action.value === 'directory') {
          response = await directory(draft, 'DOCTORS');
          break;
        }
        clearSlot(draft);
        if (action.value === 'date') delete draft.date;
        if (action.value === 'doctor') delete draft.doctorId;
        if (action.value === 'period') {
          delete draft.period;
          delete draft.time;
        } else if (action.value !== 'date') draft.offset = 0;
        response = await booking(draft, actor);
        break;
      case 'CANCEL':
        draft = {};
        response = await run('CANCEL', draft, actor);
        break;
      case 'INTENT': {
        const next = action.value as Intent;
        if (next === 'BOOK_APPOINTMENT' || next === 'DOCTORS' || next === 'SPECIALTIES') {
          if (draft.mode !== next) clearSlot(draft);
          draft.mode = next;
        }
        if (next === 'RESCHEDULE' && draft.mode !== 'RESCHEDULE') draft = { mode: 'RESCHEDULE' };
        response = await run(next, draft, actor);
        break;
      }
      default:
        throw new ApiError(422, 'CHAT_INVALID_ACTION', 'This action is handled by the app');
    }
  } else {
    const local = interpret(userText);
    const catalog = !['EMERGENCY', 'MEDICAL', 'CANCEL', 'GREETING', 'THANKS'].includes(local.intent)
      ? await business.specialties()
      : [];
    const phrase = normalize(userText);
    const named = catalog
      .filter((s) => ` ${phrase} `.includes(` ${normalize(s.name).replace(/^khoa /, '')} `))
      .sort((a, b) => b.name.length - a.name.length)[0];
    const useAI =
      (local.intent === 'UNKNOWN' &&
        (!named || phrase !== normalize(named.name).replace(/^khoa /, ''))) ||
      (local.intent === 'BOOK_APPOINTMENT' && (!named || !local.date)) ||
      (local.intent === 'DOCTORS' && !named);
    const ai = useAI
      ? await classify(
          userText,
          draft,
          catalog.map((s) => s.name),
        )
      : undefined;
    let intent =
      ai?.intent === 'EMERGENCY' || ai?.intent === 'MEDICAL' || local.intent === 'UNKNOWN'
        ? (ai?.intent ?? local.intent)
        : local.intent;
    const specialty =
      named ?? catalog.find((s) => ai?.specialty && normalize(s.name) === normalize(ai.specialty));
    if (
      intent === 'CONTINUE' ||
      (intent === 'UNKNOWN' &&
        (specialty || (insideBooking(draft) && /^(tiep tuc|tiep)$/.test(phrase))))
    )
      intent =
        draft.mode ??
        (specialty && !local.date && !local.period && !local.time ? 'DOCTORS' : 'BOOK_APPOINTMENT');
    if (intent === 'SPECIALTIES' && insideBooking(draft) && specialty) intent = 'BOOK_APPOINTMENT';
    if (
      intent === 'RESCHEDULE' &&
      insideBooking(draft) &&
      (local.date || local.period || local.time) &&
      !/\b(da dat|lich hen cua toi)\b/.test(phrase)
    )
      intent = 'BOOK_APPOINTMENT';
    if (intent === 'CANCEL') draft = {};
    if (intent === 'RESCHEDULE')
      draft = {
        mode: 'RESCHEDULE',
        date: local.date ?? ai?.date ?? draft.date,
        period: local.period ?? ai?.period ?? draft.period,
        time: local.time ?? ai?.time ?? draft.time,
      };
    if (intent === 'BOOK_APPOINTMENT' || intent === 'DOCTORS' || intent === 'SPECIALTIES') {
      if (draft.mode !== intent) clearSlot(draft);
      draft.mode = intent;
      if (specialty && specialty.id !== draft.specialtyId) {
        clearSlot(draft);
        draft.specialtyId = specialty.id;
        delete draft.doctorId;
      }
      const doctorName =
        ai?.doctor ??
        userText.match(
          /(?:bác sĩ|bac si|bs)\s+(.+?)(?=\s+(?:ngày|hôm|buổi|lúc|vào|chuyên khoa)|[?.!,]|$)/iu,
        )?.[1];
      let doctorId: string | undefined;
      if (doctorName && intent !== 'SPECIALTIES') {
        const rows = await db.doctor.findMany({
          where: {
            active: true,
            specialty: { active: true },
            ...(specialty ? { specialtyId: specialty.id } : {}),
          },
          select: { id: true, specialtyId: true, fullName: true },
        });
        const name = normalize(doctorName).replace(/^(bac si|bs) /, '');
        const exact = rows.filter(
          (d) => normalize(d.fullName).replace(/^(bac si|bs) /, '') === name,
        );
        if (exact.length === 1) {
          doctorId = exact[0].id;
          if (intent === 'BOOK_APPOINTMENT') {
            if (draft.doctorId !== doctorId) clearSlot(draft);
            draft.doctorId = doctorId;
            draft.specialtyId = exact[0].specialtyId;
          }
        }
      }
      const date = local.date ?? ai?.date;
      const period = local.period ?? ai?.period;
      const time = local.time ?? ai?.time;
      if (date || period || time) {
        clearSlot(draft);
        if (date) draft.date = date;
        if (period) {
          draft.period = period;
          delete draft.time;
        }
        if (time) draft.time = time;
      }
      response =
        intent === 'DOCTORS' && doctorId
          ? await directory(draft, 'DOCTORS', doctorId)
          : await run(intent, draft, actor);
    } else response = await run(intent, draft, actor);
  }
  // The transcript keeps the conversation, while obvious contact tokens are redacted.
  userText = userText
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[đã ẩn]')
    .replace(/(?:\+?\d[ .-]?){7,}/g, '[đã ẩn]');
  return repo.saveTurn(session, actor, input, userText, draft, response);
}

// The opening menu has stable server-owned IDs before a first persisted reply exists.
const initialActions = startActions().map((action, index) => {
  const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
  return { ...action, id };
});

export async function validateNavigation(
  key: string,
  revision: number,
  actionId: string,
  actor?: Actor,
) {
  const session = await repo.sessionFor(key, actor);
  assert(revision === session.revision, 409, 'CHAT_STALE', 'Conversation has changed');
  const latest = await repo.latest(session);
  const action =
    latest &&
    [...latest.actions, ...latest.cards.flatMap((c) => c.actions ?? [])].find(
      (a) => a.id === actionId,
    );
  assert(action && ['LINK', 'CALL'].includes(action.type), 409, 'CHAT_STALE', 'Action expired');
  return action;
}
