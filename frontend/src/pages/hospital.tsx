import { Clock3, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { openPhone } from 'zmp-sdk/apis';
import { Button } from 'zmp-ui';
import { useApiQuery } from '../lib/queries';
import type { Hospital as HospitalInfo } from '../lib/types';
import { HospitalArt, Screen, State, useToast } from '../components/ui';
export function Hospital() {
  const query = useApiQuery<HospitalInfo>(['hospital'], '/hospital', { public: true });
  const toast = useToast();
  async function callHospital() {
    const phone = query.data?.data.phone;
    if (!phone || !/^\+?[0-9]{8,15}$/.test(phone) || /^0+$/.test(phone)) return;
    if (!window.APP_ID) {
      window.location.href = `tel:${phone}`;
      return;
    }
    try {
      await openPhone({ phoneNumber: phone });
    } catch {
      toast('Chưa mở được màn hình gọi. Bạn có thể gọi số liên hệ được hiển thị phía trên.');
    }
  }
  return (
    <Screen title="Thông tin bệnh viện">
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data && (
          <>
            <section className="hospital-intro">
              <HospitalArt />
              <h2>{query.data.data.name}</h2>
              <p>Thông tin liên hệ & thời gian làm việc</p>
            </section>
            <section className="card hospital-contact">
              <div>
                <MapPin size={22} />
                <section>
                  <h3>Địa chỉ</h3>
                  <p>{query.data.data.address}</p>
                </section>
              </div>
              <div>
                <Clock3 size={22} />
                <section>
                  <h3>Giờ làm việc</h3>
                  <p>{query.data.data.workingHours}</p>
                </section>
              </div>
              <div>
                <Phone size={22} />
                <section>
                  <h3>Điện thoại</h3>
                  <p>{query.data.data.phone}</p>
                </section>
              </div>
              <div>
                <Mail size={22} />
                <section>
                  <h3>Email</h3>
                  <p>{query.data.data.email}</p>
                </section>
              </div>
            </section>
            {/^[+]?[0-9]{8,15}$/.test(query.data.data.phone) &&
              !/^0+$/.test(query.data.data.phone) && (
                <Button fullWidth onClick={() => void callHospital()}>
                  <Phone size={18} />
                  Liên hệ bệnh viện
                </Button>
              )}
            <div className="info-note">
              <ShieldCheck size={20} />
              <p>
                Thông tin hiện tại là dữ liệu mẫu. Địa chỉ, giờ làm việc và số liên hệ chính thức sẽ
                do bệnh viện cập nhật.
              </p>
            </div>
          </>
        )}
      </State>
    </Screen>
  );
}
