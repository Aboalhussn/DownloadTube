export type Lang = 'ar' | 'en';

const ar = {
  tagline: 'نزّل من أي منصة',
  tapCircle: 'دوس على الدائرة',
  tapCircleSub: 'والصق رابط الفديو، أو شاركه من التطبيق',
  bubble: 'الفقاعة العائمة',
  bubbleSub: 'تطلع فوق يوتيوب وانستا وتيك توك',
  lastDownload: 'آخر تنزيل',
  tabHome: 'الرئيسية', tabDownloads: 'التنزيلات', tabSettings: 'الإعدادات',
  welcome: 'أهلاً بيك بـ',
  welcomeSub: 'نزّل أي فديو من يوتيوب وانستا وتيك توك بدوسة وحدة. بس نحتاج صلاحيتين:',
  permOverlay: 'الظهور فوق التطبيقات', permOverlaySub: 'حتى تطلع الفقاعة العائمة وانت بيوتيوب أو انستا',
  permNotif: 'الإشعارات', permNotifSub: 'حتى تعرف وين وصل التنزيل ومتى خلص',
  allow: 'اسمح', allowed: 'مسموح', start: 'يلا نبدي', later: 'بعدين',
  downloadVideo: 'تنزيل فديو', close: 'سدّ', paste: 'الصق', linkLabel: 'رابط الفديو',
  linkPlaceholder: 'الصق رابط من يوتيوب، انستا، تيك توك…',
  autoPasted: 'انلصق تلقائياً', single: 'فديو واحد', playlist: 'قائمة', items: 'عنصر',
  video: 'فديو', audio: 'صوت', quality: 'الجودة', trimOnly: 'نزّل جزء من الفديو بس',
  from: 'من', to: 'إلى', length: 'المدة', noWatermark: 'بدون علامة مائية',
  download: 'نزّل', fetching: 'دنجيب معلومات الفديو…', badLink: 'هذا الرابط ما يشتغل. تأكد منه وجرّب مرة ثانية.',
  needLogin: 'هذا المحتوى يحتاج تسجيل دخول بانستغرام من الإعدادات.',
  selectAll: 'كلها', chooseItems: 'اختار شنو تنزّل',
  downloads: 'التنزيلات', all: 'الكل', running: 'جاري', done: 'مكتمل', downloading: 'جاري التنزيل',
  paused: 'متوقف', failed: 'فشل', queued: 'بالانتظار', retry: 'جرّب مرة ثانية',
  pause: 'وقّف مؤقتاً', resume: 'كمّل', cancel: 'إلغاء', delete: 'حذف', share: 'مشاركة', inGallery: 'بالاستوديو',
  savedInGallery: 'كلها محفوظة بالاستوديو بألبوم',
  emptyTitle: 'ما عندك تنزيلات بعد', emptySub: 'دوس على الدائرة بالرئيسية وابدي أول تنزيل',
  clip: 'مقطع', back: 'التنزيلات', fullscreen: 'ملء الشاشة', exitFullscreen: 'خروج من ملء الشاشة',
  rotate: 'تدوير', speed: 'السرعة', downloaded: 'المنزّلة', redownloadAt: 'نزّلها بجودة',
  speedQuality: 'السرعة والجودة', back10: 'رجوع 10 ثواني', fwd10: 'قدّام 10 ثواني', play: 'تشغيل',
  settings: 'الإعدادات', sDownload: 'التنزيل', defQuality: 'الجودة الافتراضية', audioQuality: 'جودة الصوت',
  saveTo: 'مكان الحفظ', gallery: 'الاستوديو', sBubble: 'الفقاعة العائمة', bubbleOn: 'تشغيل الفقاعة',
  autoPaste: 'لصق الرابط تلقائياً', accounts: 'الحسابات', instagram: 'انستغرام', notLogged: 'غير مسجّل',
  logged: 'مسجّل', logout: 'تسجيل خروج', instaNote: 'للستوريات والحسابات الخاصة بس.', appearance: 'المظهر',
  darkMode: 'الوضع الليلي', language: 'اللغة', engine: 'المحرك', updateEngine: 'تحديث محرك التنزيل',
  version: 'الإصدار', updating: 'دنحدّث…', upToDate: 'المحرك محدّث', updated: 'تحدّث المحرك',
  started: 'بدا التنزيل', deleteConfirm: 'تحذف هذا الفديو من الجهاز؟', yesDelete: 'إي، احذف', no: 'لا',
  copiedLink: 'لقينا رابط بالحافظة', overlayNeeded: 'لازم تسمح بالظهور فوق التطبيقات حتى تشتغل الفقاعة',
  pickOne: 'اختار', estimated: 'تقريباً', unknownSize: 'الحجم غير معروف', mb: 'MB',
};

