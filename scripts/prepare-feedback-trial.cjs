const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const request = require('supertest');
const { configureDatabase } = require('./database-env.cjs');
const { assertApplicationDatabase } = require('./application-database.cjs');

async function main() {
  configureDatabase();
  if (assertApplicationDatabase(process.env.DATABASE_URL) !== 'minh_an_miniapp') {
    throw new Error('Trial requires the dedicated Mini App database');
  }
  const { createApp } = require('../dist/app');
  const { db } = require('../dist/config/database');
  const app = createApp();
  const local = path.join(__dirname, '..', '.local');
  const adminFile = fs.readFileSync(path.join(local, 'admin-access.txt'), 'utf8');
  const email = adminFile.match(/^Email: (.+)$/m)?.[1];
  const password = adminFile.match(/^Password: (.+)$/m)?.[1];
  const issuedRefreshTokens = [];
  let adminToken;
  let trialUserId;

  async function api(method, endpoint, token, body, patientId) {
    let call = request(app)[method]('/api/v1' + endpoint);
    if (token) call = call.auth(token, { type: 'bearer' });
    if (patientId) call = call.set('X-Patient-Id', patientId);
    if (body) call = call.send(body);
    const response = await call;
    if (response.status >= 400 || !response.body.success) {
      throw new Error(`Trial API failed at ${endpoint}: ${response.status}`);
    }
    return response.body;
  }
  try {
    const login = await api('post', '/auth/login', null, { email, password });
    adminToken = login.data.accessToken;
    issuedRefreshTokens.push(login.data.refreshToken);
    const code = 'MA-FEEDBACK-TEST';
    let patient = await db.patient.findUnique({ where: { code } });
    if (patient && (patient.fullName !== 'Hồ sơ thử đánh giá Mini App' || !patient.active)) {
      throw new Error('Patient code is already used by another profile');
    }
    if (!patient) {
      patient = (
        await api('post', '/patients', adminToken, {
          code,
          fullName: 'Hồ sơ thử đánh giá Mini App',
          dateOfBirth: '2000-01-01',
          gender: 'OTHER',
        })
      ).data;
    }
    const previous = await db.satisfactionFeedback.findFirst({
      where: {
        patientId: patient.id,
        comment: '[KIỂM THỬ] Đánh giá mẫu để kiểm tra báo cáo admin.',
      },
    });
    let feedbackId = previous?.id;
    if (!feedbackId) {
      const trialEmail = `feedback-trial-${crypto.randomBytes(6).toString('hex')}@demo.invalid`;
      const trialPassword = 'Trial!' + crypto.randomBytes(18).toString('hex');
      trialUserId = (
        await api('post', '/users', adminToken, {
          email: trialEmail,
          password: trialPassword,
          role: 'PATIENT',
        })
      ).data.id;
      const session = await api('post', '/auth/login', null, {
        email: trialEmail,
        password: trialPassword,
      });
      const patientToken = session.data.accessToken;
      issuedRefreshTokens.push(session.data.refreshToken);
      const invitation = await api('post', '/patient-links/invitations', adminToken, {
        patientId: patient.id,
        relationship: 'SELF',
        expiresInMinutes: 15,
      });
      await api('post', '/patient-links', patientToken, { linkCode: invitation.data.linkCode });
      const feedback = await api(
        'post',
        '/feedback',
        patientToken,
        {
          rating: 5,
          comment: '[KIỂM THỬ] Đánh giá mẫu để kiểm tra báo cáo admin.',
        },
        patient.id,
      );
      feedbackId = feedback.data.id;
    }
    const report = await api(
      'get',
      '/admin/feedback?limit=100&search=' + encodeURIComponent(patient.fullName),
      adminToken,
    );
    if (
      !report.data.some(
        (row) => row.id === feedbackId && row.rating === 5 && row.patient?.code === code,
      )
    ) {
      throw new Error('Submitted feedback did not appear in the admin report');
    }
    console.log(
      'Verified patient invitation, patient feedback submission and persisted admin report through authenticated APIs.',
    );
    const invitation = await api('post', '/patient-links/invitations', adminToken, {
      patientId: patient.id,
      relationship: 'SELF',
      expiresInMinutes: 60,
    });
    const expires = new Date(invitation.data.expiresAt).toLocaleString('vi-VN', {
      timeZone: 'Asia/Bangkok',
    });
    fs.writeFileSync(
      path.join(local, 'feedback-trial.txt'),
      [
        'HỒ SƠ THỬ ĐÁNH GIÁ MINI APP',
        `Mã hồ sơ: ${code}`,
        `Tên: ${patient.fullName}`,
        `Mã liên kết một lần: ${invitation.data.linkCode}`,
        `Hết hạn (giờ Việt Nam): ${expires}`,
        '',
        'Trên bản Zalo Device kết nối backend minh_an_miniapp:',
        '1. Tiếp tục với Zalo để xác thực tài khoản của bạn.',
        '2. Chọn / liên kết hồ sơ → Liên kết hồ sơ → nhập mã liên kết ở trên.',
        '3. Chọn hồ sơ MA-FEEDBACK-TEST → Đánh giá hài lòng → chấm sao và gửi góp ý.',
        '4. Mở admin → Báo cáo hài lòng → tìm tên hồ sơ thử.',
        '',
        'Trong báo cáo đã có một đánh giá mẫu 5 sao với nội dung [KIỂM THỬ].',
        'Mã liên kết cần được nhập bằng tài khoản Zalo của bạn. Chưa tự liên kết tài khoản Zalo.',
        'Preview trình duyệt dùng dữ liệu mô phỏng. Đánh giá thật cần bản Device trỏ đúng backend.',
        'Bản Zalo/public đã phát hành cần cập nhật API/config trước khi dùng mã này nếu đang trỏ backend cũ.',
        '',
      ].join('\n'),
      { mode: 0o600 },
    );
    console.log(
      `Prepared test profile ${code} and a one-time link valid until ${expires} (Vietnam time).`,
    );
    console.log('Private linking instructions saved in .local/feedback-trial.txt.');
  } finally {
    try {
      if (trialUserId && adminToken)
        await api('patch', '/users/' + trialUserId, adminToken, { active: false });
      if (issuedRefreshTokens.length) {
        await db.refreshSession.updateMany({
          where: {
            tokenHash: {
              in: issuedRefreshTokens.map((token) =>
                crypto.createHash('sha256').update(token).digest('hex'),
              ),
            },
          },
          data: { revokedAt: new Date() },
        });
      }
    } finally {
      await db.$disconnect();
    }
  }
}
main().catch((error) => {
  // Log only a controlled stage label, never HTTP response bodies or credentials.
  console.error('Could not complete feedback trial preparation. Recheck API/database access.');
  process.exitCode = 1;
});
