import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from 'zmp-ui';
import { InlineError, Screen } from '../components/ui';
import { api, post } from '../lib/api';
import { useSession } from '../lib/session';
import { previewEnabled } from '../lib/preview-mode';

const ratings = ['Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'];

export function Feedback() {
  const { session } = useSession();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const mutation = useMutation({
    mutationFn: () => api.request('/feedback', post({ rating, comment: comment.trim() })),
  });
  return (
    <Screen title="Đánh giá hài lòng" subtitle="Ý kiến của bạn giúp bệnh viện phục vụ tốt hơn">
      {mutation.isSuccess ? (
        <section className="card feedback-success" role="status">
          <CheckCircle2 size={44} />
          <h2>Cảm ơn bạn đã chia sẻ!</h2>
          <p>
            {previewEnabled()
              ? 'Đã gửi đánh giá mẫu trong chế độ xem thử.'
              : 'Bệnh viện đã nhận được đánh giá và góp ý của bạn.'}
          </p>
          <Link className="pill-link" to="/">
            Về trang chủ
          </Link>
        </section>
      ) : (
        <form
          className="card form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (rating && !mutation.isPending) mutation.mutate();
          }}
        >
          <div>
            <h2>Bạn hài lòng với trải nghiệm tại bệnh viện như thế nào?</h2>
            <p>Hồ sơ: {session!.patient!.fullName}</p>
          </div>
          <fieldset className="feedback-rating" disabled={mutation.isPending}>
            <legend>Mức độ hài lòng (bắt buộc)</legend>
            <div className="feedback-stars">
              {ratings.map((label, index) => (
                <label key={label} className={rating === index + 1 ? 'selected' : ''}>
                  <input
                    type="radio"
                    name="rating"
                    value={index + 1}
                    checked={rating === index + 1}
                    onChange={() => setRating(index + 1)}
                    required
                    aria-label={`${index + 1} sao - ${label}`}
                  />
                  <Star
                    size={28}
                    aria-hidden="true"
                    fill={rating >= index + 1 ? 'currentColor' : 'none'}
                  />
                  <span>{index + 1}</span>
                </label>
              ))}
            </div>
            <p aria-live="polite">{rating ? ratings[rating - 1] : 'Chọn từ 1 đến 5 sao'}</p>
          </fieldset>
          <label className="field">
            Góp ý của bạn (không bắt buộc)
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={5}
              maxLength={2000}
              disabled={mutation.isPending}
              placeholder="Điều gì khiến bạn hài lòng hoặc cần cải thiện?"
            />
            <small>{comment.length}/2000 ký tự</small>
          </label>
          <p className="page-footnote">
            Góp ý được gửi kèm hồ sơ đang chọn. Vui lòng không ghi thông tin y tế nhạy cảm trong nội
            dung.
          </p>
          <InlineError error={mutation.error} />
          <Button
            htmlType="submit"
            fullWidth
            size="large"
            loading={mutation.isPending}
            disabled={!rating || mutation.isPending}
          >
            Gửi đánh giá
          </Button>
        </form>
      )}
    </Screen>
  );
}
