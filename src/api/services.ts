/** The services behind the platform: how each one is doing, and restarting, stopping and starting them. */
import { config } from './client';
import { securePost } from './secure';

/** 1 up, 2 slow, 3 starting, 4 down, 5 switched off, 6 running without its database. */
export type ServiceMinute = { at: string; requests: number; errors: number; slowMs: number; memoryMb: number; cpuPercent: number };
export type ServiceDetails = {
  database: string; databaseMb: number; databaseMs: number; connectionsUsed: number; connectionsMost: number;
  copy: { followedAt: string | null; awaySince: string | null; waiting: number; refused: number } | null;
  kept: number; version: string;
};
export type ServiceState = {
  code: string; name: string; about: string; condition: number; words: string; since: string | null; restarts: number;
  mayStop: boolean; elsewhere: boolean; requestsPerMinute: number; errorsPerMinute: number; inFlight: number;
  medianMs: number; slowMs: number; memoryMb: number; cpuPercent: number; details: ServiceDetails | null; lastHour: ServiceMinute[];
};
export type ServiceEvent = { at: string; service: string; what: string; bad: boolean };
export type ServicesReport = {
  split: boolean; at: string; since: string;
  server: { processors: number; memoryTotalMb: number | null; memoryFreeMb: number | null; diskFreeMb: number | null; connectionsUsed: number | null; connectionsMost: number | null };
  services: ServiceState[]; events: ServiceEvent[]; docsOpen: boolean; grafanaUrl: string | null;
};
export type ServiceAction = 'restart' | 'stop' | 'start';

const SERVICES = '/api/v1/secure/admin/console/services';

export const servicesApi = {
  report: () => securePost<ServicesReport>(SERVICES, {}),
  /** `which` is a service's code, or "all" to restart them one after the other. */
  act: (which: string, action: ServiceAction, reason: string) => securePost<boolean>(`${SERVICES}/${which}/${action}`, { reason }),
  docsUrl: (code: string) => `${config.apiBaseUrl ?? ''}/api/docs/scalar/${code}`,
};
