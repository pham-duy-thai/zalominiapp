import { z } from 'zod';

export const intents = [
  'BOOK_APPOINTMENT',
  'DOCTORS',
  'SPECIALTIES',
  'APPOINTMENTS',
  'RECORDS',
  'RESULTS',
  'INVOICES',
  'HOSPITAL',
  'PRICES',
  'SERVICES',
  'HELP',
  'SUPPORT',
  'RESCHEDULE',
  'MEDICAL',
  'EMERGENCY',
  'GREETING',
  'THANKS',
  'CANCEL',
  'CONTINUE',
  'UNKNOWN',
] as const;
export type Intent = (typeof intents)[number];
export const turnInput = z
  .object({
    requestId: z.uuid(),
    revision: z.number().int().nonnegative(),
    text: z.string().trim().min(1).max(1000).optional(),
    actionId: z.uuid().optional(),
    date: z.iso.date().optional(),
  })
  .strict();
export type TurnInput = z.infer<typeof turnInput>;
export type ActionType =
  | 'SELECT_DATE'
  | 'OPEN_DATE_PICKER'
  | 'SELECT_PERIOD'
  | 'SELECT_SPECIALTY'
  | 'SELECT_SLOT'
  | 'SELECT_APPOINTMENT'
  | 'CONFIRM_BOOKING'
  | 'SHOW_DOCTOR'
  | 'BOOK_DOCTOR'
  | 'INTENT'
  | 'LINK'
  | 'CALL'
  | 'BACK'
  | 'CANCEL'
  | 'MORE';
export type Action = { id: string; type: ActionType; label: string; value?: string };
export type Card = { title: string; detail?: string; actions?: Action[] };
export type Reply = {
  message: string;
  intent: Intent;
  state:
    | 'IDLE'
    | 'WAITING_FOR_SPECIALTY'
    | 'WAITING_FOR_DATE'
    | 'WAITING_FOR_PERIOD'
    | 'WAITING_FOR_SLOT'
    | 'WAITING_FOR_PROFILE'
    | 'WAITING_FOR_CONFIRMATION';
  actions: Action[];
  cards: Card[];
};
export type Slot = {
  scheduleId: string;
  at: string;
  doctorId: string;
  doctor: string;
  room: string;
};
export type Draft = {
  rescheduleId?: string;
  specialtyId?: string;
  doctorId?: string;
  date?: string;
  period?: 'am' | 'pm';
  time?: string;
  options?: Slot[];
  selected?: Slot;
  mode?: 'BOOK_APPOINTMENT' | 'DOCTORS' | 'SPECIALTIES' | 'RESCHEDULE';
  offset?: number;
};
