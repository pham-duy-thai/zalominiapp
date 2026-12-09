export interface Envelope<T> {
  success: boolean;
  data: T;
  message: string;
  meta: { page?: number; limit?: number; total?: number; code?: string } | null;
}
export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}
export interface User {
  id: string;
  email: string | null;
  role: 'ADMIN' | 'STAFF' | 'DOCTOR' | 'PATIENT';
}
export interface Patient {
  id: string;
  code: string;
  fullName: string;
  dateOfBirth: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  phone: string | null;
  address: string | null;
  relationship?: 'SELF' | 'GUARDIAN';
}
export interface Hospital {
  name: string;
  address: string;
  phone: string;
  email: string;
  workingHours: string;
}
export interface Specialty {
  id: string;
  name: string;
  description: string | null;
}
export interface Doctor {
  id: string;
  fullName: string;
  specialtyId: string;
  biography: string | null;
  specialty?: Specialty;
}
export interface Schedule {
  id: string;
  doctorId: string;
  startsAt: string;
  endsAt: string;
  room: string;
  slotMinutes: number;
  capacity: number;
  doctor?: Doctor;
}
export interface Slot {
  startsAt: string;
  remaining: number;
  schedule: Schedule;
}
export interface Appointment {
  id: string;
  startsAt: string;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  reason: string | null;
  schedule: Schedule;
}
export interface RecordItem {
  id: string;
  diagnosis: string;
  treatment: string;
  visitedAt: string;
  doctor?: { id: string; fullName: string };
}
export interface LabResult {
  id: string;
  recordId: string;
  value: string;
  publishedAt: string;
  labTest: { name: string; unit: string | null; referenceRange: string | null };
}
export interface Invoice {
  id: string;
  code: string;
  total: string;
  status: 'UNPAID' | 'PAID' | 'VOID';
  createdAt: string;
  items?: { id: string; description: string; quantity: number; unitPrice: string }[];
  payments?: { id: string; amount: string; provider: string; createdAt: string }[];
}
export interface Notice {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}
export interface Ticket {
  id: string;
  appointmentId: string;
  number: number;
  status: string;
}
export interface Queue {
  current: { number: number; status: string } | null;
  waiting: number;
  tickets: Ticket[];
}
