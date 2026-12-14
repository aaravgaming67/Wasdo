import type {
  Cafe,
  ConsoleOption,
  RacingSimOption,
  VrRigOption,
} from '../types/wasdo';

export type FloorStationType = 'pc' | 'console' | 'racing_sim' | 'vr';

export interface FloorStation {
  code: string;
  type: FloorStationType;
  label: string;
  specPrimary?: string;
  specSecondary?: string;
  pricePerHour: number;
  basePricePerHour: number;
  extraPlayerPricePerHour: number;
  maxPlayersPerConsole: number;
  consoleId?: string;
  simId?: string;
  vrId?: string;
}

export interface ConsoleFloorGroup {
  console: ConsoleOption;
  pods: FloorStation[];
}

export interface CafeFloorPlan {
  hasPcs: boolean;
  hasConsoles: boolean;
  hasRacingSims: boolean;
  hasVrRigs: boolean;
  pcStations: FloorStation[];
  consoleGroups: ConsoleFloorGroup[];
  racingSimStations: FloorStation[];
  vrRigStations: FloorStation[];
  allStations: FloorStation[];
}

export function cafeHasPcs(cafe: Cafe): boolean {
  return cafe.hasPcs !== false && (cafe.pcSpecs?.pcCount ?? 0) > 0;
}

export function cafeHasConsoles(cafe: Cafe): boolean {
  return Boolean(cafe.hasConsoles && cafe.consoles && cafe.consoles.length > 0);
}

export function cafeHasRacingSims(cafe: Cafe): boolean {
  return Boolean(cafe.hasRacingSims && cafe.racingSims && cafe.racingSims.length > 0);
}

export function cafeHasVrRigs(cafe: Cafe): boolean {
  return Boolean(cafe.hasVrRigs && cafe.vrRigs && cafe.vrRigs.length > 0);
}

export function getCafeStartingRate(cafe: Cafe): {
  rate: number;
  isStartingRate: boolean;
} {
  const rates: number[] = [];
  if (cafeHasPcs(cafe) && cafe.hourlyPcPrice > 0) {
    rates.push(cafe.hourlyPcPrice);
  }
  if (cafeHasConsoles(cafe)) {
    for (const c of cafe.consoles) {
      if (c.pricePerHour > 0) rates.push(c.pricePerHour);
    }
  }
  if (cafeHasRacingSims(cafe)) {
    for (const s of cafe.racingSims || []) {
      if (s.pricePerHour > 0) rates.push(s.pricePerHour);
    }
  }
  if (cafeHasVrRigs(cafe)) {
    for (const v of cafe.vrRigs || []) {
      if (v.pricePerHour > 0) rates.push(v.pricePerHour);
    }
  }

  if (rates.length === 0) {
    return { rate: cafe.hourlyPcPrice || 0, isStartingRate: false };
  }
  const min = Math.min(...rates);
  const max = Math.max(...rates);
  return {
    rate: min,
    isStartingRate: min !== max,
  };
}

export function getConsolePrefix(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('ps5') || lower.includes('playstation 5')) return 'PS5';
  if (lower.includes('ps4') || lower.includes('playstation 4')) return 'PS4';
  if (lower.includes('xbox')) return 'XBX';
  if (lower.includes('switch') || lower.includes('nintendo')) return 'NSW';
  const letters = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return letters.slice(0, 3) || 'CON';
}