const en: typeof ar = {
  tagline: 'Download from any platform',
  tapCircle: 'Tap the circle',
  tapCircleSub: 'and paste a video link, or share it from the app',
  bubble: 'Floating bubble',
  bubbleSub: 'Shows over YouTube, Instagram and TikTok',
  lastDownload: 'Last download',
  tabHome: 'Home', tabDownloads: 'Downloads', tabSettings: 'Settings',
  welcome: 'Welcome to',
  welcomeSub: 'Download any video from YouTube, Instagram and TikTok in one tap. We just need two permissions:',
  permOverlay: 'Display over other apps', permOverlaySub: 'So the floating bubble shows while you watch',
  permNotif: 'Notifications', permNotifSub: 'So you know how a download is going and when it ends',
  allow: 'Allow', allowed: 'Allowed', start: "Let's go", later: 'Later',
  downloadVideo: 'Download video', close: 'Close', paste: 'Paste', linkLabel: 'Video link',
  linkPlaceholder: 'Paste a YouTube, Instagram, TikTok link…',
  autoPasted: 'Pasted automatically', single: 'single video', playlist: 'Playlist', items: 'items',
  video: 'Video', audio: 'Audio', quality: 'Quality', trimOnly: 'Download only a part',
  from: 'From', to: 'To', length: 'Length', noWatermark: 'No watermark',
  download: 'Download', fetching: 'Getting video info…', badLink: "This link doesn't work. Check it and try again.",
  needLogin: 'This needs an Instagram login in Settings.',
  selectAll: 'All', chooseItems: 'Choose what to download',
  downloads: 'Downloads', all: 'All', running: 'Running', done: 'Done', downloading: 'Downloading',
  paused: 'Paused', failed: 'Failed', queued: 'Queued', retry: 'Try again',
  pause: 'Pause', resume: 'Resume', cancel: 'Cancel', delete: 'Delete', share: 'Share', inGallery: 'In Gallery',
  savedInGallery: 'Everything is saved in the Gallery album',
  emptyTitle: 'No downloads yet', emptySub: 'Tap the circle on Home to start your first download',
  clip: 'clip', back: 'Downloads', fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen',
  rotate: 'Rotate', speed: 'Speed', downloaded: 'Downloaded', redownloadAt: 'Download at',
  speedQuality: 'Speed and quality', back10: 'Back 10 seconds', fwd10: 'Forward 10 seconds', play: 'Play',
  settings: 'Settings', sDownload: 'Download', defQuality: 'Default quality', audioQuality: 'Audio quality',
  saveTo: 'Save to', gallery: 'Gallery', sBubble: 'Floating bubble', bubbleOn: 'Show bubble',
  autoPaste: 'Auto-paste links', accounts: 'Accounts', instagram: 'Instagram', notLogged: 'Not signed in',
  logged: 'Signed in', logout: 'Sign out', instaNote: 'Only for stories and private accounts.', appearance: 'Appearance',
  darkMode: 'Dark mode', language: 'Language', engine: 'Engine', updateEngine: 'Update download engine',
  version: 'Version', updating: 'Updating…', upToDate: 'Engine is up to date', updated: 'Engine updated',
  started: 'Download started', deleteConfirm: 'Delete this video from the device?', yesDelete: 'Yes, delete', no: 'No',
  copiedLink: 'Found a link on the clipboard', overlayNeeded: 'Allow "display over other apps" for the bubble to work',
  pickOne: 'Pick', estimated: 'approx.', unknownSize: 'Size unknown', mb: 'MB',
};

export const dict = { ar, en };
export type Strings = typeof ar;

export function sourceName(extractor: string, lang: Lang): string {
  const e = extractor.toLowerCase();
  const n: Record<string, [string, string]> = {
    youtube: ['يوتيوب', 'YouTube'], instagram: ['انستغرام', 'Instagram'], tiktok: ['تيك توك', 'TikTok'],
    facebook: ['فيسبوك', 'Facebook'], twitter: ['إكس', 'X'], snapchat: ['سناب', 'Snapchat'],
  };
  const k = Object.keys(n).find((x) => e.includes(x));
  return k ? n[k][lang === 'ar' ? 0 : 1] : extractor || (lang === 'ar' ? 'رابط' : 'Link');
}

export function fmtTime(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p = (x: number) => String(x).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

export function fmtMB(bytes: number): string {
  if (!bytes) return '—';
  const mb = bytes / 1e6;
  return (mb >= 100 ? mb.toFixed(0) : mb.toFixed(1)) + ' MB';
}
