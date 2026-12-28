import type { Habitat, Tur } from "@/data";

export interface HabitatAyar {
  gokyuzu: string;
  sisRengi: string;
  sisYakin: number;
  sisUzak: number;
  ruzgar: number;
  gunIsigi: [number, number, number];
  isikRengi: string;
  gokyuzuIsigi: string;
  zeminIsigi: string;
  yansimaRengi: string;
  kenarIsigi: string;
  sesAdi: string;
}

export interface KonumAyar {
  profil: "coruh-vadisi" | "dogu-yuksekleri" | "akdeniz-toros" | "ic-yuksek-plato";
  gokyuzu: string;
  sisUzakCarpani: number;
}

export function getKonumAyar(tur: Pick<Tur, "lat" | "lon">): KonumAyar {
  if (tur.lat >= 39 && tur.lon >= 40.5) {
    return {
      profil: "coruh-vadisi",
      gokyuzu: "#6e8fa8",
      sisUzakCarpani: 0.95,
    };
  }
  if (tur.lat < 38.2 && tur.lon < 37.5) {
    return {
      profil: "akdeniz-toros",
      gokyuzu: "#7496b2",
      sisUzakCarpani: 1.12,
    };
  }
  if (tur.lat >= 39.2 || tur.lon >= 40) {
    return {
      profil: "dogu-yuksekleri",
      gokyuzu: "#6b8aa6",
      sisUzakCarpani: 0.92,
    };
  }
  return {
    profil: "ic-yuksek-plato",
    gokyuzu: "#7694ad",
    sisUzakCarpani: 1.0,
  };
}

export const HABITAT_ORTAMI: Record<Habitat, HabitatAyar> = {
  orman: {
    gokyuzu: "#6f8ba3",
    sisRengi: "#7e95a3",
    sisYakin: 26,
    sisUzak: 135,
    ruzgar: 0.35,
    gunIsigi: [14, 18, 12],
    isikRengi: "#fff1d2",
    gokyuzuIsigi: "#cfe2f2",
    zeminIsigi: "#474a3c",
    yansimaRengi: "#bfa17c",
    kenarIsigi: "#9bc3e8",
    sesAdi: "Orman",
  },
  bozkir: {
    gokyuzu: "#7895ad",
    sisRengi: "#95a5ad",
    sisYakin: 32,
    sisUzak: 155,
    ruzgar: 0.78,
    gunIsigi: [18, 22, 14],
    isikRengi: "#fff1cf",
    gokyuzuIsigi: "#d4e4f0",
    zeminIsigi: "#594f3d",
    yansimaRengi: "#cfa97e",
    kenarIsigi: "#a3c6e6",
    sesAdi: "Rüzgâr",
  },
  alpin: {
    gokyuzu: "#6c8ba6",
    sisRengi: "#8ea3b0",
    sisYakin: 34,
    sisUzak: 165,
    ruzgar: 0.75,
    gunIsigi: [16, 20, 15],
    isikRengi: "#fff2d6",
    gokyuzuIsigi: "#cfe2f2",
    zeminIsigi: "#4a463b",
    yansimaRengi: "#c8a57a",
    kenarIsigi: "#9cc2e6",
    sesAdi: "Dağ rüzgârı",
  },
  kiyi: {
    gokyuzu: "#6e90a8",
    sisRengi: "#8ca4b0",
    sisYakin: 28,
    sisUzak: 145,
    ruzgar: 0.48,
    gunIsigi: [15, 19, 14],
    isikRengi: "#fff1d2",
    gokyuzuIsigi: "#d0e4f0",
    zeminIsigi: "#454c43",
    yansimaRengi: "#c4a37f",
    kenarIsigi: "#9bc5e8",
    sesAdi: "Akarsu",
  },
  kayalik: {
    gokyuzu: "#7694ad",
    sisRengi: "#8ea3b0",
    sisYakin: 32,
    sisUzak: 160,
    ruzgar: 0.65,
    gunIsigi: [16, 21, 14],
    isikRengi: "#fff0cf",
    gokyuzuIsigi: "#cfe2f2",
    zeminIsigi: "#4f493e",
    yansimaRengi: "#c8a57a",
    kenarIsigi: "#9cc2e6",
    sesAdi: "Rüzgâr",
  },
  sulak: {
    gokyuzu: "#6b8ba0",
    sisRengi: "#829aa6",
    sisYakin: 26,
    sisUzak: 138,
    ruzgar: 0.28,
    gunIsigi: [14, 17, 13],
    isikRengi: "#fff0d1",
    gokyuzuIsigi: "#cce1ee",
    zeminIsigi: "#3f4a3f",
    yansimaRengi: "#b89f7e",
    kenarIsigi: "#98c1e4",
    sesAdi: "Dere",
  },
  makilik: {
    gokyuzu: "#7593ab",
    sisRengi: "#94a5ab",
    sisYakin: 30,
    sisUzak: 150,
    ruzgar: 0.42,
    gunIsigi: [18, 19, 12],
    isikRengi: "#ffedd0",
    gokyuzuIsigi: "#d6e5ef",
    zeminIsigi: "#544c3a",
    yansimaRengi: "#cda77c",
    kenarIsigi: "#a0c4e6",
    sesAdi: "Esinti",
  },
};
