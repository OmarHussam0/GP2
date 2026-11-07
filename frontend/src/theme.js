// تخصيص المظهر: اللون الرئيسي + وضع العرض، محفوظ في localStorage لكل متصفح
// TODO: حفظ المظهر على مستوى المستخدم في الخادم لاحقاً
const STORAGE_KEY = 'gp2_theme';

export const DEFAULT_THEME = { primary: '#05ab9e', mode: 'light' };

export const PRIMARY_SWATCHES = [
  '#16a34a', '#dc2626', '#4f46e5',
  '#9333ea', '#2563eb', '#05ab9e',
  '#ec4899', '#ea580c', '#1e5a80'
];

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// خلط لونين: ratio = نسبة اللون الثاني
function mix(hexA, hexB, ratio) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return '#' + a.map((v, i) => Math.round(v * (1 - ratio) + b[i] * ratio).toString(16).padStart(2, '0')).join('');
}

const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);

export function loadTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      primary: saved && isHex(saved.primary) ? saved.primary : DEFAULT_THEME.primary,
      mode: saved && saved.mode === 'dark' ? 'dark' : 'light'
    };
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function applyTheme(theme) {
  const root = document.documentElement;
  const dark = theme.mode === 'dark';
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  const set = (k, v) => root.style.setProperty(k, v);
  set('--color-primary', theme.primary);
  // في الوضع الداكن نفتّح اللون "الداكن" ليبقى النص مقروءاً على الخلفية الداكنة
  set('--color-primary-dark', dark ? mix(theme.primary, '#ffffff', 0.3) : mix(theme.primary, '#000000', 0.17));
  set('--color-primary-light', mix(theme.primary, '#ffffff', 0.45));
  set('--color-primary-tint', dark ? mix('#1a2221', theme.primary, 0.22) : mix(theme.primary, '#ffffff', 0.85));
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // تجاهل: المتصفح قد يمنع التخزين المحلي
  }
}
