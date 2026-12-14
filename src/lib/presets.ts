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
  // NVIDIA RTX 50 Series
  'RTX 5090',
  'RTX 5080',
  'RTX 5070 Ti',
  'RTX 5070',
  'RTX 5060 Ti',
  'RTX 5060',
  // NVIDIA RTX 40 Series
  'RTX 4090',
  'RTX 4080 / 4080 Super',
  'RTX 4070 Ti / Super',
  'RTX 4070',
  'RTX 4060 Ti',
  'RTX 4060',
  // NVIDIA RTX 30 Series
  'RTX 3090 / 3090 Ti',
  'RTX 3080 / 3080 Ti',
  'RTX 3070 / 3070 Ti',
  'RTX 3060 Ti',
  'RTX 3060',
  'RTX 3050',
  // NVIDIA RTX 20 Series
  'RTX 2080 / 2080 Super / Ti',
  'RTX 2070 / 2070 Super',
  'RTX 2060 / 2060 Super',
  // NVIDIA GTX Series
  'GTX 1660 Ti / 1660 Super',
  'GTX 1650 / 1650 Super',
  'GTX 1080 / 1080 Ti',
  'GTX 1070 / 1070 Ti',
  'GTX 1060',
  'GTX 1050 Ti',
  // AMD Radeon Series
  'AMD RX 9070 / 9070 XT',
  'AMD RX 7900 XT / XTX',
  'AMD RX 7800 XT',
  'AMD RX 7700 XT',
  'AMD RX 7600 / 7600 XT',
  'AMD RX 6800 / 6800 XT',
  'AMD RX 6700 XT / 6750 XT',
  'AMD RX 6600 / 6600 XT',
  'AMD RX 570 / 580',
  // Intel Arc & Entry
  'Intel Arc B580 / B570',
  'Intel Arc A770 / A750',
  'AMD Radeon / Intel Integrated Entry GPU',
] as const;

export const CPU_PRESETS = [
  // Intel Core Ultra (Series 2)
  'Intel Core Ultra 9 (Series 2)',
  'Intel Core Ultra 7 (Series 2)',
  'Intel Core Ultra 5 (Series 2)',
  // Intel Core 12th–14th Gen
  'Intel Core i9 (13th/14th Gen)',
  'Intel Core i9 (12th Gen)',
  'Intel Core i7 (13th/14th Gen)',
  'Intel Core i7 (12th Gen)',
  'Intel Core i5 (13th/14th Gen)',
  'Intel Core i5 (12th Gen)',
  'Intel Core i3 (12th–14th Gen)',
  // Intel Core 8th–11th Gen & Xeon
  'Intel Core i9 (10th/11th Gen)',
  'Intel Core i7 (10th/11th Gen)',
  'Intel Core i5 (10th/11th Gen)',
  'Intel Core i5 / i7 (8th/9th Gen)',
  'Intel Xeon Workstation CPU',
  // AMD Ryzen 9000 / 7000 / 5000 / 3000 Series
  'AMD Ryzen 9 9900X / 9950X',
  'AMD Ryzen 9 7900X / 7950X3D',
  'AMD Ryzen 9 5900X / 5950X',
  'AMD Ryzen 7 9800X3D / 9700X',
  'AMD Ryzen 7 7800X3D / 7700X',
  'AMD Ryzen 7 5800X3D / 5700X3D',
  'AMD Ryzen 7 3700X / 5700X',
  'AMD Ryzen 5 9600X',
  'AMD Ryzen 5 7600 / 7600X',
  'AMD Ryzen 5 5600 / 5600X',
  'AMD Ryzen 5 3600 / 4500',
  'AMD Ryzen 3 (3000/4000/5000)',
] as const;

export const RAM_PRESETS = [
  '8 GB DDR4',
  '16 GB DDR4',
  '16 GB DDR5',
  '32 GB DDR4',
  '32 GB DDR5',
  '64 GB DDR4',
  '64 GB DDR5',
  '128 GB DDR5',
] as const;

export const MONITOR_HZ_PRESETS = [
  60,
  75,
  100,
  120,
  144,
  165,
  180,
  200,
  240,
  280,
  300,
  360,
  480,
  540,
  600,
] as const;

export const SIM_WHEELBASE_PRESETS = [
  'Simucube 2 Pro Direct Drive (25Nm) + Load Cell Pedals',
  'Fanatec Podium DD1/DD2 (20–25Nm) + ClubSport Pedals',
  'Moza R12 / R16 Direct Drive + CRP Hydraulic Pedals',
  'Moza R9 / Fanatec CSL DD (8–9Nm) + Load Cell Pedals',
  'Moza R5 / Thrustmaster T818 Direct Drive',
  'Thrustmaster T300 RS GT / T-GT II',
  'Logitech G29 / G923 / G Pro DD Wheel + Shifter',
] as const;

export const SIM_DISPLAY_MOTION_PRESETS = [
  '4DOF Full Motion + Triple 144Hz Monitors',
  '3DOF Motion Platform + 49" Ultrawide Curved',
  '2DOF Motion + Triple 32" 165Hz Wraparound',
  'Static Aluminum Profile Cockpit + Triple 144Hz',
  'Static Cockpit + 49" Curved Ultrawide Display',
  'Static GT/F1 Cockpit + VR Ready (4K 120Hz TV)',
] as const;

