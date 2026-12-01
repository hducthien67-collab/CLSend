import React from 'react';
import {
  Bell,
  Laptop,
  LogOut,
  Mail,
  Monitor,
  Phone,
  RefreshCw,
  Smartphone,
  Tablet,
  Tv,
} from 'lucide-react';
import { LoginSession } from '../types';
import {
  DesktopNotificationPermissionState,
  requestNotificationPermission,
  sendDesktopMessageNotification,
  setDesktopNotificationsEnabled,
} from '../../utils/desktopNotification';

interface SecuritySettingsTabProps {
  desktopNotifPermission: DesktopNotificationPermissionState;
  setDesktopNotifPermission: (p: DesktopNotificationPermissionState) => void;
  desktopNotifEnabled: boolean;
  setDesktopNotifEnabled: (v: boolean) => void;
  currentLinkedPhone: string;
  phoneInput: string;
  setPhoneInput: (v: string) => void;
  isLinkingPhone: boolean;
  phoneLinkError: string | null;
  phoneLinkSuccess: string | null;
  onLinkPhoneSubmit: (e: React.FormEvent) => void;
  isLinkedEmail: boolean;
  linkEmailInput: string;
  setLinkEmailInput: (v: string) => void;
  isLinkingEmailDirect: boolean;
  linkEmailError: string | null;
  linkEmailSuccess: string | null;
  onLinkEmailSubmit: (e: React.FormEvent) => void;
  onLinkGoogleSubmit: () => void;
  isGoogleUser: boolean;
  currentPassword: string;
  setCurrentPassword: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmNewPassword: string;
  setConfirmNewPassword: (v: string) => void;
  isUpdatingPassword: boolean;
  passwordError: string | null;
  passwordSuccess: string | null;
  onChangePasswordSubmit: (e: React.FormEvent) => void;
  sessions: LoginSession[];
  onRefreshSessions: () => void;
  onLogoutSession: (sessionId: string) => void;
  onDirectLogout: () => void;
  formatSessionTime: (isoString?: string) => string;
  t: (key: string) => string;
  pick: (vi: string, en: string, zh: string) => string;
}