export function buildCafeFloorPlan(cafe: Cafe): CafeFloorPlan {
  const hasPcs = cafeHasPcs(cafe);
  const hasConsoles = cafeHasConsoles(cafe);
  const hasRacingSims = cafeHasRacingSims(cafe);
  const hasVrRigs = cafeHasVrRigs(cafe);

  const pcStations: FloorStation[] = hasPcs
    ? Array.from(
        { length: Math.max(1, Math.min(500, cafe.pcSpecs.pcCount)) },
        (_, idx) => ({
          code: `PC-${String(idx + 1).padStart(2, '0')}`,
          type: 'pc' as const,
          label: `Gaming PC (${cafe.pcSpecs.gpu} · ${cafe.pcSpecs.monitorHz}Hz)`,
          specPrimary: `${cafe.pcSpecs.gpu} · ${cafe.pcSpecs.cpu}`,
          specSecondary: `${cafe.pcSpecs.monitorHz}Hz · ${cafe.pcSpecs.ram}`,
          pricePerHour: cafe.hourlyPcPrice,
          basePricePerHour: cafe.hourlyPcPrice,
          extraPlayerPricePerHour: 0,
          maxPlayersPerConsole: 1,
        })
      )
    : [];

  const usedPrefixes = new Map<string, number>();
  const consoleGroups: ConsoleFloorGroup[] = hasConsoles
    ? cafe.consoles.map((con) => {
        const basePrefix = getConsolePrefix(con.name);
        const seenCount = usedPrefixes.get(basePrefix) || 0;
        usedPrefixes.set(basePrefix, seenCount + 1);
        const prefix = seenCount > 0 ? `${basePrefix}${seenCount + 1}` : basePrefix;
        const extraRate = Math.max(0, Math.round(con.extraPlayerPricePerHour ?? 0));
        const maxPlayers = Math.max(
          1,
          Math.min(8, Math.round(con.maxPlayersPerConsole ?? 4))
        );

        const pods: FloorStation[] = Array.from(
          { length: Math.max(1, Math.min(50, con.count)) },
          (_, idx) => ({
            code: `${prefix}-${String(idx + 1).padStart(2, '0')}`,
            type: 'console' as const,
            label: con.name,
            pricePerHour: con.pricePerHour,
            basePricePerHour: con.pricePerHour,
            extraPlayerPricePerHour: extraRate,
            maxPlayersPerConsole: maxPlayers,
            consoleId: con.id,
          })
        );
        return { console: con, pods };
      })
    : [];

  const racingSimStations: FloorStation[] = [];
  if (hasRacingSims) {
    let runningSimIdx = 0;
    const sims: RacingSimOption[] = cafe.racingSims || [];
    for (const sim of sims) {
      const units = Math.max(1, Math.min(50, Math.round(sim.count || 1)));
      for (let i = 0; i < units; i++) {
        if (runningSimIdx >= 50) break;
        runningSimIdx += 1;
        racingSimStations.push({
          code: `SIM-${String(runningSimIdx).padStart(2, '0')}`,
          type: 'racing_sim',
          label: sim.name,
          specPrimary: sim.wheelbaseSpec,
          specSecondary: sim.motionAndDisplay,
          pricePerHour: sim.pricePerHour,
          basePricePerHour: sim.pricePerHour,
          extraPlayerPricePerHour: 0,
          maxPlayersPerConsole: 1,
          simId: sim.id,
        });
      }
    }
  }

  const vrRigStations: FloorStation[] = [];
  if (hasVrRigs) {
    let runningVrIdx = 0;
    const vrs: VrRigOption[] = cafe.vrRigs || [];
    for (const vr of vrs) {
      const units = Math.max(1, Math.min(50, Math.round(vr.count || 1)));
      for (let i = 0; i < units; i++) {
        if (runningVrIdx >= 50) break;
        runningVrIdx += 1;
        vrRigStations.push({
          code: `VR-${String(runningVrIdx).padStart(2, '0')}`,
          type: 'vr',
          label: vr.name,
          specPrimary: vr.headsetSpec,
          specSecondary: vr.playSpace,
          pricePerHour: vr.pricePerHour,
          basePricePerHour: vr.pricePerHour,
          extraPlayerPricePerHour: 0,
          maxPlayersPerConsole: 1,
          vrId: vr.id,
        });
      }
    }
  }

  const allStations: FloorStation[] = [
    ...pcStations,
    ...consoleGroups.flatMap((g) => g.pods),
    ...racingSimStations,
    ...vrRigStations,
  ];

  return {
    hasPcs,
    hasConsoles,
    hasRacingSims,
    hasVrRigs,
    pcStations,
    consoleGroups,
    racingSimStations,
    vrRigStations,
    allStations,
  };
}