export const QUICK_RACING_SIM_TEMPLATES = [
  {
    name: 'Pro F1 Motion Sim',
    wheelbaseSpec: 'Simucube 2 Pro Direct Drive (25Nm) + Load Cell Pedals',
    motionAndDisplay: '3DOF Motion Platform + 49" Ultrawide Curved',
    pricePerHour: '450',
  },
  {
    name: 'GT Direct Drive Rig',
    wheelbaseSpec: 'Moza R9 / Fanatec CSL DD (8–9Nm) + Load Cell Pedals',
    motionAndDisplay: 'Static Aluminum Profile Cockpit + Triple 144Hz',
    pricePerHour: '300',
  },
  {
    name: 'Entry Drift & Rally Sim',
    wheelbaseSpec: 'Logitech G29 / G923 / G Pro DD Wheel + Shifter',
    motionAndDisplay: 'Static Cockpit + 49" Curved Ultrawide Display',
    pricePerHour: '200',
  },
] as const;

export const VR_HEADSET_PRESETS = [
  'Meta Quest 3 (Wireless PCVR + Standalone)',
  'Meta Quest 3S / Quest 2 (Wireless PCVR)',
  'Valve Index (144Hz Base Station Tracked)',
  'PlayStation VR2 (4K OLED HDR + Sense)',
  'HTC Vive Pro 2 / Vive XR Elite',
  'Bigscreen Beyond / Pimax Crystal Light',
] as const;

export const VR_PLAYSPACE_PRESETS = [
  'Free-Roam Wireless Arena (4m × 4m)',
  'Roomscale Tracked Bay (3m × 3m)',
  'Seated / Standing Pod (2m × 2m)',
  'VR Omni-Treadmill + Haptic Vest',
  'Mixed-Reality / Co-Op Duo Bay',
] as const;

export const QUICK_VR_RIG_TEMPLATES = [
  {
    name: 'Quest 3 Free-Roam Pod',
    headsetSpec: 'Meta Quest 3 (Wireless PCVR + Standalone)',
    playSpace: 'Free-Roam Wireless Arena (4m × 4m)',
    pricePerHour: '350',
  },
  {
    name: 'Valve Index PCVR Bay',
    headsetSpec: 'Valve Index (144Hz Base Station Tracked)',
    playSpace: 'Roomscale Tracked Bay (3m × 3m)',
    pricePerHour: '400',
  },
  {
    name: 'PS VR2 Console Bay',
    headsetSpec: 'PlayStation VR2 (4K OLED HDR + Sense)',
    playSpace: 'Seated / Standing Pod (2m × 2m)',
    pricePerHour: '300',
  },
] as const;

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
  if (lower.includes('5090')) return 'RTX 5090';
  if (lower.includes('5080')) return 'RTX 5080';
  if (lower.includes('5070 ti')) return 'RTX 5070 Ti';
  if (lower.includes('5070')) return 'RTX 5070';
  if (lower.includes('5060 ti')) return 'RTX 5060 Ti';
  if (lower.includes('5060')) return 'RTX 5060';
  if (lower.includes('4090')) return 'RTX 4090';
  if (lower.includes('4080')) return 'RTX 4080 / 4080 Super';
  if (lower.includes('4070 ti') || lower.includes('4070 super')) return 'RTX 4070 Ti / Super';
  if (lower.includes('4070')) return 'RTX 4070';
  if (lower.includes('4060 ti')) return 'RTX 4060 Ti';
  if (lower.includes('4060')) return 'RTX 4060';
  if (lower.includes('3090')) return 'RTX 3090 / 3090 Ti';
  if (lower.includes('3080')) return 'RTX 3080 / 3080 Ti';
  if (lower.includes('3070')) return 'RTX 3070 / 3070 Ti';
  if (lower.includes('3060 ti')) return 'RTX 3060 Ti';
  if (lower.includes('3060')) return 'RTX 3060';
  if (lower.includes('3050')) return 'RTX 3050';
  if (lower.includes('2080')) return 'RTX 2080 / 2080 Super / Ti';
  if (lower.includes('2070')) return 'RTX 2070 / 2070 Super';
  if (lower.includes('2060')) return 'RTX 2060 / 2060 Super';
  if (lower.includes('1660')) return 'GTX 1660 Ti / 1660 Super';
  if (lower.includes('1650')) return 'GTX 1650 / 1650 Super';
  if (lower.includes('1080')) return 'GTX 1080 / 1080 Ti';
  if (lower.includes('1070')) return 'GTX 1070 / 1070 Ti';
  if (lower.includes('1060')) return 'GTX 1060';
  if (lower.includes('1050')) return 'GTX 1050 Ti';
  if (lower.includes('9070')) return 'AMD RX 9070 / 9070 XT';
  if (lower.includes('7900')) return 'AMD RX 7900 XT / XTX';
  if (lower.includes('7800')) return 'AMD RX 7800 XT';
  if (lower.includes('7700')) return 'AMD RX 7700 XT';
  if (lower.includes('7600')) return 'AMD RX 7600 / 7600 XT';
  if (lower.includes('6800')) return 'AMD RX 6800 / 6800 XT';
  if (lower.includes('6700') || lower.includes('6750')) return 'AMD RX 6700 XT / 6750 XT';
  if (lower.includes('6600')) return 'AMD RX 6600 / 6600 XT';
  if (lower.includes('580') || lower.includes('570')) return 'AMD RX 570 / 580';
  if (lower.includes('b580') || lower.includes('b570')) return 'Intel Arc B580 / B570';
  if (lower.includes('a770') || lower.includes('a750') || lower.includes('arc')) {
    return 'Intel Arc A770 / A750';
  }
  return 'RTX 4060';
}

