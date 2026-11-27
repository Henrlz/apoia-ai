export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Campaign {
  id: number;
  slug: string;
  title: string;
  summary: string;
  description: string;
  organizer: string;
  emoji: string;
  goal: number;
  raised: number;
  donationsCount: number;
  progress: number;
}

export type PaymentStatus = 'pending' | 'approved' | 'declined' | 'failed' | 'cancelled' | 'refunded' | 'expired';

export type SimulatableStatus = 'pending' | 'approved' | 'declined' | 'failed';

export interface Payment {
  id: string;
  campaign: { id: number; title: string; emoji: string };
  amount: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  reference: string;
  gateway: string;
  gatewayPaymentId: string | null;
  pixCode: string | null;
  message: string | null;
  errorMessage: string | null;
  simulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicConfig {
  gateway: string;
  environment: 'staging' | 'mock';
  allowSimulation: boolean;
  webhookEnabled: boolean;
}
