import type { Envelope, Tokens } from './types';
import { previewEnabled } from './preview-mode';

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}
const messages: Record<string, string> = {
  ERP_NOT_CONFIGURED: 'Chưa bật kết nối ERP. Cần cấu hình kết nối riêng ở máy chủ.',
  ERP_MAPPING_REQUIRED: 'Chưa ánh xạ view bệnh nhân ERP hoặc view chưa tồn tại.',
  ERP_UNAVAILABLE: 'Chưa truy cập được ERP. Kiểm tra cấu hình, quyền đọc và ánh xạ ở máy chủ.',
  QR_UNAVAILABLE:
    'Chưa quét được QR trong môi trường này. Bạn có thể dán mã liên kết do bệnh viện cấp.',
  ZALO_INVALID_TOKEN: 'Chưa xác thực được phiên Zalo. Vui lòng mở lại Mini App và thử lại.',
  ZALO_UNAVAILABLE: 'Zalo đang phản hồi chậm. Bạn vui lòng thử lại sau.',
  ZALO_SDK_UNAVAILABLE:
    'Chưa lấy được phiên xác thực Zalo. Simulator có thể không cấp token thật; hãy thử chế độ Device trong Zalo.',
  LINK_CODE_INVALID:
    'Mã liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng. Vui lòng liên hệ quầy tiếp đón.',
  ACTIVE_PATIENT_REQUIRED: 'Vui lòng chọn hồ sơ bệnh nhân để tiếp tục.',
  ACTIVE_PATIENT_FORBIDDEN: 'Hồ sơ này không còn được liên kết. Vui lòng chọn lại hồ sơ.',
  PROFILE_SWITCH_BUSY: 'Vui lòng chờ thao tác hiện tại hoàn tất trước khi đổi hồ sơ.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng.',
  INVALID_TOKEN: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  UNAUTHORIZED: 'Vui lòng đăng nhập để tiếp tục.',
  TOKEN_REUSED: 'Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.',
  SLOT_FULL: 'Khung giờ vừa được đặt hết. Bạn vui lòng chọn giờ khác.',
  PATIENT_CONFLICT: 'Bạn đã có lịch khám trùng thời gian này.',
  PAST_SLOT: 'Khung giờ này đã qua. Vui lòng chọn giờ khác.',
  INVALID_SLOT: 'Khung giờ không hợp lệ. Vui lòng tải lại lịch.',
  CANCELLATION_CLOSED: 'Lịch khám đã bắt đầu nên không thể hủy.',
  VISIT_IN_PROGRESS: 'Bạn đang được phục vụ, không thể hủy lịch.',
  INVALID_TRANSITION: 'Trạng thái đã thay đổi. Vui lòng tải lại danh sách.',
  ALREADY_PAID: 'Hóa đơn đã được thanh toán hoặc không còn khả dụng.',
  IDEMPOTENCY_CONFLICT: 'Yêu cầu thanh toán không còn phù hợp. Vui lòng tải lại hóa đơn.',
  TOTAL_MISMATCH: 'Hóa đơn cần được nhân viên kiểm tra lại trước khi thanh toán.',
  FORBIDDEN: 'Tài khoản không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Không tìm thấy dữ liệu hoặc bạn chưa được cấp quyền xem.',
  VALIDATION_ERROR: 'Vui lòng kiểm tra thông tin đã nhập.',
  RATE_LIMITED: 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau ít phút.',
  NETWORK_ERROR: 'Chưa kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.',
  REQUEST_TIMEOUT: 'Máy chủ phản hồi chậm. Vui lòng thử lại.',
  PATIENT_ACCOUNT_REQUIRED: 'Giao diện này dành cho bệnh nhân. Vui lòng dùng tài khoản bệnh nhân.',
};
export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? messages[error.code] || 'Chưa thể thực hiện yêu cầu. Vui lòng thử lại.'
    : 'Có lỗi xảy ra. Vui lòng thử lại.';
}

export function createApiClient(
  baseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1',
  fetcher: typeof fetch = (...args) => fetch(...args),
  allowPreview = true,
) {
  let tokens: Tokens | null = null;
  let activePatientId: string | null = null;
  let generation = 0;
  let refreshing: Promise<void> | null = null;
  let expired: (() => void) | undefined;
  const base = baseUrl.replace(/\/$/, '');
  async function send<T>(
    path: string,
    options: RequestInit = {},
    access?: string,
  ): Promise<Envelope<T>> {
    if (allowPreview && import.meta.env.DEV && previewEnabled()) {
      const { previewRequest } = await import('./preview-data');
      return previewRequest<T>(path, options, activePatientId);
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    const abort = () => controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    if (options.signal?.aborted) controller.abort();
    try {
      const headers = new Headers(options.headers);
      const host = new URL(base, window.location.origin).hostname;
      if (host.endsWith('.ngrok-free.dev') || host.endsWith('.ngrok-free.app')) {
        headers.set('ngrok-skip-browser-warning', '1');
      }
      if (options.body) headers.set('Content-Type', 'application/json');
      if (access) headers.set('Authorization', `Bearer ${access}`);
      const response = await fetcher(`${base}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
        credentials: 'omit',
        cache: 'no-store',
      });
      const payload = (await response.json().catch(() => null)) as Envelope<T> | null;
      if (!response.ok || !payload?.success)
        throw new ApiError(
          payload?.meta?.code || (response.status === 429 ? 'RATE_LIMITED' : 'SERVER_ERROR'),
          response.status,
        );
      return payload;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      throw new ApiError(controller.signal.aborted ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR', 0);
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener('abort', abort);
    }
  }
  async function refresh() {
    if (!refreshing) {
      const current = generation;
      const refreshToken = tokens?.refreshToken;
      if (!refreshToken) throw new ApiError('INVALID_TOKEN', 401);
      refreshing = send<Tokens>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      })
        .then((response) => {
          if (generation !== current) throw new ApiError('INVALID_TOKEN', 401);
          tokens = response.data;
        })
        .catch((error) => {
          if (generation === current) {
            tokens = null;
            generation++;
            expired?.();
          }
          throw error;
        })
        .finally(() => {
          refreshing = null;
        });
    }
    await refreshing;
  }
  return {
    setTokens(value: Tokens | null) {
      generation++;
      tokens = value;
      if (!value) activePatientId = null;
    },
    setPatientId(value: string | null) {
      activePatientId = value;
    },
    onExpired(callback: () => void) {
      expired = callback;
    },
    publicRequest: send,
    async request<T>(path: string, options: RequestInit = {}): Promise<Envelope<T>> {
      const current = generation;
      const patientId =
        path.startsWith('/auth/') || path.startsWith('/patient-links') ? null : activePatientId;
      const headers = new Headers(options.headers);
      if (patientId) headers.set('X-Patient-Id', patientId);
      const scopedOptions = { ...options, headers };
      const access = tokens?.accessToken;
      if (!access) throw new ApiError('UNAUTHORIZED', 401);
      try {
        return await send<T>(path, scopedOptions, access);
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          error.status !== 401 ||
          !['INVALID_TOKEN', 'UNAUTHORIZED'].includes(error.code) ||
          current !== generation
        )
          throw error;
        // A parallel request may already have rotated the token. Only rotate once.
        if (tokens?.accessToken === access) await refresh();
        if (!tokens) throw new ApiError('INVALID_TOKEN', 401);
        if (patientId !== null && patientId !== activePatientId)
          throw new DOMException('Profile changed', 'AbortError');
        return send<T>(path, scopedOptions, tokens.accessToken);
      }
    },
  };
}
export const api = createApiClient();
export const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
