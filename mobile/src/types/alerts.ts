export type AlertSeverity = 'danger' | 'warn' | 'ok' | 'info';

export type AlertSection = 'climate' | 'power' | 'security' | 'system';

export interface AppAlert {
  id: string;
  ts: number;
  severity: AlertSeverity;
  title: string;
  body: string;
  section: AlertSection;
  entityId?: string;
  read: boolean;
}

export interface AlertCandidate {
  key: string;
  severity: AlertSeverity;
  title: string;
  body: string;
  section: AlertSection;
  entityId?: string;
}
