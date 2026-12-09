import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  MapPin,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { Button } from 'zmp-ui';
import { api, post } from '../lib/api';
import { useApiQuery } from '../lib/queries';
import { useSession } from '../lib/session';
import { cleanName, dateText, dayRange, timeText, todayKey } from '../lib/format';
import type { Doctor, Schedule, Slot, Specialty } from '../lib/types';
import { Confirm, Empty, InlineError, Screen, State, useToast } from '../components/ui';

export function Booking() {
  const { session } = useSession();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const [specialtyId, setSpecialty] = useState('');
  const [doctorId, setDoctor] = useState('');
  const [day, setDay] = useState(todayKey());
  const [chosen, setChosen] = useState<Slot | null>(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const specialties = useApiQuery<Specialty[]>(['specialties'], '/specialties?limit=100');
  const doctors = useApiQuery<Doctor[]>(
    ['doctors', specialtyId],
    `/doctors?limit=100&specialtyId=${specialtyId}`,
    { enabled: !!specialtyId },
  );
  const slots = useQuery({
    queryKey: ['slots', doctorId, day],
    enabled: !!doctorId,
    queryFn: async ({ signal }) => {
      const range = dayRange(day);
      const response = await api.request<Schedule[]>(
        `/doctors/${doctorId}/schedules?${new URLSearchParams(range)}`,
        { signal },
      );
      const data = await Promise.all(
        response.data.map(async (schedule) => {
          const result = await api.request<Omit<Slot, 'schedule'>[]>(
            `/doctors/${doctorId}/schedules/${schedule.id}/slots`,
            { signal },
          );
          return result.data.map((slot) => ({ ...slot, schedule }));
        }),
      );
      return data.flat().sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    },
    staleTime: 0,
  });
  const specialty = specialties.data?.data.find((s) => s.id === specialtyId);
  const doctor = doctors.data?.data.find((d) => d.id === doctorId);
  const booking = useMutation({
    mutationFn: () =>
      api.request(
        '/appointments',
        post({
          patientId: session!.patient!.id,
          scheduleId: chosen!.schedule.id,
          specialtyId,
          startsAt: chosen!.startsAt,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      ),
    onSuccess: async () => {
      setConfirm(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['appointments'] }),
        client.invalidateQueries({ queryKey: ['notifications'] }),
        client.invalidateQueries({ queryKey: ['slots'] }),
      ]);
      toast('Đã gửi lịch khám. Bệnh viện sẽ xác nhận với bạn.');
      navigate('/appointments', { replace: true, state: { booked: true } });
    },
    onError: () => {
      setConfirm(false);
      setChosen(null);
      void client.invalidateQueries({ queryKey: ['slots', doctorId, day] });
    },
  });
  const days = Array.from({ length: 7 }, (_, i) => {
    const value = new Date(`${todayKey()}T00:00:00+07:00`);
    value.setTime(value.getTime() + i * 86400000);
    return {
      key: todayKey(value),
      label:
        i === 0
          ? 'Hôm nay'
          : dateText(value.toISOString(), {
              weekday: 'short',
              day: undefined,
              month: undefined,
              year: undefined,
            }),
      number: dateText(value.toISOString(), { year: undefined }),
    };
  });
  return (
    <Screen title="Đặt lịch khám" subtitle="Chọn lịch phù hợp, an tâm thăm khám">
      <div className="booking-patient">
        <span className="patient-avatar">
          <UserRound size={22} />
        </span>
        <div>
          <small>ĐẶT LỊCH CHO</small>
          <strong>{session!.patient!.fullName}</strong>
          <span>{session!.patient!.code}</span>
        </div>
        <ShieldCheck size={22} />
      </div>
      <section className="card booking-section">
        <h2>
          <span className="step-number">1</span>Chuyên khoa & bác sĩ
        </h2>
        <State
          loading={specialties.isPending}
          error={specialties.error}
          retry={specialties.refetch}
        >
          <label className="field">
            Chuyên khoa
            <select
              value={specialtyId}
              required
              onChange={(e) => {
                setSpecialty(e.target.value);
                setDoctor('');
                setChosen(null);
                booking.reset();
              }}
            >
              <option value="">Chọn chuyên khoa</option>
              {specialties.data?.data.map((s) => (
                <option key={s.id} value={s.id}>
                  {cleanName(s.name)}
                </option>
              ))}
            </select>
          </label>
          {!specialties.data?.data.length && (
            <Empty
              title="Chưa có chuyên khoa"
              description="Danh mục đang được cập nhật. Vui lòng quay lại sau."
            />
          )}
        </State>
        {specialtyId && (
          <State loading={doctors.isPending} error={doctors.error} retry={doctors.refetch}>
            <div className="doctor-options">
              {doctors.data?.data.length ? (
                doctors.data.data.map((d) => (
                  <button
                    key={d.id}
                    className={`doctor-option ${doctorId === d.id ? 'selected' : ''}`}
                    onClick={() => {
                      setDoctor(d.id);
                      setChosen(null);
                      booking.reset();
                    }}
                    aria-pressed={doctorId === d.id}
                  >
                    <span className="doctor-avatar">
                      <Stethoscope size={24} />
                    </span>
                    <div>
                      <strong>{cleanName(d.fullName)}</strong>
                      <p>{cleanName(specialty?.name || '')}</p>
                    </div>
                    <span className="radio-indicator">
                      {doctorId === d.id && <Check size={12} />}
                    </span>
                  </button>
                ))
              ) : (
                <Empty
                  title="Chưa có bác sĩ"
                  description="Vui lòng chọn chuyên khoa khác hoặc liên hệ bệnh viện."
                />
              )}
            </div>
          </State>
        )}
      </section>
      <section className="card booking-section">
        <h2>
          <span className="step-number">2</span>Ngày & giờ khám
        </h2>
        <label className="field date-input-label">
          Ngày khám
          <input
            type="date"
            min={todayKey()}
            value={day}
            onChange={(e) => {
              if (e.target.value) {
                setDay(e.target.value);
                setChosen(null);
                booking.reset();
              }
            }}
          />
        </label>
        <div className="date-chips">
          {days.map((d) => (
            <button
              key={d.key}
              className={`date-chip ${day === d.key ? 'selected' : ''}`}
              aria-pressed={day === d.key}
              onClick={() => {
                setDay(d.key);
                setChosen(null);
                booking.reset();
              }}
            >
              <span>{d.label}</span>
              <strong>{d.number}</strong>
            </button>
          ))}
        </div>
        {!doctorId ? (
          <p className="section-hint">Chọn bác sĩ để xem khung giờ còn trống.</p>
        ) : (
          <State loading={slots.isPending} error={slots.error} retry={slots.refetch}>
            {slots.data?.length ? (
              <>
                <div className="slot-legend">
                  <span>
                    <i />
                    Còn chỗ
                  </span>
                  <span>
                    <i className="full" />
                    Hết chỗ
                  </span>
                </div>
                <div className="slots-grid">
                  {slots.data.map((slot) => (
                    <button
                      key={`${slot.schedule.id}-${slot.startsAt}`}
                      disabled={slot.remaining === 0}
                      aria-pressed={
                        chosen?.startsAt === slot.startsAt &&
                        chosen?.schedule.id === slot.schedule.id
                      }
                      className={`slot-button ${chosen?.startsAt === slot.startsAt && chosen?.schedule.id === slot.schedule.id ? 'selected' : ''}`}
                      onClick={() => {
                        setChosen(slot);
                        booking.reset();
                      }}
                    >
                      <strong>{timeText(slot.startsAt)}</strong>
                      <span>{slot.remaining > 0 ? `Còn ${slot.remaining} chỗ` : 'Hết chỗ'}</span>
                      <small>{slot.schedule.room}</small>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <Empty
                title="Chưa có khung giờ trống"
                description="Bạn hãy chọn ngày khác hoặc một bác sĩ khác nhé."
              />
            )}
          </State>
        )}
      </section>
      <section className="card booking-section">
        <h2>
          <span className="step-number">3</span>Thông tin thăm khám
        </h2>
        <label className="field">
          Lý do khám <span className="optional">(không bắt buộc)</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Nhập ngắn gọn lý do bạn muốn thăm khám…"
          />
        </label>
        <small className="character-count">{reason.length}/500</small>
      </section>
      <InlineError error={booking.error} />
      <div className="booking-footer">
        <p>
          <ShieldCheck size={15} />
          Thông tin của bạn được bảo mật
        </p>
        <Button
          fullWidth
          size="large"
          disabled={!chosen || !doctorId || booking.isPending}
          loading={booking.isPending}
          onClick={() => setConfirm(true)}
        >
          Tiếp tục xác nhận <ChevronRight size={18} />
        </Button>
      </div>
      <Confirm
        title="Xác nhận lịch khám"
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => booking.mutate()}
        pending={booking.isPending}
        confirmText="Gửi lịch khám"
      >
        <div className="confirmation-detail">
          <p>
            <UserRound size={17} />
            {session!.patient!.fullName}
          </p>
          <p>
            <Stethoscope size={17} />
            {cleanName(doctor?.fullName || '')}
          </p>
          <p>
            <CalendarDays size={17} />
            {chosen && dateText(chosen.startsAt)}
          </p>
          <p>
            <Clock3 size={17} />
            {chosen && timeText(chosen.startsAt)}
          </p>
          <p>
            <MapPin size={17} />
            {chosen?.schedule.room}
          </p>
        </div>
        {reason.trim() && <p className="confirmation-reason">Lý do khám: {reason.trim()}</p>}
        <p className="muted">
          Lịch của bạn sẽ ở trạng thái chờ xác nhận. Chưa phát sinh thanh toán ở bước này.
        </p>
      </Confirm>
    </Screen>
  );
}