export const SecuritySettingsTab: React.FC<SecuritySettingsTabProps> = ({
  desktopNotifPermission,
  setDesktopNotifPermission,
  desktopNotifEnabled,
  setDesktopNotifEnabled,
  currentLinkedPhone,
  phoneInput,
  setPhoneInput,
  isLinkingPhone,
  phoneLinkError,
  phoneLinkSuccess,
  onLinkPhoneSubmit,
  isLinkedEmail,
  linkEmailInput,
  setLinkEmailInput,
  isLinkingEmailDirect,
  linkEmailError,
  linkEmailSuccess,
  onLinkEmailSubmit,
  onLinkGoogleSubmit,
  isGoogleUser,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmNewPassword,
  setConfirmNewPassword,
  isUpdatingPassword,
  passwordError,
  passwordSuccess,
  onChangePasswordSubmit,
  sessions,
  onRefreshSessions,
  onLogoutSession,
  onDirectLogout,
  formatSessionTime,
  t,
  pick,
}) => {
  const renderDeviceIconByType = (type: string, sizeClass = 'w-4 h-4') => {
    switch (type) {
      case 'mobile':
        return <Smartphone className={`${sizeClass} text-emerald-400`} />;
      case 'tablet':
        return <Tablet className={`${sizeClass} text-emerald-400`} />;
      case 'desktop':
        return <Monitor className={`${sizeClass} text-emerald-400`} />;
      case 'tv':
        return <Tv className={`${sizeClass} text-amber-400`} />;
      case 'laptop':
      default:
        return <Laptop className={`${sizeClass} text-emerald-400`} />;
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div>
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-400" />
          <span>{pick('Cài đặt Thông báo & Bảo mật tài khoản', 'Notifications & Account Security', '通知与账号安全设置')}</span>
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          {pick(
            'Quản lý thông báo góc màn hình, mật khẩu, Email / SĐT liên kết và phiên đăng nhập.',
            'Manage OS corner notifications, password, linked Email / Phone and login sessions.',
            '管理桌面通知、密码、绑定邮箱/手机号及登录会话。'
          )}
        </p>
      </div>

      {/* Thông báo nổi góc màn hình khi xem tab khác */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Thông báo nổi góc màn hình (khi xem tab khác)', 'Screen Corner Notifications (background tabs)', '桌面右下角弹窗通知（后台标签页）')}</span>
              </h3>
              {desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron' ? (
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                  {desktopNotifEnabled ? pick('Đã bật & Sẵn sàng', 'Enabled & Ready', '已开启就绪') : pick('Đang tạm tắt', 'Paused', '已暂停')}
                </span>
              ) : desktopNotifPermission === 'denied' ? (
                <span className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                  {pick('Trình duyệt đang chặn', 'Blocked by browser', '已被浏览器拦截')}
                </span>
              ) : desktopNotifPermission === 'unsupported' ? (
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-medium">
                  {pick('Không hỗ trợ', 'Unsupported', '不支持')}
                </span>
              ) : (
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                  {pick('Chưa cấp quyền', 'Permission needed', '需要授权')}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {desktopNotifPermission === 'denied'
                ? pick(
                    'Bạn đã chặn thông báo trong trình duyệt. Hãy bấm biểu tượng ổ khóa / cài đặt cạnh thanh địa chỉ web để chuyển mục Thông báo sang Cho phép.',
                    'Notifications are blocked in browser settings. Click the lock/tune icon beside the address bar and set Notifications to Allow.',
                    '您已在浏览器中屏蔽通知。请点击地址栏左侧的锁/设置图标，将“通知”设为“允许”。'
                  )
                : pick(
                    'Hiển thị khung thông báo của Windows / macOS ở góc dưới màn hình khi có tin nhắn mới lúc bạn đang mở tab khác (giữ tab ClSend mở nền hoặc cài ứng dụng).',
                    'Shows native Windows / macOS corner alerts for new messages while you browse other tabs (keep ClSend open in background or install the app).',
                    '当您在其他标签页浏览时，通过系统右下角弹出新消息提醒（请保持 ClSend 后台开启或安装桌面应用）。'
                  )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && desktopNotifEnabled && (
              <button
                type="button"
                onClick={() => {
                  sendDesktopMessageNotification({
                    senderName: 'ClSend',
                    text: pick(
                      'Thông báo góc màn hình hoạt động bình thường! Tin nhắn mới sẽ hiện tại đây.',
                      'Corner notification works! Incoming messages will pop up right here.',
                      '桌面角标通知运行正常！新消息将会在这里弹出。'
                    ),
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {pick('Thử thông báo', 'Test alert', '测试通知')}
              </button>
            )}

            {desktopNotifPermission === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  const perm = await requestNotificationPermission();
                  setDesktopNotifPermission(perm);
                  if (perm === 'granted') {
                    setDesktopNotificationsEnabled(true);
                    setDesktopNotifEnabled(true);
                    sendDesktopMessageNotification({
                      senderName: 'ClSend',
                      text: pick(
                        'Đã bật thông báo nổi ở góc màn hình khi xem tab khác.',
                        'Screen corner notifications are now enabled.',
                        '桌面右下角通知已开启。'
                      ),
                    });
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {pick('Cấp quyền ngay', 'Allow notifications', '立即授权')}
              </button>
            )}

            {(desktopNotifPermission === 'granted' || desktopNotifPermission === 'electron') && (
              <button
                type="button"
                role="switch"
                aria-checked={desktopNotifEnabled}
                onClick={() => {
                  const next = !desktopNotifEnabled;
                  setDesktopNotificationsEnabled(next);
                  setDesktopNotifEnabled(next);
                }}
                className="w-11 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer shrink-0 bg-slate-800 border border-slate-700"
                style={{ backgroundColor: desktopNotifEnabled ? '#10b981' : undefined }}
              >
                <span
                  className={`w-[18px] h-[18px] rounded-full bg-white shadow transition-transform ${
                    desktopNotifEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Liên kết Số điện thoại & Email đồng bộ bảo mật */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <form onSubmit={onLinkPhoneSubmit} className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-emerald-400" />
              <span>{pick('Số điện thoại liên kết', 'Linked Phone Number', '绑定手机号')}</span>
            </h3>
            {currentLinkedPhone && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                {pick('Đã lưu', 'Saved', '已绑定')}
              </span>
            )}
          </div>
          {phoneLinkError && <div className="p-2 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px]">{phoneLinkError}</div>}
          {phoneLinkSuccess && <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px]">{phoneLinkSuccess}</div>}
          <div className="flex gap-2">
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="09xx xxx xxx / +84..."
              className="flex-1 min-w-0 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white font-mono"
            />
            <button
              type="submit"
              disabled={isLinkingPhone}
              className="px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/30 text-emerald-300 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isLinkingPhone ? '...' : pick('Lưu SĐT', 'Save', '保存')}
            </button>
          </div>
        </form>

        <form onSubmit={onLinkEmailSubmit} className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-sky-400" />
              <span>{pick('Email / Gmail liên kết', 'Linked Email / Gmail', '绑定邮箱 / Gmail')}</span>
            </h3>
            {isLinkedEmail && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono">
                {pick('Đã liên kết', 'Linked', '已绑定')}
              </span>
            )}
          </div>
          {linkEmailError && <div className="p-2 rounded bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[11px]">{linkEmailError}</div>}
          {linkEmailSuccess && <div className="p-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px]">{linkEmailSuccess}</div>}
          <div className="flex gap-2">
            <input
              type="email"
              value={linkEmailInput}
              onChange={(e) => setLinkEmailInput(e.target.value)}
              placeholder="yourname@gmail.com"
              className="flex-1 min-w-0 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white font-mono"
            />
            <button
              type="submit"
              disabled={isLinkingEmailDirect}
              className="px-3 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/30 text-sky-300 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isLinkingEmailDirect ? '...' : pick('Lưu Email', 'Save', '保存')}
            </button>
          </div>
          <button
            type="button"
            onClick={onLinkGoogleSubmit}
            disabled={isLinkingEmailDirect}
            className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
          >
            {pick('Đồng bộ trực tiếp với tài khoản Google', 'Sync directly with Google account', '直接同步 Google 账号')}
          </button>
        </form>
      </div>

      {/* Đổi mật khẩu */}
      {!isGoogleUser && (
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold text-white">{pick('Đổi Mật Khẩu', 'Change Password', '修改密码')}</h3>
          {passwordError && <div className="p-2 rounded bg-rose-500/10 text-rose-300 text-xs">{passwordError}</div>}
          {passwordSuccess && <div className="p-2 rounded bg-emerald-500/10 text-emerald-300 text-xs">{passwordSuccess}</div>}

          <form onSubmit={onChangePasswordSubmit} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={pick('Mật khẩu cũ', 'Current password', '当前密码')}
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={pick('Mật khẩu mới', 'New password', '新密码')}
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder={pick('Nhập lại mới', 'Confirm new', '确认新密码')}
                className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
              />
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold"
              >
                {pick('Đổi mật khẩu', 'Update password', '更新密码')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Phiên đăng nhập */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white">
            {pick('Thiết bị đang đăng nhập ({n})', 'Signed-in Devices ({n})', '已登录设备 ({n})').replace('{n}', String(sessions.length))}
          </h3>
          <button type="button" onClick={onRefreshSessions} className="p-1 rounded bg-slate-900 text-slate-400 hover:text-white">
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
        <div className="space-y-1.5">
          {sessions.map((sess) => (
            <div key={sess.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {renderDeviceIconByType(sess.deviceType || 'laptop', 'w-4 h-4')}
                <div>
                  <div className="text-xs font-bold text-white">{sess.deviceName}</div>
                  <div className="text-[10px] text-slate-400">
                    {sess.location || pick('Việt Nam', 'Unknown Location', '未知位置')} • {formatSessionTime(sess.loginAt)}
                  </div>
                </div>
              </div>
              {sess.isCurrent ? (
                <span className="text-[10px] text-emerald-400 font-bold">{pick('Máy này', 'This device', '本机')}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onLogoutSession(sess.id)}
                  className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-300 text-[10px]"
                >
                  {t('nav.logout')}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Đăng xuất */}
      <div className="bg-slate-950/60 border border-rose-500/20 rounded-xl p-4 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-white">{pick('Đăng xuất tài khoản', 'Log Out Account', '退出账号登录')}</div>
          <div className="text-[10px] text-slate-400">
            {pick('Kết thúc phiên làm việc hiện tại trên thiết bị này', 'End the current session on this device', '结束此设备上的当前登录会话')}
          </div>
        </div>
        <button
          type="button"
          onClick={onDirectLogout}
          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{t('nav.logout')}</span>
        </button>
      </div>
    </div>
  );
};
