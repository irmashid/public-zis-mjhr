export const DEFAULT_HIJRI_YEAR = '1447 H';
export const DEFAULT_MONEY_PER_MUZAKKI = 50000;
export const DEFAULT_RICE_PER_MUZAKKI = 3.5;

export const LIMITS = {
  maxMoneyAmount: 1_000_000_000,
  minMoneyPerMuzakki: 1_000,
  minRicePerMuzakki: 0.5,
  maxRicePerMuzakki: 10,
  minMuzakkiCount: 1,
  maxMuzakkiCount: 15,
  maxNameLength: 100,
  usernameMinLength: 3,
  usernameMaxLength: 32,
  passwordMinLength: 12,
  maxSearchLength: 100,
} as const;

export const ORGANIZATION = {
  name: "Masjid Jami' Hidayaturrahmah",
  shortName: 'Portal ZIS MJHR',
  committeeTitle: 'Panitia Pengelola Zakat, Infaq dan Shodaqoh',
  youthOrg: "Ikatan Remaja Masjid Jami' Hidayaturrahmah (IRMASHID)",
  address:
    'Jl. Bhakti Abri No.01, RT.001/RW.04 Kel. Pegangsaan Dua, Kelapa Gading, Jakarta Utara 14250',
  instagramMosque: '@masjid_jami_hidayaturrahmah',
  instagramMosqueUrl: 'https://www.instagram.com/masjid_jami_hidayaturrahmah/',
  instagramYouth: '@irmashid',
  instagramYouthUrl: 'https://www.instagram.com/irmashid/',
  logoPath: '/logo-dkm.png',
  logoAlt: 'Logo DKM',
  mapsUrl: 'https://share.google/H50jY1BZIWPfFruWH',
} as const;

export const PROTECTED_USERNAMES = ['administrator', 'irmashid'] as const;

export function isProtectedUsername(username: string): boolean {
  return (PROTECTED_USERNAMES as readonly string[]).includes(username.toLowerCase());
}

export const ZAKAT_TYPE_LABEL = {
  uang: 'Zakat Fitrah (Uang)',
  beras: 'Zakat Fitrah (Beras)',
  mal: 'Zakat Mal',
} as const;

export const ZAKAT_BADGE = {
  uang: {
    label: 'Zakat Uang',
  },
  beras: {
    label: 'Zakat Beras',
  },
  mal: {
    label: 'Zakat Mal',
  },
} as const;

export const ROLE_LABEL = {
  superadmin: 'Administrator',
  petugas: 'Petugas',
  demo: 'Demo',
} as const;
