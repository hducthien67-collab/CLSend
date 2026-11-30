import React, { useState, useMemo } from 'react';
import { 
  Scale, 
  ArrowLeft, 
  Search, 
  ShieldCheck, 
  AlertTriangle, 
  Copy, 
  Check, 
  FileText, 
  Layers, 
  ExternalLink,
  ChevronDown,
  Sparkles,
  Printer,
  Share2
} from 'lucide-react';
import { 
  OFFICIAL_TERMS_OF_SERVICE, 
  OFFICIAL_TERMS_OF_SERVICE_EN, 
  OFFICIAL_TERMS_OF_SERVICE_ZH,
  MainArticle, 
  SubClause 
} from '../data/officialTerms';
import { CloudSendLogo } from './CloudSendLogo';
import { SilkFabricBackground } from './SilkFabricBackground';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface TermsOfServicePageProps {
  onBack: () => void;
}

export const TermsOfServicePage: React.FC<TermsOfServicePageProps> = ({ onBack }) => {
  const { currentLang, setLanguage } = useLanguage();
  const isZh = currentLang === 'zh-CN' || currentLang === 'zh-TW';
  const pick = <T,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedClauseId, setCopiedClauseId] = useState<string | null>(null);

  // Active localized terms dataset across all 33 languages
  const activeTermsData = useMemo(() => {
    if (currentLang === 'vi') return OFFICIAL_TERMS_OF_SERVICE;
    if (currentLang === 'zh-CN') return OFFICIAL_TERMS_OF_SERVICE_ZH;
    if (currentLang === 'en') return OFFICIAL_TERMS_OF_SERVICE_EN;
    return OFFICIAL_TERMS_OF_SERVICE_EN.map((enArt, i) => {
      const viArt = OFFICIAL_TERMS_OF_SERVICE[i] || enArt;
      const zhArt = OFFICIAL_TERMS_OF_SERVICE_ZH[i] || enArt;
      return {
        ...enArt,
        articleNumber: pickLang(currentLang, viArt.articleNumber, enArt.articleNumber, zhArt.articleNumber),
        title: pickLang(currentLang, viArt.title, enArt.title, zhArt.title),
        categoryLabel: pickLang(currentLang, viArt.categoryLabel, enArt.categoryLabel, zhArt.categoryLabel),
        summary: pickLang(currentLang, viArt.summary, enArt.summary, zhArt.summary),
        subClauses: enArt.subClauses.map((enClause, j) => {
          const viClause = viArt.subClauses[j] || enClause;
          const zhClause = zhArt.subClauses[j] || enClause;
          return {
            ...enClause,
            title: pickLang(currentLang, viClause.title, enClause.title, zhClause.title),
            description: pickLang(currentLang, viClause.description, enClause.description, zhClause.description),
            severityLabel: pickLang(currentLang, viClause.severityLabel, enClause.severityLabel, zhClause.severityLabel),
            penalty: pickLang(currentLang, viClause.penalty, enClause.penalty, zhClause.penalty),
            examples: enClause.examples.map((ex, k) =>
              pickLang(currentLang, viClause.examples[k] ?? ex, ex, zhClause.examples[k] ?? ex)
            ),
          };
        }),
      };
    });
  }, [currentLang]);

  // Filter clauses based on category & search query
  const filteredArticles = useMemo(() => {
    return activeTermsData.map((article) => {
      // Category match
      const categoryMatch = selectedCategory === 'all' || article.category === selectedCategory || article.id === selectedCategory;
      if (!categoryMatch) return null;

      if (!searchQuery.trim()) return article;

      const q = searchQuery.toLowerCase().trim();
      const articleMatches = 
        article.title.toLowerCase().includes(q) || 
        article.summary.toLowerCase().includes(q) || 
        article.articleNumber.toLowerCase().includes(q);

      const matchingClauses = article.subClauses.filter((clause) => {
        return (
          clause.clauseNumber.toLowerCase().includes(q) ||
          clause.title.toLowerCase().includes(q) ||
          clause.description.toLowerCase().includes(q) ||
          clause.penalty.toLowerCase().includes(q) ||
          clause.examples.some(ex => ex.toLowerCase().includes(q))
        );
      });

      if (articleMatches) return article;
      if (matchingClauses.length > 0) {
        return {
          ...article,
          subClauses: matchingClauses
        };
      }
      return null;
    }).filter(Boolean) as MainArticle[];
  }, [searchQuery, selectedCategory, activeTermsData]);

  const totalClauses = useMemo(() => {
    return activeTermsData.reduce((acc, curr) => acc + curr.subClauses.length, 0);
  }, [activeTermsData]);

  const handleCopyCitation = (clause: SubClause, article: MainArticle) => {
    const citation = pick(
      '[Trích dẫn ClSend: {article} - Khoản {clause}: {title}]\nNội dung: {desc}\nChế tài: {penalty}\nNguồn chính thức: {origin}/?page=rules#clause-{id}',
      '[ClSend Citation: {article} - Clause {clause}: {title}]\nContent: {desc}\nPenalty: {penalty}\nOfficial Source: {origin}/?page=rules#clause-{id}',
      '[ClSend 条款引用: {article} - 第 {clause} 款: {title}]\n内容：{desc}\n处罚：{penalty}\n官方来源：{origin}/?page=rules#clause-{id}'
    )
      .replace('{article}', article.articleNumber)
      .replace('{clause}', clause.clauseNumber)
      .replace('{title}', clause.title)
      .replace('{desc}', clause.description)
      .replace('{penalty}', clause.penalty)
      .replace('{origin}', window.location.origin)
      .replace('{id}', clause.id);
    
    navigator.clipboard.writeText(citation);
    setCopiedClauseId(clause.id);
    setTimeout(() => setCopiedClauseId(null), 2500);
  };

  const getSeverityStyle = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'high':
        return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
      case 'medium':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      default:
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    }
  };

  return (
    <div className="min-h-screen bg-[#070b13] text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200 relative overflow-x-hidden">
      {/* Living Silk Wave Background */}
      <SilkFabricBackground className="fixed inset-0 pointer-events-none -z-10" intensity="subtle" showParticles={true} showGrid={false} />

      {/* Top Header */}
      <header className="sticky top-0 z-40 w-full bg-[#0b0f19]/90 backdrop-blur-md border-b border-slate-800/80 shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 hover:border-emerald-500/40 text-xs sm:text-sm font-semibold transition-all shadow-md active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-emerald-400" />
              <span>{pick('Quay lại ứng dụng', 'Back to App', '返回应用')}</span>
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-slate-800">
              <CloudSendLogo className="w-6 h-6 text-emerald-400" />
              <span className="font-bold text-white text-sm">ClSend Legal Portal</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div translate="no" className="notranslate flex items-center rounded-xl bg-slate-900 border border-slate-700/80 p-0.5">
              <button
                type="button"
                onClick={() => setLanguage('vi')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  currentLang === 'vi'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Tiếng Việt"
              >
                <span>🇻🇳</span>
                <span className="hidden sm:inline">Tiếng Việt</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  currentLang === 'en'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="English"
              >
                <span>🇬🇧</span>
                <span className="hidden sm:inline">English</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage('zh-CN')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                  isZh
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="中文 (简体 / 繁體)"
              >
                <span>🇨🇳</span>
                <span className="hidden sm:inline">中文</span>
              </button>
            </div>

            <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-semibold hidden sm:inline-block">
              {pick('v2.5 Ban hành 2026', 'v2.5 Issued 2026', 'v2.5 2026 年发布')}
            </span>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-6">
        <div className="p-6 sm:p-10 rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-900/90 to-emerald-950/40 border border-slate-800/90 shadow-2xl backdrop-blur-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
          
          <div className="max-w-3xl space-y-3 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <Scale className="w-3.5 h-3.5 text-emerald-400" />
              <span>{pick('Văn Bản Pháp Lý & Quy Chuẩn Cộng Đồng Chính Thức', 'Official Legal & Community Standards', '官方法律与社区安全标准')}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
              {pick('Bộ Luật Điều Khoản Sử Dụng & An Toàn Dữ Liệu ClSend', 'ClSend Terms of Service & Data Safety Regulations', 'ClSend 服务条款与数据安全规范')}
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {pick(
                'Căn cứ theo Luật An ninh mạng và các tiêu chuẩn bảo mật dữ liệu P2P quốc tế: Đây là bộ quy định có hiệu lực thi hành bắt buộc đối với mọi hoạt động truyền tệp, tải xuống, nhắn tin và lưu trữ đám mây trên hệ sinh thái ClSend.',
                'In accordance with Cybersecurity Laws and international P2P data protection standards: These regulations are legally binding on all file transfers, downloads, messaging, and cloud storage across the ClSend ecosystem.',
                '依据网络安全法规及国际 P2P 数据安全保护标准：本规范对 ClSend 生态内的所有文件传输、下载、消息交流及云端存储均具有强制约束力。'
              )}
            </p>

            {/* Quick Metrics & Anchor Navigation */}
            <div className="pt-2 flex flex-wrap items-center gap-3 sm:gap-6 text-xs text-slate-400">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{activeTermsData.length} {pick('Điều khoản chính', 'Main Articles', '条核心条款')}</span>
              </div>
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <span className="w-2 h-2 rounded-full bg-teal-400" />
                <span>{totalClauses} {pick('Khoản luật phân cấp (1.1, 1.2...)', 'Sub-clauses (1.1, 1.2...)', '项分级细则 (1.1, 1.2...)')}</span>
              </div>
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span>{pick('Cơ chế kháng cáo công bằng 48h', 'Fair 48h Appeal Mechanism', '48 小时公正申诉机制')}</span>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-2">
              <a
                href="#privacy-policy"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{pick('Chính Sách Bảo Mật Dữ Liệu (Privacy Policy)', 'Privacy Policy & Google Data Disclosure', '隐私政策与 Google 数据声明')}</span>
              </a>
              <a
                href="#terms-rules"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>{pick('Bộ Luật & Điều Khoản Sử Dụng', 'Terms of Service & Community Rules', '服务条款与社区规则')}</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Main Body */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-4 sm:py-6 space-y-6">

        {/* Official Privacy Policy & Google User Data Policy Section (Required for Google OAuth Verification) */}
        <section
          id="privacy-policy"
          className="rounded-3xl bg-slate-900/85 border border-emerald-500/30 shadow-2xl overflow-hidden backdrop-blur-md"
        >
          <div className="px-6 py-5 bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-950 border-b border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>{pick('Chính Sách Bảo Mật Chính Thức • Privacy Policy', 'Official Privacy Policy & Data Disclosure', '官方隐私政策与数据保护声明')}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {pick(
                  'Chính Sách Thu Thập, Sử Dụng & Bảo Vệ Dữ Liệu Người Dùng ClSend',
                  'ClSend Privacy Policy: Data Collection, Usage, Storage & Protection',
                  'ClSend 用户数据收集、使用与保护隐私政策'
                )}
              </h2>
              <p className="text-xs text-slate-400">
                {pick(
                  'Cập nhật gần nhất: 2026 • Áp dụng cho website https://clsend.vercel.app và ứng dụng ClSend Web / PWA.',
                  'Last Updated: 2026 • Applies to https://clsend.vercel.app and ClSend Web / PWA applications.',
                  '最后更新：2026 年 • 适用于 https://clsend.vercel.app 及 ClSend Web / PWA 应用。'
                )}
              </p>
            </div>
            <a
              href="/privacy.html"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-emerald-300 shrink-0 self-start sm:self-center"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{pick('Bản HTML tĩnh', 'Standalone Privacy Page', '独立隐私页面')}</span>
            </a>
          </div>

          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('1. Dữ liệu chúng tôi thu thập (Information We Collect)', '1. Information We Collect', '1. 我们收集的信息')}
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                <li>
                  <strong className="text-emerald-300">{pick('Dữ liệu Tài khoản Google (Google Sign-In): ', 'Google Account Data: ', 'Google 账号数据：')}</strong>
                  {pick(
                    'Khi bạn đăng nhập bằng Google, ClSend chỉ yêu cầu các thông tin cơ bản gồm: Họ tên hiển thị (Name), Địa chỉ Email (Email address), Ảnh đại diện (Profile photo URL) và Mã định danh duy nhất (UID).',
                    'When you sign in with Google, ClSend collects only basic profile information: your display name, email address, profile avatar URL, and unique user identifier (UID).',
                    '当您使用 Google 登录时，ClSend 仅收集基本资料信息：显示名称、电子邮箱、头像 URL 和唯一用户 ID (UID)。'
                  )}
                </li>
                <li>
                  <strong className="text-emerald-300">{pick('Nội dung & Tệp tin do bạn chủ động gửi: ', 'User-Provided Content & Files: ', '用户主动发送的内容与文件：')}</strong>
                  {pick(
                    'Tin nhắn phòng chat, ảnh, video và tệp tin mà bạn tự chọn tải lên để truyền qua P2P Relay hoặc lưu trong Kho Cloud Drive cá nhân.',
                    'Chat messages, photos, videos, and files you explicitly choose to upload for P2P/Relay transfer or save to your personal Cloud Drive.',
                    '您主动选择上传以通过 P2P/中继传输或保存到个人云盘的聊天消息、图片、视频及文件。'
                  )}
                </li>
                <li>
                  <strong className="text-emerald-300">{pick('Thông tin thiết bị & kết nối: ', 'Device & Presence Metadata: ', '设备与在线状态信息：')}</strong>
                  {pick(
                    'Tên thiết bị hiển thị (ví dụ: Windows PC, Android), trạng thái trực tuyến và tùy chọn ngôn ngữ để kết nối đúng thiết bị nhận tệp.',
                    'Device display name/type, online relay status, and language preference solely to discover and pair your devices.',
                    '设备名称/类型、在线中继状态和语言偏好，仅用于发现和配对您的设备。'
                  )}
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('2. Mục đích sử dụng dữ liệu (How We Use Data)', '2. How We Use Collected Data', '2. 我们如何使用收集的数据')}
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                <li>
                  {pick(
                    'Xác thực danh tính, tạo phiên đăng nhập an toàn và hiển thị tên/ảnh đại diện của bạn trong phòng chat hoặc thiết bị nhận tệp.',
                    'Authenticate your identity, maintain secure login sessions, and display your name/avatar to peers in chat rooms or file transfers.',
                    '验证您的身份、维护安全登录会话，并在聊天室或文件传输中向对端展示您的名称与头像。'
                  )}
                </li>
                <li>
                  {pick(
                    'Thực hiện truyền tải tệp tin theo thời gian thực, đồng bộ lịch sử phòng trò chuyện, danh sách bạn bè và kho lưu trữ cá nhân của bạn.',
                    'Deliver real-time file transfers, synchronize your chat rooms, friend connections, and personal cloud storage across your devices.',
                    '实现实时文件传输，并在您的设备间同步聊天室、好友关系与个人云盘文件。'
                  )}
                </li>
                <li>
                  {pick(
                    'Ngăn chặn thư rác, phần mềm độc hại và xử lý vi phạm theo Điều khoản Sử dụng để bảo vệ an toàn cộng đồng.',
                    'Prevent spam, malware distribution, and abuse in accordance with our Terms of Service.',
                    '依据服务条款防范垃圾信息、恶意软件及滥用行为，保障社区安全。'
                  )}
                </li>
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('3. Chia sẻ dữ liệu & Tuân thủ Chính sách Google API', '3. Data Sharing & Google API Limited Use Compliance', '3. 数据共享与 Google API 限制使用合规')}
              </h3>
              <p className="text-xs text-slate-300">
                {pick(
                  'ClSend cam kết KHÔNG bán, KHÔNG cho thuê và KHÔNG chia sẻ dữ liệu cá nhân hay dữ liệu tài khoản Google của bạn cho bất kỳ bên thứ ba nào phục vụ quảng cáo hoặc tiếp thị.',
                  'ClSend does NOT sell, rent, or share your personal data or Google user data with third-party advertisers, data brokers, or marketing networks.',
                  'ClSend 承诺绝不向任何第三方广告商、数据经纪商或营销网络出售、出租或共享您的个人数据或 Google 用户数据。'
                )}
              </p>
              <p className="text-xs text-emerald-200/90 bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-2.5">
                {pick(
                  'Việc sử dụng và truyền thông tin nhận được từ Google API của ClSend hoàn toàn tuân thủ Chính sách Dữ liệu Người dùng Dịch vụ API của Google (Google API Services User Data Policy), bao gồm các yêu cầu về Giới hạn Sử dụng (Limited Use).',
                  "ClSend's use and transfer to any other app of information received from Google APIs strictly adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
                  'ClSend 对来自 Google API 的任何信息的使用和传输均严格遵守《Google API 服务用户数据政策》，包括“限制使用”(Limited Use) 要求。'
                )}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('4. Lưu trữ, Bảo mật & Quyền Xóa Dữ Liệu', '4. Storage, Retention & Data Deletion Rights', '4. 存储、安全与数据删除权利')}
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                <li>
                  {pick(
                    'Toàn bộ dữ liệu truyền tải đều được mã hóa qua kết nối HTTPS/TLS và lưu trữ trên hạ tầng bảo mật Google Cloud / Firebase Firestore.',
                    'All communications are encrypted in transit via HTTPS/TLS and stored securely on Google Cloud / Firebase infrastructure with strict access controls.',
                    '所有通信均通过 HTTPS/TLS 加密传输，并安全存储在配备严格访问控制的 Google Cloud / Firebase 基础设施上。'
                  )}
                </li>
                <li>
                  {pick(
                    'Tệp tin truyền trực tiếp tạm thời (Relay) tự động hết hạn và bị xóa khỏi bộ nhớ đệm sau khi hoàn tất hoặc hết thời gian chờ.',
                    'Transient P2P/Relay file transfers expire automatically after completion or timeout.',
                    '临时 P2P/中继传输文件在传输完成或超时后会自动过期并清理。'
                  )}
                </li>
                <li>
                  {pick(
                    'Bạn có quyền xóa tin nhắn, xóa tệp Cloud Drive bất cứ lúc nào trong ứng dụng, hoặc gửi yêu cầu xóa toàn bộ tài khoản & dữ liệu về email hducthien67@gmail.com / support@clsend.app (xử lý trong 24–48 giờ).',
                    'You may delete your messages or Cloud Drive files directly in the app at any time, or request complete account and data deletion by emailing hducthien67@gmail.com or support@clsend.app (completed within 24–48 hours).',
                    '您随时可在应用内删除消息或云盘文件，也可发送邮件至 hducthien67@gmail.com 或 support@clsend.app 申请彻底删除账号与全部个人数据（24–48 小时内处理完成）。'
                  )}
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Search & Quick Category Filters */}
        <div id="terms-rules" className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-lg space-y-3">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(
                'Tìm kiếm theo từ khóa: 1.1, xúc phạm, mã độc, lừa đảo, cloud, P2P, khiếu nại...',
                'Search by keyword: 1.1, abuse, malware, cloud, P2P, appeal...',
                '按关键词搜索：1.1、侮辱、病毒、云盘、P2P、申诉...'
              )}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-slate-100 placeholder-slate-500 text-xs sm:text-sm focus:outline-hidden focus:border-emerald-500/60 transition-colors shadow-inner"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white px-1.5 py-0.5 rounded bg-slate-800 cursor-pointer"
              >
                {pick('Xóa', 'Clear', '清除')}
              </button>
            )}
          </div>

          {/* Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
              }`}
            >
              {pick('Tất cả điều khoản', 'All Articles', '全部条款')}
            </button>
            {activeTermsData.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => setSelectedCategory(art.category)}
                className={`px-3 py-1.5 rounded-xl font-semibold transition-all shrink-0 cursor-pointer ${
                  selectedCategory === art.category
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
                }`}
              >
                {art.articleNumber}: {art.categoryLabel}
              </button>
            ))}
          </div>
        </div>

        {/* List of Articles & SubClauses */}
        <div className="space-y-8">
          {filteredArticles.length === 0 ? (
            <div className="p-12 text-center bg-slate-900/60 border border-slate-800 rounded-3xl space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <h3 className="text-base font-bold text-white">
                {pick('Không tìm thấy điều khoản phù hợp', 'No matching terms found', '未找到匹配的条款')}
              </h3>
              <p className="text-xs text-slate-400">
                {pick(
                  'Thử tìm với từ khóa khác như "xúc phạm", "mã độc", "cloud", "1.1" hoặc chọn tab "Tất cả điều khoản".',
                  'Try searching with different keywords like "abuse", "malware", "cloud", "1.1" or select "All Articles".',
                  '请尝试搜索“侮辱”、“病毒”、“云盘”、“1.1”等其他关键词，或点击“全部条款”。'
                )}
              </p>
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setSelectedCategory('all'); }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                {pick('Xem lại toàn bộ điều khoản', 'View all terms', '查看全部条款')}
              </button>
            </div>
          ) : (
            filteredArticles.map((article) => (
              <div 
                key={article.id} 
                id={`article-${article.id}`}
                className="rounded-3xl bg-slate-900/70 border border-slate-800/90 shadow-xl overflow-hidden backdrop-blur-md transition-all hover:border-slate-700"
              >
                {/* Article Header */}
                <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-slate-900/95 to-slate-950 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 font-black text-xs border border-emerald-500/30">
                        {article.articleNumber}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">
                        • {article.categoryLabel}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      {article.title}
                    </h2>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {article.summary}
                    </p>
                  </div>
                  
                  <span className="text-xs font-mono text-slate-500 self-start sm:self-center shrink-0">
                    {article.subClauses.length} {pick('Khoản luật', 'Clauses', '项细则')}
                  </span>
                </div>

                {/* SubClauses List (1.1, 1.2, 1.3...) */}
                <div className="p-4 sm:p-6 space-y-4">
                  {article.subClauses.map((clause) => (
                    <div 
                      key={clause.id}
                      id={`clause-${clause.id}`}
                      className="p-4 sm:p-5 rounded-2xl bg-slate-950/80 border border-slate-800/80 hover:border-emerald-500/30 transition-all space-y-3 group/clause"
                    >
                      {/* Clause Title & Badges */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-900">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-mono font-bold text-xs border border-emerald-500/30">
                            {`${pick('Khoản', 'Clause', '第')} ${clause.clauseNumber}`}
                          </span>
                          <h3 className="font-bold text-white text-sm sm:text-base">
                            {clause.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${getSeverityStyle(clause.severity)}`}>
                            {clause.severityLabel}
                          </span>
                          
                          <button
                            type="button"
                            onClick={() => handleCopyCitation(clause, article)}
                            title={pick('Sao chép trích dẫn điều khoản này', 'Copy this clause citation', '复制此条款引用')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-emerald-300 text-[11px] font-medium transition-colors border border-slate-800 cursor-pointer"
                          >
                            {copiedClauseId === clause.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400">{pick('Đã chép', 'Copied', '已复制')}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>{pick('Trích dẫn', 'Cite', '引用')}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {clause.description}
                      </p>

                      {/* Prohibited Actions Checklist */}
                      {clause.examples && clause.examples.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                            {pick('Hành vi bị nghiêm cấm cụ thể:', 'Specifically prohibited actions:', '具体禁止行为：')}
                          </p>
                          <ul className="space-y-1 text-xs text-slate-300 pl-1">
                            {clause.examples.map((ex, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="text-rose-400 font-bold shrink-0">•</span>
                                <span>{ex}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Penalty Banner */}
                      <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-start gap-2 text-xs">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="leading-relaxed">
                          <strong className="text-amber-300">{pick('Biện pháp chế tài kỹ thuật: ', 'Technical sanction: ', '技术处罚措施：')}</strong>
                          <span className="text-slate-300">{clause.penalty}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Appeal and Legal Contact Section */}
        <div className="p-6 sm:p-8 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl text-center space-y-4">
          <h3 className="text-lg font-bold text-white flex items-center justify-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>{pick('Kênh Hỗ Trợ Pháp Lý & Tiếp Nhận Kháng Cáo Chính Thức', 'Official Legal Support & Appeal Channel', '官方法律支持与申诉受理通道')}</span>
          </h3>
          <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            {pick(
              'Nếu bạn phát hiện nội dung độc hại trên phòng chat hoặc tài khoản của bạn bị hệ thống AI kiểm duyệt nhầm lẫn, vui lòng liên hệ trực tiếp Ban Quản Trị qua kênh chính thức.',
              'If you detect harmful or prohibited content in chat rooms or your account was mistakenly restricted by automated AI moderation, please contact our administration team directly via our official channel.',
              '如您在聊天室中发现违规有害内容，或您的账号被 AI 自动审核系统误判限制，请通过官方渠道直接联系管理团队。'
            )}
          </p>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-400">
            <span>{pick('Kênh Hỗ Trợ & Khiếu Nại: ', 'Support & Appeals: ', '支持与申诉邮箱：')}</span>
            <strong className="text-white">support@clsend.app</strong>
          </div>
          <p className="text-[11px] text-slate-500">
            {pick(
              'Thời hạn xử lý và phản hồi kết quả xem xét: Trong vòng 24 - 48 giờ làm việc kể từ thời điểm tiếp nhận.',
              'Resolution and review response timeframe: Within 24 - 48 business hours from receipt.',
              '审核处理与反馈时效：收到申诉后 24 - 48 个工作小时内回复。'
            )}
          </p>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-6 text-center text-xs text-slate-500 border-t border-slate-900 bg-slate-950/80">
        <p>
          {pick(
            '© 2012 - 2026 ClSend P2P Cloud Suite • Văn bản Điều khoản & Quy tắc An toàn có hiệu lực từ ngày 01/01/2026.',
            '© 2012 - 2026 ClSend P2P Cloud Suite • Terms of Service & Safety Regulations effective from January 1, 2026.',
            '© 2012 - 2026 ClSend P2P Cloud Suite • 服务条款与安全规范自 2026 年 1 月 1 日起生效。'
          )}
        </p>
      </footer>
    </div>
  );
};
