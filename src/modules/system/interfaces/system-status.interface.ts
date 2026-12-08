export interface SystemStatus {
  application: string;
  status: 'online';
  networkAvailable: boolean;
  localIp: string;
  localUrl: string;
  port: number;
  uptimeSeconds: number;
  timestamp: string;
}

export interface SystemAccess {
  url: string;
  networkAvailable: boolean;
  /** Imagem PNG em formato `data:`. */
  qrCode: string;
}
