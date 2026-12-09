import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bot, MessageSquarePlus, Send } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { openPhone } from 'zmp-sdk/apis';
import { api, ApiError, errorMessage, post } from '../lib/api';
import { useSession } from '../lib/session';
import { previewEnabled, previewUrl } from '../lib/preview-mode';
import './chat.css';

type Action = { id: string; label: string; type: string; value?: string };
type Reply = {
  message: string;
  actions: Action[];
  cards: { title: string; detail?: string; actions?: Action[] }[];
};
type Entry = { revision: number; userText: string; reply: Reply };
type Conversation = { revision: number; history: Entry[]; welcome: Reply };
type Input = {
  requestId: string;
  revision: number;
  text?: string;
  actionId?: string;
  date?: string;
};

const guest = 'minh-an:chat:guest';
const resume = 'minh-an:chat:resume';
const day = (value = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(value);
const routes = new Set([
  '/login',
  '/profiles',
  '/appointments',
  '/records',
  '/results',
  '/invoices',
  '/hospital',
  '/help',
]);

function chatKey(scope: string) {
  const guestKey = scope !== guest ? localStorage.getItem(guest) : null;
  if (guestKey && sessionStorage.getItem(resume) === guestKey) {
    localStorage.setItem(scope, guestKey);
    localStorage.removeItem(guest);
    sessionStorage.removeItem(resume);
    return guestKey;
  }
  const key = localStorage.getItem(scope) ?? crypto.randomUUID();
  localStorage.setItem(scope, key);
  return key;
}

export function Chat() {
  const { session } = useSession();
  const scope = session?.patient ? `minh-an:chat:${session.user.id}:${session.patient.id}` : guest;
  return (
    <ChatConversation
      key={scope}
      scope={scope}
      needsProfile={Boolean(session && !session.patient)}
    />
  );
}

function ChatConversation({ scope, needsProfile }: { scope: string; needsProfile: boolean }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [key, setKey] = useState(() => chatKey(scope));
  const [conversation, setConversation] = useState<Conversation>();
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const [picker, setPicker] = useState<Action>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState<Input>();
  const [load, setLoad] = useState(0);
  const busy = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);
  const request = scope === guest ? api.publicRequest : api.request;
  const preview = previewEnabled();

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    setError(undefined);
    request<Conversation>('/chat', { headers: { 'X-Chat-Key': key }, signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setConversation(data);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.code === 'CHAT_NOT_FOUND') reset();
        else setError(cause);
      });
    return () => controller.abort();
  }, [key, request, preview, load]);
  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [conversation, retry, picker]);

  function reset() {
    const next = crypto.randomUUID();
    localStorage.setItem(scope, next);
    if (scope === guest) sessionStorage.removeItem(resume);
    setConversation(undefined);
    setPicker(undefined);
    setRetry(undefined);
    setKey(next);
  }

  const mutation = useMutation({
    mutationFn: (input: Input) =>
      request<Entry>('/chat', { ...post(input), headers: { 'X-Chat-Key': key } }),
  });
  const navigation = useMutation({
    mutationFn: (action: Action) =>
      request<Action>('/chat/action', {
        ...post({ actionId: action.id, revision: conversation?.revision }),
        headers: { 'X-Chat-Key': key },
      }),
  });
  const pending = mutation.isPending || navigation.isPending;

  async function send(input: Input) {
    if (busy.current || !conversation) return;
    busy.current = true;
    setError(undefined);
    setRetry(input);
    try {
      const { data } = await mutation.mutateAsync(input);
      setConversation((previous) =>
        previous && data.revision > previous.revision
          ? {
              ...previous,
              revision: data.revision,
              history: [...previous.history, data].slice(-40),
            }
          : previous,
      );
      if (input.text) setText((current) => (current.trim() === input.text ? '' : current));
      setRetry(undefined);
      setPicker(undefined);
      void cache.invalidateQueries({ queryKey: ['appointments'] });
      void cache.invalidateQueries({ queryKey: ['slots'] });
    } catch (cause) {
      if (cause instanceof ApiError && ['CHAT_STALE', 'CHAT_NOT_FOUND'].includes(cause.code)) {
        setRetry(undefined);
        setPicker(undefined);
        setConversation(undefined);
        setLoad((value) => value + 1);
      } else {
        if (cause instanceof ApiError && [400, 403, 422].includes(cause.status))
          setRetry(undefined);
        setError(cause);
      }
    } finally {
      busy.current = false;
    }
  }

  function input(payload: Pick<Input, 'text' | 'actionId' | 'date'>) {
    if (!conversation) return;
    void send({ ...payload, requestId: crypto.randomUUID(), revision: conversation.revision });
  }
  async function choose(action: Action) {
    if (busy.current || retry || !conversation) return;
    if (action.type === 'OPEN_DATE_PICKER') {
      setDate(day());
      setPicker(action);
      return;
    }
    if (!['LINK', 'CALL'].includes(action.type)) {
      input({ actionId: action.id });
      return;
    }
    busy.current = true;
    setError(undefined);
    try {
      const { data } = await navigation.mutateAsync(action);
      if (data.type === 'CALL' && /^\+?\d{3,15}$/.test(data.value ?? '')) {
        if (window.APP_ID) await openPhone({ phoneNumber: data.value! });
        else window.location.href = 'tel:' + data.value;
      }
      if (data.type === 'LINK' && routes.has(data.value ?? '')) {
        if (scope === guest && ['/login', '/profiles'].includes(data.value!))
          sessionStorage.setItem(resume, key);
        navigate(data.value!, { state: { from: '/chat' } });
      }
    } catch (cause) {
      if (cause instanceof ApiError && ['CHAT_STALE', 'CHAT_NOT_FOUND'].includes(cause.code)) {
        setConversation(undefined);
        setLoad((value) => value + 1);
      } else setError(cause);
    } finally {
      busy.current = false;
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!retry && text.trim()) input({ text: text.trim() });
  }
  const chips = (actions: Action[]) => (
    <div className="chat-actions">
      {actions.map((action) => (
        <button
          type="button"
          key={action.id}
          disabled={pending || !!retry}
          className={action.type === 'CONFIRM_BOOKING' ? 'chat-confirm' : ''}
          onClick={() => void choose(action)}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
  const answer = (reply: Reply, active: boolean) => (
    <div className="chat-answer">
      <p className="chat-bubble">{reply.message}</p>
      {reply.cards.map((card, index) => (
        <article className="chat-card" key={index}>
          <strong>{card.title}</strong>
          {card.detail && <p>{card.detail}</p>}
          {active && card.actions && chips(card.actions)}
        </article>
      ))}
      {active && chips(reply.actions)}
    </div>
  );

  return (
    <section className="chat-screen" aria-label="Trợ lý bệnh viện">
      <header className="chat-header">
        <Link to={scope === guest ? '/help' : '/'} aria-label="Quay lại">
          <ArrowLeft size={22} />
        </Link>
        <span className="chat-avatar">
          <Bot size={23} />
        </span>
        <h1>Trợ lý bệnh viện</h1>
        <button
          type="button"
          disabled={pending || preview}
          onClick={reset}
          aria-label="Bắt đầu cuộc trò chuyện mới"
        >
          <MessageSquarePlus size={21} />
        </button>
      </header>
      <div className="chat-thread" role="log" aria-live="polite">
        {needsProfile && !preview && (
          <Link className="chat-profile-link" to="/profiles" state={{ from: '/chat' }}>
            Chọn hồ sơ để mở hội thoại của bạn
          </Link>
        )}
        {preview && (
          <div className="chat-preview">
            <p>Chế độ xem thử dùng dữ liệu mẫu. Chat thật kết nối với máy chủ bệnh viện.</p>
            <a href={previewUrl(false, true)}>Mở chat thật</a>
          </div>
        )}
        {!preview && !conversation && !error && (
          <p className="chat-notice">Đang tải cuộc trò chuyện…</p>
        )}
        {conversation && (
          <>
            {answer(conversation.welcome, conversation.history.length === 0)}
            {conversation.history.map(({ revision, userText, reply }) => (
              <div className="chat-turn" key={revision}>
                <p className="chat-bubble chat-user">{userText}</p>
                {answer(reply, conversation.revision === revision)}
              </div>
            ))}
          </>
        )}
        {mutation.isPending && retry && (
          <>
            {retry.text && <p className="chat-bubble chat-user">{retry.text}</p>}
            <p className="chat-notice">Đang trả lời…</p>
          </>
        )}
        {error != null && (
          <div className="chat-notice" role="alert">
            <span>
              {error instanceof ApiError && error.code === 'CHAT_INVALID_DATE'
                ? 'Vui lòng chọn ngày trong vòng một năm kể từ hôm nay.'
                : errorMessage(error)}
            </span>
            {retry ? (
              <button type="button" onClick={() => void send(retry)}>
                Thử lại
              </button>
            ) : !conversation ? (
              <button type="button" onClick={() => setLoad((value) => value + 1)}>
                Tải lại
              </button>
            ) : null}
          </div>
        )}
        <div ref={bottom} />
      </div>
      {picker && (
        <form
          className="chat-date"
          onSubmit={(event) => {
            event.preventDefault();
            input({ actionId: picker.id, date });
          }}
        >
          <label htmlFor="chat-date">Ngày khám</label>
          <input
            id="chat-date"
            type="date"
            min={day()}
            max={day(new Date(Date.now() + 366 * 86400000))}
            value={date}
            required
            onChange={(event) => setDate(event.target.value)}
          />
          <button type="submit" disabled={pending || !!retry}>
            Chọn
          </button>
          <button type="button" disabled={pending} onClick={() => setPicker(undefined)}>
            Đóng
          </button>
        </form>
      )}
      <form className="chat-composer" onSubmit={submit}>
        <input
          aria-label="Tin nhắn"
          placeholder="Nhập câu hỏi…"
          value={text}
          maxLength={1000}
          disabled={!conversation || pending || !!retry}
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type="submit"
          aria-label="Gửi tin nhắn"
          disabled={!conversation || !text.trim() || pending || !!retry}
        >
          <Send size={20} />
        </button>
      </form>
    </section>
  );
}