export function normalizeLegacyCpu(raw?: string): string {
  const val = (raw || '').trim();
  const exact = CPU_PRESETS.find((p) => p.toLowerCase() === val.toLowerCase());
  if (exact) return exact;
  const lower = val.toLowerCase();
  if (lower.includes('ultra 9')) return 'Intel Core Ultra 9 (Series 2)';
  if (lower.includes('ultra 7')) return 'Intel Core Ultra 7 (Series 2)';
  if (lower.includes('ultra 5')) return 'Intel Core Ultra 5 (Series 2)';
  if (lower.includes('i9') && (lower.includes('10') || lower.includes('11'))) {
    return 'Intel Core i9 (10th/11th Gen)';
  }
  if (lower.includes('i9') && lower.includes('12')) return 'Intel Core i9 (12th Gen)';
  if (lower.includes('i9')) return 'Intel Core i9 (13th/14th Gen)';
  if (lower.includes('i7') && (lower.includes('10') || lower.includes('11'))) {
    return 'Intel Core i7 (10th/11th Gen)';
  }
  if (lower.includes('i7') && lower.includes('12')) return 'Intel Core i7 (12th Gen)';
  if (lower.includes('i7')) return 'Intel Core i7 (13th/14th Gen)';
  if (lower.includes('i5') && (lower.includes('8') || lower.includes('9'))) {
    return 'Intel Core i5 / i7 (8th/9th Gen)';
  }
  if (lower.includes('i5') && (lower.includes('10') || lower.includes('11'))) {
    return 'Intel Core i5 (10th/11th Gen)';
  }
  if (lower.includes('i5') && lower.includes('12')) return 'Intel Core i5 (12th Gen)';
  if (lower.includes('i5')) return 'Intel Core i5 (13th/14th Gen)';
  if (lower.includes('i3')) return 'Intel Core i3 (12th–14th Gen)';
  if (lower.includes('xeon')) return 'Intel Xeon Workstation CPU';
  if (lower.includes('ryzen 9') && lower.includes('99')) return 'AMD Ryzen 9 9900X / 9950X';
  if (lower.includes('ryzen 9') && lower.includes('59')) return 'AMD Ryzen 9 5900X / 5950X';
  if (lower.includes('ryzen 9')) return 'AMD Ryzen 9 7900X / 7950X3D';
  if (lower.includes('9800x3d') || lower.includes('9700x')) {
    return 'AMD Ryzen 7 9800X3D / 9700X';
  }
  if (lower.includes('5800x3d') || lower.includes('5700x3d')) {
    return 'AMD Ryzen 7 5800X3D / 5700X3D';
  }
  if (lower.includes('ryzen 7') || lower.includes('x3d')) {
    return 'AMD Ryzen 7 7800X3D / 7700X';
  }
  if (lower.includes('9600x')) return 'AMD Ryzen 5 9600X';
  if (lower.includes('7600')) return 'AMD Ryzen 5 7600 / 7600X';
  if (lower.includes('3600') || lower.includes('4500')) return 'AMD Ryzen 5 3600 / 4500';
  if (lower.includes('ryzen 5')) return 'AMD Ryzen 5 5600 / 5600X';
  if (lower.includes('ryzen 3')) return 'AMD Ryzen 3 (3000/4000/5000)';
  return 'Intel Core i7 (13th/14th Gen)';
}

export function normalizeLegacyRam(raw?: string): string {
  const val = (raw || '').trim();
  const exact = RAM_PRESETS.find((p) => p.toLowerCase() === val.toLowerCase());
  if (exact) return exact;
  const lower = val.toLowerCase();
  if (lower.includes('128')) return '128 GB DDR5';
  if (lower.includes('64') && lower.includes('ddr4')) return '64 GB DDR4';
  if (lower.includes('64')) return '64 GB DDR5';
  if (lower.includes('32') && lower.includes('ddr4') && !lower.includes('ddr5')) {
    return '32 GB DDR4';
  }
  if (lower.includes('32')) return '32 GB DDR5';
  if (lower.includes('16') && lower.includes('ddr5')) return '16 GB DDR5';
  if (lower.includes('16')) return '16 GB DDR4';
  if (lower.includes('8')) return '8 GB DDR4';
  return '32 GB DDR5';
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
