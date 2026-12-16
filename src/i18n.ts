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
  tabCompleted: 'المكتملة', secDownload: 'تنزيل', secYouTube: 'يوتيوب', secMusic: 'موسيقى',
  runningNow: 'جاري التنزيل', runningList: 'التنزيلات الجارية', noRunning: 'ماكو تنزيل جاري',
  completed: 'المكتملة', fAll: 'الكل', fVideos: 'فديوات', fAudio: 'صوتيات', sortBy: 'رتّب حسب',
  sDate: 'تاريخ التنزيل', sDur: 'مدة الفديو أو الصوت', sSize: 'حجم الملف', desc: 'تنازلي', asc: 'تصاعدي',
  newest: 'الأحدث أولاً', oldest: 'الأقدم أولاً', longest: 'الأطول أولاً', shortest: 'الأقصر أولاً', largest: 'الأكبر أولاً', smallest: 'الأصغر أولاً',
  files: 'ملفات', sortedBy: 'مرتبة حسب', longPressHint: 'دوس مطوّل على أي ملف للخيارات',
  today: 'اليوم', yesterday: 'أمس', moveToVault: 'نقل للخزنة', hiddenFromGallery: 'يختفي من الاستوديو', removeFromVault: 'إخراج من الخزنة',
  vault: 'الخزنة', releaseToOpen: 'افلت حتى تفتحها', pullForVault: 'اسحب لتحت للخزنة', enterPin: 'أدخل رمز الخزنة', newPin: 'اختار رمز من 4 أرقام', confirmPin: 'أعد الرمز',
  wrongPin: 'الرمز غلط', pinMismatch: 'الرمزين مو نفس الشي، جرّب مرة ثانية', erase: 'امسح', lock: 'اقفل',
  vaultHint: 'الملفات هنا ما تطلع بالاستوديو ولا بالمكتملة', vaultEmpty: 'الخزنة فارغة. دوس مطوّل على ملف بالمكتملة واختار «نقل للخزنة».',
  vaultOn: 'تفعيل الخزنة', changePin: 'تغيير الرمز', fingerprint: 'فتح بالبصمة', vaultNote: 'تفتحها من المكتملة: اسحب القائمة لتحت. ملفاتها ما تطلع بالاستوديو.',
  youtube: 'يوتيوب', ytNote: 'يوتيوب: للمقترحات والموسيقى بالرئيسية. انستا: للستوريات والحسابات الخاصة.',
  ytTitle: 'مقترحاتك من يوتيوب', ytSub: 'سجّل دخول بحسابك حتى تطلع نفس الفديوات اللي يقترحها عليك يوتيوب، واشتراكاتك، وقوائمك.',
  ytSignIn: 'سجّل دخول بيوتيوب', ytSignNote: 'تسجيل الدخول يصير بصفحة كوكل نفسها، والتطبيق ما يشوف كلمة السر', ytOr: 'أو شوف فديوات عامة',
  searchYT: 'ابحث بيوتيوب', searchMusic: 'ابحث عن أغنية أو فنان', chipRec: 'مقترحة لك', chipSubs: 'اشتراكاتك', chipWL: 'شاهدته لاحقاً',
  likedSongs: 'أغانيك اللي عجبتك', songs: 'أغاني', views: 'مشاهدة', feedError: 'ما كدرنا نجيب الفديوات. تأكد من النت وجرّب مرة ثانية.', vaultGalleryErr: 'ما كدرنا نشيله من الاستوديو، فما انتقل للخزنة.',
  preview: 'معاينة · ما نزل بعد', watchFirst: 'شاهد قبل التنزيل', loadingStream: 'دنجهّز الفديو…', streamError: 'ما كدرنا نشغّل المعاينة',
  accountsNote: 'تسجل بصفحة يوتيوب أو انستا نفسها، والتطبيق ما يشوف كلمة السر.', vaultReady: 'الخزنة جاهزة', bioUnavailable: 'البصمة مو متوفرة بهذا الجهاز',
  confirmCancelT: 'تلغي التنزيل؟', confirmCancelM: 'راح ينمسح «{t}» واللي نزل منه لحد هسه.', keepIt: 'لا، خليه', yesCancel: 'إي، ألغيه',
  signOutYTT: 'تسجّل خروج من يوتيوب؟', signOutYTM: 'راح تختفي مقترحاتك والموسيقى من الرئيسية لحد ما تسجّل دخول مرة ثانية. ملفاتك المنزّلة تبقى.',
  signOutIGT: 'تسجّل خروج من انستغرام؟', signOutIGM: 'ما راح تكدر تنزّل ستوريات أو من حسابات خاصة لحد ما تسجّل دخول مرة ثانية.', yesSignOut: 'إي، سجّل خروج',
  play2: 'تشغيل', downloadAll: 'نزّلها كلها', open: 'افتح',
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
  tabCompleted: 'Completed', secDownload: 'Download', secYouTube: 'YouTube', secMusic: 'Music',
  runningNow: 'Downloading', runningList: 'Running downloads', noRunning: 'Nothing is downloading',
  completed: 'Completed', fAll: 'All', fVideos: 'Videos', fAudio: 'Audio', sortBy: 'Sort by',
  sDate: 'Download date', sDur: 'Length', sSize: 'File size', desc: 'Descending', asc: 'Ascending',
  newest: 'Newest first', oldest: 'Oldest first', longest: 'Longest first', shortest: 'Shortest first', largest: 'Largest first', smallest: 'Smallest first',
  files: 'files', sortedBy: 'sorted by', longPressHint: 'Long-press a file for options',
  today: 'Today', yesterday: 'Yesterday', moveToVault: 'Move to vault', hiddenFromGallery: 'Hidden from Gallery', removeFromVault: 'Take out of vault',
  vault: 'Vault', releaseToOpen: 'Release to open', pullForVault: 'Pull down for the vault', enterPin: 'Enter vault code', newPin: 'Choose a 4-digit code', confirmPin: 'Repeat the code',
  wrongPin: 'Wrong code', pinMismatch: "Codes don't match, try again", erase: 'Delete', lock: 'Lock',
  vaultHint: "Files here don't show in Gallery or Completed", vaultEmpty: 'The vault is empty. Long-press a file in Completed and choose "Move to vault".',
  vaultOn: 'Enable vault', changePin: 'Change code', fingerprint: 'Unlock with fingerprint', vaultNote: 'Open it from Completed: pull the list down. Its files stay out of Gallery.',
  youtube: 'YouTube', ytNote: 'YouTube: recommendations and music on Home. Instagram: stories and private accounts.',
  ytTitle: 'Your YouTube recommendations', ytSub: 'Sign in to see the same videos YouTube suggests to you, your subscriptions and playlists.',
  ytSignIn: 'Sign in with YouTube', ytSignNote: "You sign in on Google's own page; the app never sees your password", ytOr: 'Or browse public videos',
  searchYT: 'Search YouTube', searchMusic: 'Search songs or artists', chipRec: 'For you', chipSubs: 'Subscriptions', chipWL: 'Watch later',
  likedSongs: 'Your liked songs', songs: 'Songs', views: 'views', feedError: "Couldn't load videos. Check your connection and try again.", vaultGalleryErr: "Couldn't remove it from the gallery, so it was not moved to the vault.",
  preview: 'Preview · not downloaded', watchFirst: 'Watch before downloading', loadingStream: 'Preparing video…', streamError: "Couldn't play the preview",
  accountsNote: 'You sign in on YouTube or Instagram\'s own page; the app never sees your password.', vaultReady: 'Vault is ready', bioUnavailable: 'Fingerprint is not available on this device',
  confirmCancelT: 'Cancel this download?', confirmCancelM: '"{t}" and what was downloaded so far will be removed.', keepIt: 'No, keep it', yesCancel: 'Yes, cancel',
  signOutYTT: 'Sign out of YouTube?', signOutYTM: 'Your recommendations and music disappear from Home until you sign in again. Downloaded files stay.',
  signOutIGT: 'Sign out of Instagram?', signOutIGM: "You won't be able to download stories or from private accounts until you sign in again.", yesSignOut: 'Yes, sign out',
  play2: 'Play', downloadAll: 'Download all', open: 'Open',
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
