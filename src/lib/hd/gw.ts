// Payment gateway metadata (Bd MFS logo set + card + express)
export interface GwInfo {
  id: string
  bn: string
  en: string
  color: string
  logo: string | null
  kind: 'mfs' | 'card' | 'sandbox'
}

export const GW_INFO: Record<string, GwInfo> = {
  bkash: { id: 'bkash', bn: 'bKash', en: 'bKash', color: '#E2136E', logo: '/assets/img/mfs/bkash.png', kind: 'mfs' },
  nagad: { id: 'nagad', bn: 'Nagad', en: 'Nagad', color: '#F6921E', logo: '/assets/img/mfs/nagad.png', kind: 'mfs' },
  rocket: { id: 'rocket', bn: 'Rocket', en: 'Rocket', color: '#8C3494', logo: '/assets/img/mfs/rocket.png', kind: 'mfs' },
  upay: { id: 'upay', bn: 'Upay', en: 'Upay', color: '#00A99D', logo: '/assets/img/mfs/upay.png', kind: 'mfs' },
  tap: { id: 'tap', bn: 'Tap', en: 'Tap', color: '#FE5000', logo: '/assets/img/mfs/tap.png', kind: 'mfs' },
  'ok-wallet': { id: 'ok-wallet', bn: 'OK Wallet', en: 'OK Wallet', color: '#0B7A3B', logo: '/assets/img/mfs/ok-wallet.png', kind: 'mfs' },
  marcent: { id: 'marcent', bn: 'Marcent', en: 'Marcent', color: '#1D71B8', logo: '/assets/img/mfs/marcent.png', kind: 'mfs' },
  'pathao-pay': { id: 'pathao-pay', bn: 'Pathao Pay', en: 'Pathao Pay', color: '#ED1F26', logo: '/assets/img/mfs/pathao-pay.png', kind: 'mfs' },
  mcash: { id: 'mcash', bn: 'mCash', en: 'mCash', color: '#0E9BD8', logo: '/assets/img/mfs/mcash.png', kind: 'mfs' },
  cellfin: { id: 'cellfin', bn: 'CellFin', en: 'CellFin', color: '#F36F21', logo: '/assets/img/mfs/cellfin.png', kind: 'mfs' },
  sslcommerz: { id: 'sslcommerz', bn: 'কার্ড/অন্যান্য', en: 'Card / Other', color: '#1c1917', logo: null, kind: 'card' },
  mock: { id: 'mock', bn: 'Express Pay', en: 'Express Pay', color: '#57534e', logo: null, kind: 'sandbox' },
}

export function gwInfo(id: string): GwInfo {
  return GW_INFO[id] ?? { id, bn: id, en: id, color: '#57534e', logo: null, kind: 'mfs' }
}
