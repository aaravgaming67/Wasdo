export const INDIAN_CITIES = [
  'Chennai',
  'Bengaluru',
  'Mumbai',
  'Delhi NCR',
  'Hyderabad',
  'Pune',
  'Kolkata',
  'Kochi',
  'Coimbatore',
] as const;

export const CITY_OTHER_VALUE = 'Other';

export const GPU_PRESETS = [
  'RTX 4090',
  'RTX 4080',
  'RTX 4070 Ti / Super',
  'RTX 4060 / 4060 Ti',
  'RTX 3070 / 3080',
  'RTX 3060 / 3060 Ti',
  'GTX 1660 Super / RTX 3050',
  'AMD RX 7800 XT / 7900',
] as const;

export const CPU_PRESETS = [
  'Intel Core i9 (13th/14th Gen)',
  'Intel Core i7 (12th–14th Gen)',
  'Intel Core i5 (12th–14th Gen)',
  'AMD Ryzen 9 7000/9000',
  'AMD Ryzen 7 5800X3D / 7800X3D',
  'AMD Ryzen 5 5600 / 7600',
] as const;

export const RAM_PRESETS = [
  '16 GB DDR4/DDR5',
  '32 GB DDR4/DDR5',
  '64 GB DDR5',
] as const;

export const MONITOR_HZ_PRESETS = [144, 165, 240, 360, 540] as const;

export const MAX_GALLERY_PHOTOS = 6;

export function isStandardIndianCity(city: string): boolean {
  const normalized = city.trim().toLowerCase();
  return INDIAN_CITIES.some((c) => c.toLowerCase() === normalized);
}

export function matchStandardIndianCity(city: string): string | null {
  const normalized = city.trim().toLowerCase();
  return INDIAN_CITIES.find((c) => c.toLowerCase() === normalized) || null;
}

export function normalizeLegacyGpu(raw?: string): string {
  const val = (raw || '').trim();
  const exact = GPU_PRESETS.find((p) => p.toLowerCase() === val.toLowerCase());
  if (exact) return exact;
  const lower = val.toLowerCase();
  if (lower.includes('4090')) return 'RTX 4090';
  if (lower.includes('4080')) return 'RTX 4080';
  if (lower.includes('4070')) return 'RTX 4070 Ti / Super';
  if (lower.includes('4060')) return 'RTX 4060 / 4060 Ti';
  if (lower.includes('3080') || lower.includes('3070')) return 'RTX 3070 / 3080';
  if (lower.includes('3060')) return 'RTX 3060 / 3060 Ti';
  if (lower.includes('1660') || lower.includes('3050')) return 'GTX 1660 Super / RTX 3050';
  if (lower.includes('7800') || lower.includes('7900') || lower.includes('rx')) {
    return 'AMD RX 7800 XT / 7900';
  }
  return GPU_PRESETS[3];
}

export function normalizeLegacyCpu(raw?: string): string {
  const val = (raw || '').trim();
  const exact = CPU_PRESETS.find((p) => p.toLowerCase() === val.toLowerCase());
  if (exact) return exact;
  const lower = val.toLowerCase();
  if (lower.includes('i9')) return 'Intel Core i9 (13th/14th Gen)';
  if (lower.includes('i7')) return 'Intel Core i7 (12th–14th Gen)';
  if (lower.includes('i5')) return 'Intel Core i5 (12th–14th Gen)';
  if (lower.includes('ryzen 9')) return 'AMD Ryzen 9 7000/9000';
  if (lower.includes('ryzen 7') || lower.includes('x3d')) {
    return 'AMD Ryzen 7 5800X3D / 7800X3D';
  }
  if (lower.includes('ryzen 5')) return 'AMD Ryzen 5 5600 / 7600';
  return CPU_PRESETS[1];
}

export function normalizeLegacyRam(raw?: string): string {
  const val = (raw || '').trim();
  const exact = RAM_PRESETS.find((p) => p.toLowerCase() === val.toLowerCase());
  if (exact) return exact;
  const lower = val.toLowerCase();
  if (lower.includes('64')) return '64 GB DDR5';
  if (lower.includes('32')) return '32 GB DDR4/DDR5';
  if (lower.includes('16')) return '16 GB DDR4/DDR5';
  return RAM_PRESETS[1];
}

export function normalizeLegacyMonitorHz(raw?: number): number {
  const num = Number(raw) || 240;
  let closest: number = MONITOR_HZ_PRESETS[0];
  let bestDiff = Math.abs(num - closest);
  for (const preset of MONITOR_HZ_PRESETS) {
    const diff = Math.abs(num - preset);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = preset;
    }
  }
  return closest;
}
