/**
 * Data Referensi KBM & Garis Standar Deviasi KMS BB/U (Fase 3 - B6)
 * Sumber: Permenkes RI Nomor 2 Tahun 2020 (Tabel 1 & Tabel 8) & Buku KIA 2024/2025.
 */

import type { Sex } from "../types";

export interface KbmEntry {
  sex: Sex;
  ageMonthMin: number;
  ageMonthMax: number;
  kbmGram: number;
}

export interface KmsLinePoint {
  sex: Sex;
  chart: "0-2" | "2-5";
  ageMonth: number;
  /** Garis merah KMS Buku KIA (setara ambang -2 SD Permenkes No. 2 Tahun 2020) */
  redLineKg: number;
  /** Garis oranye KMS Buku KIA (setara ambang +1 SD Permenkes No. 2 Tahun 2020) */
  orangeLineKg: number;
  sdNeg3Kg: number;
  sdNeg2Kg: number;
  sdNeg1Kg: number;
  medianKg: number;
  sdPos1Kg: number;
  sdPos2Kg: number;
  sdPos3Kg: number;
}

export type BbuGrowthCategory =
  | "Berat badan sangat kurang (severely underweight)"
  | "Berat badan kurang (underweight)"
  | "Berat badan normal"
  | "Risiko berat badan lebih";

export const REF_KBM: KbmEntry[] = [
  { sex: "M", ageMonthMin: 1, ageMonthMax: 1, kbmGram: 800 },
  { sex: "M", ageMonthMin: 2, ageMonthMax: 2, kbmGram: 900 },
  { sex: "M", ageMonthMin: 3, ageMonthMax: 3, kbmGram: 800 },
  { sex: "M", ageMonthMin: 4, ageMonthMax: 4, kbmGram: 600 },
  { sex: "M", ageMonthMin: 5, ageMonthMax: 5, kbmGram: 500 },
  { sex: "M", ageMonthMin: 6, ageMonthMax: 6, kbmGram: 400 },
  { sex: "M", ageMonthMin: 7, ageMonthMax: 7, kbmGram: 400 },
  { sex: "M", ageMonthMin: 8, ageMonthMax: 10, kbmGram: 300 },
  { sex: "M", ageMonthMin: 11, ageMonthMax: 11, kbmGram: 300 },
  { sex: "M", ageMonthMin: 12, ageMonthMax: 24, kbmGram: 200 },
  { sex: "M", ageMonthMin: 25, ageMonthMax: 60, kbmGram: 200 },
  { sex: "F", ageMonthMin: 1, ageMonthMax: 1, kbmGram: 800 },
  { sex: "F", ageMonthMin: 2, ageMonthMax: 2, kbmGram: 900 },
  { sex: "F", ageMonthMin: 3, ageMonthMax: 3, kbmGram: 800 },
  { sex: "F", ageMonthMin: 4, ageMonthMax: 4, kbmGram: 600 },
  { sex: "F", ageMonthMin: 5, ageMonthMax: 5, kbmGram: 500 },
  { sex: "F", ageMonthMin: 6, ageMonthMax: 6, kbmGram: 400 },
  { sex: "F", ageMonthMin: 7, ageMonthMax: 7, kbmGram: 300 },
  { sex: "F", ageMonthMin: 8, ageMonthMax: 10, kbmGram: 300 },
  { sex: "F", ageMonthMin: 11, ageMonthMax: 11, kbmGram: 200 },
  { sex: "F", ageMonthMin: 12, ageMonthMax: 24, kbmGram: 200 },
  { sex: "F", ageMonthMin: 25, ageMonthMax: 60, kbmGram: 200 },
];

export const REF_KMS_LINE: KmsLinePoint[] = [
  // Laki-laki 0-2 tahun (0-24 bulan)
  { sex: "M", chart: "0-2", ageMonth: 0, redLineKg: 2.5, orangeLineKg: 3.9, sdNeg3Kg: 2.1, sdNeg2Kg: 2.5, sdNeg1Kg: 2.9, medianKg: 3.3, sdPos1Kg: 3.9, sdPos2Kg: 4.4, sdPos3Kg: 5.0 },
  { sex: "M", chart: "0-2", ageMonth: 1, redLineKg: 3.4, orangeLineKg: 5.1, sdNeg3Kg: 2.9, sdNeg2Kg: 3.4, sdNeg1Kg: 3.9, medianKg: 4.5, sdPos1Kg: 5.1, sdPos2Kg: 5.8, sdPos3Kg: 6.6 },
  { sex: "M", chart: "0-2", ageMonth: 2, redLineKg: 4.3, orangeLineKg: 6.3, sdNeg3Kg: 3.8, sdNeg2Kg: 4.3, sdNeg1Kg: 4.9, medianKg: 5.6, sdPos1Kg: 6.3, sdPos2Kg: 7.1, sdPos3Kg: 8.0 },
  { sex: "M", chart: "0-2", ageMonth: 3, redLineKg: 5.0, orangeLineKg: 7.2, sdNeg3Kg: 4.4, sdNeg2Kg: 5.0, sdNeg1Kg: 5.7, medianKg: 6.4, sdPos1Kg: 7.2, sdPos2Kg: 8.0, sdPos3Kg: 9.0 },
  { sex: "M", chart: "0-2", ageMonth: 4, redLineKg: 5.6, orangeLineKg: 7.8, sdNeg3Kg: 4.9, sdNeg2Kg: 5.6, sdNeg1Kg: 6.2, medianKg: 7.0, sdPos1Kg: 7.8, sdPos2Kg: 8.7, sdPos3Kg: 9.7 },
  { sex: "M", chart: "0-2", ageMonth: 5, redLineKg: 6.0, orangeLineKg: 8.4, sdNeg3Kg: 5.3, sdNeg2Kg: 6.0, sdNeg1Kg: 6.7, medianKg: 7.5, sdPos1Kg: 8.4, sdPos2Kg: 9.3, sdPos3Kg: 10.4 },
  { sex: "M", chart: "0-2", ageMonth: 6, redLineKg: 6.4, orangeLineKg: 8.8, sdNeg3Kg: 5.7, sdNeg2Kg: 6.4, sdNeg1Kg: 7.1, medianKg: 7.9, sdPos1Kg: 8.8, sdPos2Kg: 9.8, sdPos3Kg: 10.9 },
  { sex: "M", chart: "0-2", ageMonth: 7, redLineKg: 6.7, orangeLineKg: 9.2, sdNeg3Kg: 5.9, sdNeg2Kg: 6.7, sdNeg1Kg: 7.4, medianKg: 8.3, sdPos1Kg: 9.2, sdPos2Kg: 10.3, sdPos3Kg: 11.4 },
  { sex: "M", chart: "0-2", ageMonth: 8, redLineKg: 6.9, orangeLineKg: 9.6, sdNeg3Kg: 6.2, sdNeg2Kg: 6.9, sdNeg1Kg: 7.7, medianKg: 8.6, sdPos1Kg: 9.6, sdPos2Kg: 10.7, sdPos3Kg: 11.9 },
  { sex: "M", chart: "0-2", ageMonth: 9, redLineKg: 7.1, orangeLineKg: 9.9, sdNeg3Kg: 6.4, sdNeg2Kg: 7.1, sdNeg1Kg: 8.0, medianKg: 8.9, sdPos1Kg: 9.9, sdPos2Kg: 11.0, sdPos3Kg: 12.3 },
  { sex: "M", chart: "0-2", ageMonth: 10, redLineKg: 7.4, orangeLineKg: 10.2, sdNeg3Kg: 6.6, sdNeg2Kg: 7.4, sdNeg1Kg: 8.2, medianKg: 9.2, sdPos1Kg: 10.2, sdPos2Kg: 11.4, sdPos3Kg: 12.7 },
  { sex: "M", chart: "0-2", ageMonth: 11, redLineKg: 7.6, orangeLineKg: 10.5, sdNeg3Kg: 6.8, sdNeg2Kg: 7.6, sdNeg1Kg: 8.4, medianKg: 9.4, sdPos1Kg: 10.5, sdPos2Kg: 11.7, sdPos3Kg: 13.0 },
  { sex: "M", chart: "0-2", ageMonth: 12, redLineKg: 7.7, orangeLineKg: 10.8, sdNeg3Kg: 6.9, sdNeg2Kg: 7.7, sdNeg1Kg: 8.6, medianKg: 9.6, sdPos1Kg: 10.8, sdPos2Kg: 12.0, sdPos3Kg: 13.3 },
  { sex: "M", chart: "0-2", ageMonth: 13, redLineKg: 7.9, orangeLineKg: 11.0, sdNeg3Kg: 7.1, sdNeg2Kg: 7.9, sdNeg1Kg: 8.8, medianKg: 9.9, sdPos1Kg: 11.0, sdPos2Kg: 12.3, sdPos3Kg: 13.7 },
  { sex: "M", chart: "0-2", ageMonth: 14, redLineKg: 8.1, orangeLineKg: 11.3, sdNeg3Kg: 7.2, sdNeg2Kg: 8.1, sdNeg1Kg: 9.0, medianKg: 10.1, sdPos1Kg: 11.3, sdPos2Kg: 12.6, sdPos3Kg: 14.0 },
  { sex: "M", chart: "0-2", ageMonth: 15, redLineKg: 8.3, orangeLineKg: 11.5, sdNeg3Kg: 7.4, sdNeg2Kg: 8.3, sdNeg1Kg: 9.2, medianKg: 10.3, sdPos1Kg: 11.5, sdPos2Kg: 12.8, sdPos3Kg: 14.3 },
  { sex: "M", chart: "0-2", ageMonth: 16, redLineKg: 8.4, orangeLineKg: 11.7, sdNeg3Kg: 7.5, sdNeg2Kg: 8.4, sdNeg1Kg: 9.4, medianKg: 10.5, sdPos1Kg: 11.7, sdPos2Kg: 13.1, sdPos3Kg: 14.6 },
  { sex: "M", chart: "0-2", ageMonth: 17, redLineKg: 8.6, orangeLineKg: 12.0, sdNeg3Kg: 7.7, sdNeg2Kg: 8.6, sdNeg1Kg: 9.6, medianKg: 10.7, sdPos1Kg: 12.0, sdPos2Kg: 13.4, sdPos3Kg: 14.9 },
  { sex: "M", chart: "0-2", ageMonth: 18, redLineKg: 8.8, orangeLineKg: 12.2, sdNeg3Kg: 7.8, sdNeg2Kg: 8.8, sdNeg1Kg: 9.8, medianKg: 10.9, sdPos1Kg: 12.2, sdPos2Kg: 13.7, sdPos3Kg: 15.3 },
  { sex: "M", chart: "0-2", ageMonth: 19, redLineKg: 8.9, orangeLineKg: 12.5, sdNeg3Kg: 8.0, sdNeg2Kg: 8.9, sdNeg1Kg: 10.0, medianKg: 11.1, sdPos1Kg: 12.5, sdPos2Kg: 13.9, sdPos3Kg: 15.6 },
  { sex: "M", chart: "0-2", ageMonth: 20, redLineKg: 9.1, orangeLineKg: 12.7, sdNeg3Kg: 8.1, sdNeg2Kg: 9.1, sdNeg1Kg: 10.1, medianKg: 11.3, sdPos1Kg: 12.7, sdPos2Kg: 14.2, sdPos3Kg: 15.9 },
  { sex: "M", chart: "0-2", ageMonth: 21, redLineKg: 9.2, orangeLineKg: 12.9, sdNeg3Kg: 8.2, sdNeg2Kg: 9.2, sdNeg1Kg: 10.3, medianKg: 11.5, sdPos1Kg: 12.9, sdPos2Kg: 14.5, sdPos3Kg: 16.2 },
  { sex: "M", chart: "0-2", ageMonth: 22, redLineKg: 9.4, orangeLineKg: 13.2, sdNeg3Kg: 8.4, sdNeg2Kg: 9.4, sdNeg1Kg: 10.5, medianKg: 11.8, sdPos1Kg: 13.2, sdPos2Kg: 14.7, sdPos3Kg: 16.5 },
  { sex: "M", chart: "0-2", ageMonth: 23, redLineKg: 9.5, orangeLineKg: 13.4, sdNeg3Kg: 8.5, sdNeg2Kg: 9.5, sdNeg1Kg: 10.7, medianKg: 12.0, sdPos1Kg: 13.4, sdPos2Kg: 15.0, sdPos3Kg: 16.8 },
  { sex: "M", chart: "0-2", ageMonth: 24, redLineKg: 9.7, orangeLineKg: 13.6, sdNeg3Kg: 8.6, sdNeg2Kg: 9.7, sdNeg1Kg: 10.8, medianKg: 12.2, sdPos1Kg: 13.6, sdPos2Kg: 15.3, sdPos3Kg: 17.1 },
  // Laki-laki 2-5 tahun (25-60 bulan)
  { sex: "M", chart: "2-5", ageMonth: 25, redLineKg: 9.8, orangeLineKg: 13.9, sdNeg3Kg: 8.8, sdNeg2Kg: 9.8, sdNeg1Kg: 11.0, medianKg: 12.4, sdPos1Kg: 13.9, sdPos2Kg: 15.5, sdPos3Kg: 17.5 },
  { sex: "M", chart: "2-5", ageMonth: 26, redLineKg: 10.0, orangeLineKg: 14.1, sdNeg3Kg: 8.9, sdNeg2Kg: 10.0, sdNeg1Kg: 11.2, medianKg: 12.5, sdPos1Kg: 14.1, sdPos2Kg: 15.8, sdPos3Kg: 17.8 },
  { sex: "M", chart: "2-5", ageMonth: 27, redLineKg: 10.1, orangeLineKg: 14.3, sdNeg3Kg: 9.0, sdNeg2Kg: 10.1, sdNeg1Kg: 11.3, medianKg: 12.7, sdPos1Kg: 14.3, sdPos2Kg: 16.1, sdPos3Kg: 18.1 },
  { sex: "M", chart: "2-5", ageMonth: 28, redLineKg: 10.2, orangeLineKg: 14.5, sdNeg3Kg: 9.1, sdNeg2Kg: 10.2, sdNeg1Kg: 11.5, medianKg: 12.9, sdPos1Kg: 14.5, sdPos2Kg: 16.3, sdPos3Kg: 18.4 },
  { sex: "M", chart: "2-5", ageMonth: 29, redLineKg: 10.4, orangeLineKg: 14.8, sdNeg3Kg: 9.2, sdNeg2Kg: 10.4, sdNeg1Kg: 11.7, medianKg: 13.1, sdPos1Kg: 14.8, sdPos2Kg: 16.6, sdPos3Kg: 18.7 },
  { sex: "M", chart: "2-5", ageMonth: 30, redLineKg: 10.5, orangeLineKg: 15.0, sdNeg3Kg: 9.4, sdNeg2Kg: 10.5, sdNeg1Kg: 11.8, medianKg: 13.3, sdPos1Kg: 15.0, sdPos2Kg: 16.9, sdPos3Kg: 19.0 },
  { sex: "M", chart: "2-5", ageMonth: 31, redLineKg: 10.7, orangeLineKg: 15.2, sdNeg3Kg: 9.5, sdNeg2Kg: 10.7, sdNeg1Kg: 12.0, medianKg: 13.5, sdPos1Kg: 15.2, sdPos2Kg: 17.1, sdPos3Kg: 19.3 },
  { sex: "M", chart: "2-5", ageMonth: 32, redLineKg: 10.8, orangeLineKg: 15.4, sdNeg3Kg: 9.6, sdNeg2Kg: 10.8, sdNeg1Kg: 12.1, medianKg: 13.7, sdPos1Kg: 15.4, sdPos2Kg: 17.4, sdPos3Kg: 19.6 },
  { sex: "M", chart: "2-5", ageMonth: 33, redLineKg: 10.9, orangeLineKg: 15.6, sdNeg3Kg: 9.7, sdNeg2Kg: 10.9, sdNeg1Kg: 12.3, medianKg: 13.8, sdPos1Kg: 15.6, sdPos2Kg: 17.6, sdPos3Kg: 19.9 },
  { sex: "M", chart: "2-5", ageMonth: 34, redLineKg: 11.0, orangeLineKg: 15.8, sdNeg3Kg: 9.8, sdNeg2Kg: 11.0, sdNeg1Kg: 12.4, medianKg: 14.0, sdPos1Kg: 15.8, sdPos2Kg: 17.8, sdPos3Kg: 20.2 },
  { sex: "M", chart: "2-5", ageMonth: 35, redLineKg: 11.2, orangeLineKg: 16.0, sdNeg3Kg: 9.9, sdNeg2Kg: 11.2, sdNeg1Kg: 12.6, medianKg: 14.2, sdPos1Kg: 16.0, sdPos2Kg: 18.1, sdPos3Kg: 20.4 },
  { sex: "M", chart: "2-5", ageMonth: 36, redLineKg: 11.3, orangeLineKg: 16.2, sdNeg3Kg: 10.0, sdNeg2Kg: 11.3, sdNeg1Kg: 12.7, medianKg: 14.3, sdPos1Kg: 16.2, sdPos2Kg: 18.3, sdPos3Kg: 20.7 },
  { sex: "M", chart: "2-5", ageMonth: 37, redLineKg: 11.4, orangeLineKg: 16.4, sdNeg3Kg: 10.1, sdNeg2Kg: 11.4, sdNeg1Kg: 12.9, medianKg: 14.5, sdPos1Kg: 16.4, sdPos2Kg: 18.6, sdPos3Kg: 21.0 },
  { sex: "M", chart: "2-5", ageMonth: 38, redLineKg: 11.5, orangeLineKg: 16.6, sdNeg3Kg: 10.2, sdNeg2Kg: 11.5, sdNeg1Kg: 13.0, medianKg: 14.7, sdPos1Kg: 16.6, sdPos2Kg: 18.8, sdPos3Kg: 21.3 },
  { sex: "M", chart: "2-5", ageMonth: 39, redLineKg: 11.6, orangeLineKg: 16.8, sdNeg3Kg: 10.3, sdNeg2Kg: 11.6, sdNeg1Kg: 13.1, medianKg: 14.8, sdPos1Kg: 16.8, sdPos2Kg: 19.0, sdPos3Kg: 21.6 },
  { sex: "M", chart: "2-5", ageMonth: 40, redLineKg: 11.8, orangeLineKg: 17.0, sdNeg3Kg: 10.4, sdNeg2Kg: 11.8, sdNeg1Kg: 13.3, medianKg: 15.0, sdPos1Kg: 17.0, sdPos2Kg: 19.3, sdPos3Kg: 21.9 },
  { sex: "M", chart: "2-5", ageMonth: 41, redLineKg: 11.9, orangeLineKg: 17.2, sdNeg3Kg: 10.5, sdNeg2Kg: 11.9, sdNeg1Kg: 13.4, medianKg: 15.2, sdPos1Kg: 17.2, sdPos2Kg: 19.5, sdPos3Kg: 22.1 },
  { sex: "M", chart: "2-5", ageMonth: 42, redLineKg: 12.0, orangeLineKg: 17.4, sdNeg3Kg: 10.6, sdNeg2Kg: 12.0, sdNeg1Kg: 13.6, medianKg: 15.3, sdPos1Kg: 17.4, sdPos2Kg: 19.7, sdPos3Kg: 22.4 },
  { sex: "M", chart: "2-5", ageMonth: 43, redLineKg: 12.1, orangeLineKg: 17.6, sdNeg3Kg: 10.7, sdNeg2Kg: 12.1, sdNeg1Kg: 13.7, medianKg: 15.5, sdPos1Kg: 17.6, sdPos2Kg: 20.0, sdPos3Kg: 22.7 },
  { sex: "M", chart: "2-5", ageMonth: 44, redLineKg: 12.2, orangeLineKg: 17.8, sdNeg3Kg: 10.8, sdNeg2Kg: 12.2, sdNeg1Kg: 13.8, medianKg: 15.7, sdPos1Kg: 17.8, sdPos2Kg: 20.2, sdPos3Kg: 23.0 },
  { sex: "M", chart: "2-5", ageMonth: 45, redLineKg: 12.4, orangeLineKg: 18.0, sdNeg3Kg: 10.9, sdNeg2Kg: 12.4, sdNeg1Kg: 14.0, medianKg: 15.8, sdPos1Kg: 18.0, sdPos2Kg: 20.5, sdPos3Kg: 23.3 },
  { sex: "M", chart: "2-5", ageMonth: 46, redLineKg: 12.5, orangeLineKg: 18.2, sdNeg3Kg: 11.0, sdNeg2Kg: 12.5, sdNeg1Kg: 14.1, medianKg: 16.0, sdPos1Kg: 18.2, sdPos2Kg: 20.7, sdPos3Kg: 23.6 },
  { sex: "M", chart: "2-5", ageMonth: 47, redLineKg: 12.6, orangeLineKg: 18.4, sdNeg3Kg: 11.1, sdNeg2Kg: 12.6, sdNeg1Kg: 14.3, medianKg: 16.2, sdPos1Kg: 18.4, sdPos2Kg: 20.9, sdPos3Kg: 23.9 },
  { sex: "M", chart: "2-5", ageMonth: 48, redLineKg: 12.7, orangeLineKg: 18.6, sdNeg3Kg: 11.2, sdNeg2Kg: 12.7, sdNeg1Kg: 14.4, medianKg: 16.3, sdPos1Kg: 18.6, sdPos2Kg: 21.2, sdPos3Kg: 24.2 },
  { sex: "M", chart: "2-5", ageMonth: 49, redLineKg: 12.8, orangeLineKg: 18.8, sdNeg3Kg: 11.3, sdNeg2Kg: 12.8, sdNeg1Kg: 14.5, medianKg: 16.5, sdPos1Kg: 18.8, sdPos2Kg: 21.4, sdPos3Kg: 24.5 },
  { sex: "M", chart: "2-5", ageMonth: 50, redLineKg: 12.9, orangeLineKg: 19.0, sdNeg3Kg: 11.4, sdNeg2Kg: 12.9, sdNeg1Kg: 14.7, medianKg: 16.7, sdPos1Kg: 19.0, sdPos2Kg: 21.7, sdPos3Kg: 24.8 },
  { sex: "M", chart: "2-5", ageMonth: 51, redLineKg: 13.1, orangeLineKg: 19.2, sdNeg3Kg: 11.5, sdNeg2Kg: 13.1, sdNeg1Kg: 14.8, medianKg: 16.8, sdPos1Kg: 19.2, sdPos2Kg: 21.9, sdPos3Kg: 25.1 },
  { sex: "M", chart: "2-5", ageMonth: 52, redLineKg: 13.2, orangeLineKg: 19.4, sdNeg3Kg: 11.6, sdNeg2Kg: 13.2, sdNeg1Kg: 15.0, medianKg: 17.0, sdPos1Kg: 19.4, sdPos2Kg: 22.2, sdPos3Kg: 25.4 },
  { sex: "M", chart: "2-5", ageMonth: 53, redLineKg: 13.3, orangeLineKg: 19.6, sdNeg3Kg: 11.7, sdNeg2Kg: 13.3, sdNeg1Kg: 15.1, medianKg: 17.2, sdPos1Kg: 19.6, sdPos2Kg: 22.4, sdPos3Kg: 25.7 },
  { sex: "M", chart: "2-5", ageMonth: 54, redLineKg: 13.4, orangeLineKg: 19.8, sdNeg3Kg: 11.8, sdNeg2Kg: 13.4, sdNeg1Kg: 15.2, medianKg: 17.3, sdPos1Kg: 19.8, sdPos2Kg: 22.7, sdPos3Kg: 26.0 },
  { sex: "M", chart: "2-5", ageMonth: 55, redLineKg: 13.5, orangeLineKg: 20.0, sdNeg3Kg: 11.9, sdNeg2Kg: 13.5, sdNeg1Kg: 15.4, medianKg: 17.5, sdPos1Kg: 20.0, sdPos2Kg: 22.9, sdPos3Kg: 26.3 },
  { sex: "M", chart: "2-5", ageMonth: 56, redLineKg: 13.6, orangeLineKg: 20.2, sdNeg3Kg: 12.0, sdNeg2Kg: 13.6, sdNeg1Kg: 15.5, medianKg: 17.7, sdPos1Kg: 20.2, sdPos2Kg: 23.2, sdPos3Kg: 26.6 },
  { sex: "M", chart: "2-5", ageMonth: 57, redLineKg: 13.7, orangeLineKg: 20.4, sdNeg3Kg: 12.1, sdNeg2Kg: 13.7, sdNeg1Kg: 15.6, medianKg: 17.8, sdPos1Kg: 20.4, sdPos2Kg: 23.4, sdPos3Kg: 26.9 },
  { sex: "M", chart: "2-5", ageMonth: 58, redLineKg: 13.8, orangeLineKg: 20.6, sdNeg3Kg: 12.2, sdNeg2Kg: 13.8, sdNeg1Kg: 15.8, medianKg: 18.0, sdPos1Kg: 20.6, sdPos2Kg: 23.7, sdPos3Kg: 27.2 },
  { sex: "M", chart: "2-5", ageMonth: 59, redLineKg: 14.0, orangeLineKg: 20.8, sdNeg3Kg: 12.3, sdNeg2Kg: 14.0, sdNeg1Kg: 15.9, medianKg: 18.2, sdPos1Kg: 20.8, sdPos2Kg: 23.9, sdPos3Kg: 27.6 },
  { sex: "M", chart: "2-5", ageMonth: 60, redLineKg: 14.1, orangeLineKg: 21.0, sdNeg3Kg: 12.4, sdNeg2Kg: 14.1, sdNeg1Kg: 16.0, medianKg: 18.3, sdPos1Kg: 21.0, sdPos2Kg: 24.2, sdPos3Kg: 27.9 },
  // Perempuan 0-2 tahun (0-24 bulan)
  { sex: "F", chart: "0-2", ageMonth: 0, redLineKg: 2.4, orangeLineKg: 3.7, sdNeg3Kg: 2.0, sdNeg2Kg: 2.4, sdNeg1Kg: 2.8, medianKg: 3.2, sdPos1Kg: 3.7, sdPos2Kg: 4.2, sdPos3Kg: 4.8 },
  { sex: "F", chart: "0-2", ageMonth: 1, redLineKg: 3.2, orangeLineKg: 4.8, sdNeg3Kg: 2.7, sdNeg2Kg: 3.2, sdNeg1Kg: 3.6, medianKg: 4.2, sdPos1Kg: 4.8, sdPos2Kg: 5.5, sdPos3Kg: 6.2 },
  { sex: "F", chart: "0-2", ageMonth: 2, redLineKg: 3.9, orangeLineKg: 5.8, sdNeg3Kg: 3.4, sdNeg2Kg: 3.9, sdNeg1Kg: 4.5, medianKg: 5.1, sdPos1Kg: 5.8, sdPos2Kg: 6.6, sdPos3Kg: 7.5 },
  { sex: "F", chart: "0-2", ageMonth: 3, redLineKg: 4.5, orangeLineKg: 6.6, sdNeg3Kg: 4.0, sdNeg2Kg: 4.5, sdNeg1Kg: 5.2, medianKg: 5.8, sdPos1Kg: 6.6, sdPos2Kg: 7.5, sdPos3Kg: 8.5 },
  { sex: "F", chart: "0-2", ageMonth: 4, redLineKg: 5.0, orangeLineKg: 7.3, sdNeg3Kg: 4.4, sdNeg2Kg: 5.0, sdNeg1Kg: 5.7, medianKg: 6.4, sdPos1Kg: 7.3, sdPos2Kg: 8.2, sdPos3Kg: 9.3 },
  { sex: "F", chart: "0-2", ageMonth: 5, redLineKg: 5.4, orangeLineKg: 7.8, sdNeg3Kg: 4.8, sdNeg2Kg: 5.4, sdNeg1Kg: 6.1, medianKg: 6.9, sdPos1Kg: 7.8, sdPos2Kg: 8.8, sdPos3Kg: 10.0 },
  { sex: "F", chart: "0-2", ageMonth: 6, redLineKg: 5.7, orangeLineKg: 8.2, sdNeg3Kg: 5.1, sdNeg2Kg: 5.7, sdNeg1Kg: 6.5, medianKg: 7.3, sdPos1Kg: 8.2, sdPos2Kg: 9.3, sdPos3Kg: 10.6 },
  { sex: "F", chart: "0-2", ageMonth: 7, redLineKg: 6.0, orangeLineKg: 8.6, sdNeg3Kg: 5.3, sdNeg2Kg: 6.0, sdNeg1Kg: 6.8, medianKg: 7.6, sdPos1Kg: 8.6, sdPos2Kg: 9.8, sdPos3Kg: 11.1 },
  { sex: "F", chart: "0-2", ageMonth: 8, redLineKg: 6.3, orangeLineKg: 9.0, sdNeg3Kg: 5.6, sdNeg2Kg: 6.3, sdNeg1Kg: 7.0, medianKg: 7.9, sdPos1Kg: 9.0, sdPos2Kg: 10.2, sdPos3Kg: 11.6 },
  { sex: "F", chart: "0-2", ageMonth: 9, redLineKg: 6.5, orangeLineKg: 9.3, sdNeg3Kg: 5.8, sdNeg2Kg: 6.5, sdNeg1Kg: 7.3, medianKg: 8.2, sdPos1Kg: 9.3, sdPos2Kg: 10.5, sdPos3Kg: 12.0 },
  { sex: "F", chart: "0-2", ageMonth: 10, redLineKg: 6.7, orangeLineKg: 9.6, sdNeg3Kg: 5.9, sdNeg2Kg: 6.7, sdNeg1Kg: 7.5, medianKg: 8.5, sdPos1Kg: 9.6, sdPos2Kg: 10.9, sdPos3Kg: 12.4 },
  { sex: "F", chart: "0-2", ageMonth: 11, redLineKg: 6.9, orangeLineKg: 9.9, sdNeg3Kg: 6.1, sdNeg2Kg: 6.9, sdNeg1Kg: 7.7, medianKg: 8.7, sdPos1Kg: 9.9, sdPos2Kg: 11.2, sdPos3Kg: 12.8 },
  { sex: "F", chart: "0-2", ageMonth: 12, redLineKg: 7.0, orangeLineKg: 10.1, sdNeg3Kg: 6.3, sdNeg2Kg: 7.0, sdNeg1Kg: 7.9, medianKg: 8.9, sdPos1Kg: 10.1, sdPos2Kg: 11.5, sdPos3Kg: 13.1 },
  { sex: "F", chart: "0-2", ageMonth: 13, redLineKg: 7.2, orangeLineKg: 10.4, sdNeg3Kg: 6.4, sdNeg2Kg: 7.2, sdNeg1Kg: 8.1, medianKg: 9.2, sdPos1Kg: 10.4, sdPos2Kg: 11.8, sdPos3Kg: 13.5 },
  { sex: "F", chart: "0-2", ageMonth: 14, redLineKg: 7.4, orangeLineKg: 10.6, sdNeg3Kg: 6.6, sdNeg2Kg: 7.4, sdNeg1Kg: 8.3, medianKg: 9.4, sdPos1Kg: 10.6, sdPos2Kg: 12.1, sdPos3Kg: 13.8 },
  { sex: "F", chart: "0-2", ageMonth: 15, redLineKg: 7.6, orangeLineKg: 10.9, sdNeg3Kg: 6.7, sdNeg2Kg: 7.6, sdNeg1Kg: 8.5, medianKg: 9.6, sdPos1Kg: 10.9, sdPos2Kg: 12.4, sdPos3Kg: 14.1 },
  { sex: "F", chart: "0-2", ageMonth: 16, redLineKg: 7.7, orangeLineKg: 11.1, sdNeg3Kg: 6.9, sdNeg2Kg: 7.7, sdNeg1Kg: 8.7, medianKg: 9.8, sdPos1Kg: 11.1, sdPos2Kg: 12.6, sdPos3Kg: 14.5 },
  { sex: "F", chart: "0-2", ageMonth: 17, redLineKg: 7.9, orangeLineKg: 11.4, sdNeg3Kg: 7.0, sdNeg2Kg: 7.9, sdNeg1Kg: 8.9, medianKg: 10.0, sdPos1Kg: 11.4, sdPos2Kg: 12.9, sdPos3Kg: 14.8 },
  { sex: "F", chart: "0-2", ageMonth: 18, redLineKg: 8.1, orangeLineKg: 11.6, sdNeg3Kg: 7.2, sdNeg2Kg: 8.1, sdNeg1Kg: 9.1, medianKg: 10.2, sdPos1Kg: 11.6, sdPos2Kg: 13.2, sdPos3Kg: 15.1 },
  { sex: "F", chart: "0-2", ageMonth: 19, redLineKg: 8.2, orangeLineKg: 11.8, sdNeg3Kg: 7.3, sdNeg2Kg: 8.2, sdNeg1Kg: 9.2, medianKg: 10.4, sdPos1Kg: 11.8, sdPos2Kg: 13.5, sdPos3Kg: 15.4 },
  { sex: "F", chart: "0-2", ageMonth: 20, redLineKg: 8.4, orangeLineKg: 12.1, sdNeg3Kg: 7.5, sdNeg2Kg: 8.4, sdNeg1Kg: 9.4, medianKg: 10.6, sdPos1Kg: 12.1, sdPos2Kg: 13.7, sdPos3Kg: 15.7 },
  { sex: "F", chart: "0-2", ageMonth: 21, redLineKg: 8.6, orangeLineKg: 12.3, sdNeg3Kg: 7.6, sdNeg2Kg: 8.6, sdNeg1Kg: 9.6, medianKg: 10.9, sdPos1Kg: 12.3, sdPos2Kg: 14.0, sdPos3Kg: 16.0 },
  { sex: "F", chart: "0-2", ageMonth: 22, redLineKg: 8.7, orangeLineKg: 12.5, sdNeg3Kg: 7.8, sdNeg2Kg: 8.7, sdNeg1Kg: 9.8, medianKg: 11.1, sdPos1Kg: 12.5, sdPos2Kg: 14.3, sdPos3Kg: 16.4 },
  { sex: "F", chart: "0-2", ageMonth: 23, redLineKg: 8.9, orangeLineKg: 12.8, sdNeg3Kg: 7.9, sdNeg2Kg: 8.9, sdNeg1Kg: 10.0, medianKg: 11.3, sdPos1Kg: 12.8, sdPos2Kg: 14.6, sdPos3Kg: 16.7 },
  { sex: "F", chart: "0-2", ageMonth: 24, redLineKg: 9.0, orangeLineKg: 13.0, sdNeg3Kg: 8.1, sdNeg2Kg: 9.0, sdNeg1Kg: 10.2, medianKg: 11.5, sdPos1Kg: 13.0, sdPos2Kg: 14.8, sdPos3Kg: 17.0 },
  // Perempuan 2-5 tahun (25-60 bulan)
  { sex: "F", chart: "2-5", ageMonth: 25, redLineKg: 9.2, orangeLineKg: 13.3, sdNeg3Kg: 8.2, sdNeg2Kg: 9.2, sdNeg1Kg: 10.3, medianKg: 11.7, sdPos1Kg: 13.3, sdPos2Kg: 15.1, sdPos3Kg: 17.3 },
  { sex: "F", chart: "2-5", ageMonth: 26, redLineKg: 9.4, orangeLineKg: 13.5, sdNeg3Kg: 8.4, sdNeg2Kg: 9.4, sdNeg1Kg: 10.5, medianKg: 11.9, sdPos1Kg: 13.5, sdPos2Kg: 15.4, sdPos3Kg: 17.7 },
  { sex: "F", chart: "2-5", ageMonth: 27, redLineKg: 9.5, orangeLineKg: 13.7, sdNeg3Kg: 8.5, sdNeg2Kg: 9.5, sdNeg1Kg: 10.7, medianKg: 12.1, sdPos1Kg: 13.7, sdPos2Kg: 15.7, sdPos3Kg: 18.0 },
  { sex: "F", chart: "2-5", ageMonth: 28, redLineKg: 9.7, orangeLineKg: 14.0, sdNeg3Kg: 8.6, sdNeg2Kg: 9.7, sdNeg1Kg: 10.9, medianKg: 12.3, sdPos1Kg: 14.0, sdPos2Kg: 16.0, sdPos3Kg: 18.3 },
  { sex: "F", chart: "2-5", ageMonth: 29, redLineKg: 9.8, orangeLineKg: 14.2, sdNeg3Kg: 8.8, sdNeg2Kg: 9.8, sdNeg1Kg: 11.1, medianKg: 12.5, sdPos1Kg: 14.2, sdPos2Kg: 16.2, sdPos3Kg: 18.7 },
  { sex: "F", chart: "2-5", ageMonth: 30, redLineKg: 10.0, orangeLineKg: 14.4, sdNeg3Kg: 8.9, sdNeg2Kg: 10.0, sdNeg1Kg: 11.2, medianKg: 12.7, sdPos1Kg: 14.4, sdPos2Kg: 16.5, sdPos3Kg: 19.0 },
  { sex: "F", chart: "2-5", ageMonth: 31, redLineKg: 10.1, orangeLineKg: 14.7, sdNeg3Kg: 9.0, sdNeg2Kg: 10.1, sdNeg1Kg: 11.4, medianKg: 12.9, sdPos1Kg: 14.7, sdPos2Kg: 16.8, sdPos3Kg: 19.3 },
  { sex: "F", chart: "2-5", ageMonth: 32, redLineKg: 10.3, orangeLineKg: 14.9, sdNeg3Kg: 9.1, sdNeg2Kg: 10.3, sdNeg1Kg: 11.6, medianKg: 13.1, sdPos1Kg: 14.9, sdPos2Kg: 17.1, sdPos3Kg: 19.6 },
  { sex: "F", chart: "2-5", ageMonth: 33, redLineKg: 10.4, orangeLineKg: 15.1, sdNeg3Kg: 9.3, sdNeg2Kg: 10.4, sdNeg1Kg: 11.7, medianKg: 13.3, sdPos1Kg: 15.1, sdPos2Kg: 17.3, sdPos3Kg: 20.0 },
  { sex: "F", chart: "2-5", ageMonth: 34, redLineKg: 10.5, orangeLineKg: 15.4, sdNeg3Kg: 9.4, sdNeg2Kg: 10.5, sdNeg1Kg: 11.9, medianKg: 13.5, sdPos1Kg: 15.4, sdPos2Kg: 17.6, sdPos3Kg: 20.3 },
  { sex: "F", chart: "2-5", ageMonth: 35, redLineKg: 10.7, orangeLineKg: 15.6, sdNeg3Kg: 9.5, sdNeg2Kg: 10.7, sdNeg1Kg: 12.0, medianKg: 13.7, sdPos1Kg: 15.6, sdPos2Kg: 17.9, sdPos3Kg: 20.6 },
  { sex: "F", chart: "2-5", ageMonth: 36, redLineKg: 10.8, orangeLineKg: 15.8, sdNeg3Kg: 9.6, sdNeg2Kg: 10.8, sdNeg1Kg: 12.2, medianKg: 13.9, sdPos1Kg: 15.8, sdPos2Kg: 18.1, sdPos3Kg: 20.9 },
  { sex: "F", chart: "2-5", ageMonth: 37, redLineKg: 10.9, orangeLineKg: 16.0, sdNeg3Kg: 9.7, sdNeg2Kg: 10.9, sdNeg1Kg: 12.4, medianKg: 14.0, sdPos1Kg: 16.0, sdPos2Kg: 18.4, sdPos3Kg: 21.3 },
  { sex: "F", chart: "2-5", ageMonth: 38, redLineKg: 11.1, orangeLineKg: 16.3, sdNeg3Kg: 9.8, sdNeg2Kg: 11.1, sdNeg1Kg: 12.5, medianKg: 14.2, sdPos1Kg: 16.3, sdPos2Kg: 18.7, sdPos3Kg: 21.6 },
  { sex: "F", chart: "2-5", ageMonth: 39, redLineKg: 11.2, orangeLineKg: 16.5, sdNeg3Kg: 9.9, sdNeg2Kg: 11.2, sdNeg1Kg: 12.7, medianKg: 14.4, sdPos1Kg: 16.5, sdPos2Kg: 19.0, sdPos3Kg: 22.0 },
  { sex: "F", chart: "2-5", ageMonth: 40, redLineKg: 11.3, orangeLineKg: 16.7, sdNeg3Kg: 10.1, sdNeg2Kg: 11.3, sdNeg1Kg: 12.8, medianKg: 14.6, sdPos1Kg: 16.7, sdPos2Kg: 19.2, sdPos3Kg: 22.3 },
  { sex: "F", chart: "2-5", ageMonth: 41, redLineKg: 11.5, orangeLineKg: 16.9, sdNeg3Kg: 10.2, sdNeg2Kg: 11.5, sdNeg1Kg: 13.0, medianKg: 14.8, sdPos1Kg: 16.9, sdPos2Kg: 19.5, sdPos3Kg: 22.7 },
  { sex: "F", chart: "2-5", ageMonth: 42, redLineKg: 11.6, orangeLineKg: 17.2, sdNeg3Kg: 10.3, sdNeg2Kg: 11.6, sdNeg1Kg: 13.1, medianKg: 15.0, sdPos1Kg: 17.2, sdPos2Kg: 19.8, sdPos3Kg: 23.0 },
  { sex: "F", chart: "2-5", ageMonth: 43, redLineKg: 11.7, orangeLineKg: 17.4, sdNeg3Kg: 10.4, sdNeg2Kg: 11.7, sdNeg1Kg: 13.3, medianKg: 15.2, sdPos1Kg: 17.4, sdPos2Kg: 20.1, sdPos3Kg: 23.4 },
  { sex: "F", chart: "2-5", ageMonth: 44, redLineKg: 11.8, orangeLineKg: 17.6, sdNeg3Kg: 10.5, sdNeg2Kg: 11.8, sdNeg1Kg: 13.4, medianKg: 15.3, sdPos1Kg: 17.6, sdPos2Kg: 20.4, sdPos3Kg: 23.7 },
  { sex: "F", chart: "2-5", ageMonth: 45, redLineKg: 12.0, orangeLineKg: 17.8, sdNeg3Kg: 10.6, sdNeg2Kg: 12.0, sdNeg1Kg: 13.6, medianKg: 15.5, sdPos1Kg: 17.8, sdPos2Kg: 20.7, sdPos3Kg: 24.1 },
  { sex: "F", chart: "2-5", ageMonth: 46, redLineKg: 12.1, orangeLineKg: 18.1, sdNeg3Kg: 10.7, sdNeg2Kg: 12.1, sdNeg1Kg: 13.7, medianKg: 15.7, sdPos1Kg: 18.1, sdPos2Kg: 20.9, sdPos3Kg: 24.5 },
  { sex: "F", chart: "2-5", ageMonth: 47, redLineKg: 12.2, orangeLineKg: 18.3, sdNeg3Kg: 10.8, sdNeg2Kg: 12.2, sdNeg1Kg: 13.9, medianKg: 15.9, sdPos1Kg: 18.3, sdPos2Kg: 21.2, sdPos3Kg: 24.8 },
  { sex: "F", chart: "2-5", ageMonth: 48, redLineKg: 12.3, orangeLineKg: 18.5, sdNeg3Kg: 10.9, sdNeg2Kg: 12.3, sdNeg1Kg: 14.0, medianKg: 16.1, sdPos1Kg: 18.5, sdPos2Kg: 21.5, sdPos3Kg: 25.2 },
  { sex: "F", chart: "2-5", ageMonth: 49, redLineKg: 12.4, orangeLineKg: 18.8, sdNeg3Kg: 11.0, sdNeg2Kg: 12.4, sdNeg1Kg: 14.2, medianKg: 16.3, sdPos1Kg: 18.8, sdPos2Kg: 21.8, sdPos3Kg: 25.5 },
  { sex: "F", chart: "2-5", ageMonth: 50, redLineKg: 12.6, orangeLineKg: 19.0, sdNeg3Kg: 11.1, sdNeg2Kg: 12.6, sdNeg1Kg: 14.3, medianKg: 16.4, sdPos1Kg: 19.0, sdPos2Kg: 22.1, sdPos3Kg: 25.9 },
  { sex: "F", chart: "2-5", ageMonth: 51, redLineKg: 12.7, orangeLineKg: 19.2, sdNeg3Kg: 11.2, sdNeg2Kg: 12.7, sdNeg1Kg: 14.5, medianKg: 16.6, sdPos1Kg: 19.2, sdPos2Kg: 22.4, sdPos3Kg: 26.3 },
  { sex: "F", chart: "2-5", ageMonth: 52, redLineKg: 12.8, orangeLineKg: 19.4, sdNeg3Kg: 11.3, sdNeg2Kg: 12.8, sdNeg1Kg: 14.6, medianKg: 16.8, sdPos1Kg: 19.4, sdPos2Kg: 22.6, sdPos3Kg: 26.6 },
  { sex: "F", chart: "2-5", ageMonth: 53, redLineKg: 12.9, orangeLineKg: 19.7, sdNeg3Kg: 11.4, sdNeg2Kg: 12.9, sdNeg1Kg: 14.8, medianKg: 17.0, sdPos1Kg: 19.7, sdPos2Kg: 22.9, sdPos3Kg: 27.0 },
  { sex: "F", chart: "2-5", ageMonth: 54, redLineKg: 13.0, orangeLineKg: 19.9, sdNeg3Kg: 11.5, sdNeg2Kg: 13.0, sdNeg1Kg: 14.9, medianKg: 17.2, sdPos1Kg: 19.9, sdPos2Kg: 23.2, sdPos3Kg: 27.4 },
  { sex: "F", chart: "2-5", ageMonth: 55, redLineKg: 13.2, orangeLineKg: 20.1, sdNeg3Kg: 11.6, sdNeg2Kg: 13.2, sdNeg1Kg: 15.1, medianKg: 17.3, sdPos1Kg: 20.1, sdPos2Kg: 23.5, sdPos3Kg: 27.7 },
  { sex: "F", chart: "2-5", ageMonth: 56, redLineKg: 13.3, orangeLineKg: 20.3, sdNeg3Kg: 11.7, sdNeg2Kg: 13.3, sdNeg1Kg: 15.2, medianKg: 17.5, sdPos1Kg: 20.3, sdPos2Kg: 23.8, sdPos3Kg: 28.1 },
  { sex: "F", chart: "2-5", ageMonth: 57, redLineKg: 13.4, orangeLineKg: 20.6, sdNeg3Kg: 11.8, sdNeg2Kg: 13.4, sdNeg1Kg: 15.3, medianKg: 17.7, sdPos1Kg: 20.6, sdPos2Kg: 24.1, sdPos3Kg: 28.5 },
  { sex: "F", chart: "2-5", ageMonth: 58, redLineKg: 13.5, orangeLineKg: 20.8, sdNeg3Kg: 11.9, sdNeg2Kg: 13.5, sdNeg1Kg: 15.5, medianKg: 17.9, sdPos1Kg: 20.8, sdPos2Kg: 24.4, sdPos3Kg: 28.8 },
  { sex: "F", chart: "2-5", ageMonth: 59, redLineKg: 13.6, orangeLineKg: 21.0, sdNeg3Kg: 12.0, sdNeg2Kg: 13.6, sdNeg1Kg: 15.6, medianKg: 18.0, sdPos1Kg: 21.0, sdPos2Kg: 24.6, sdPos3Kg: 29.2 },
  { sex: "F", chart: "2-5", ageMonth: 60, redLineKg: 13.7, orangeLineKg: 21.2, sdNeg3Kg: 12.1, sdNeg2Kg: 13.7, sdNeg1Kg: 15.8, medianKg: 18.2, sdPos1Kg: 21.2, sdPos2Kg: 24.9, sdPos3Kg: 29.5 },
];

export function getKbmForAgeMonth(sex: Sex, ageMonth: number): number {
  if (ageMonth <= 0) return 0;
  const entry = REF_KBM.find(
    (e) => e.sex === sex && ageMonth >= e.ageMonthMin && ageMonth <= e.ageMonthMax
  );
  return entry?.kbmGram ?? 200;
}

/**
 * Menghitung KBM akumulatif (gram) antara kunjungan sebelumnya dan kunjungan saat ini.
 * Jika jarak kunjungan > 1 bulan, menjumlahkan KBM setiap bulan yang terlewati.
 */
export function getAccumulativeKbmGrams(
  sex: Sex,
  prevAgeMonth: number,
  currAgeMonth: number
): number {
  if (currAgeMonth <= prevAgeMonth) {
    return getKbmForAgeMonth(sex, currAgeMonth);
  }
  let totalGrams = 0;
  for (let m = prevAgeMonth + 1; m <= currAgeMonth; m++) {
    totalGrams += getKbmForAgeMonth(sex, m);
  }
  return totalGrams;
}

export function getKmsLinePoint(sex: Sex, ageMonth: number): KmsLinePoint | null {
  const clamped = Math.max(0, Math.min(60, ageMonth));
  return REF_KMS_LINE.find((p) => p.sex === sex && p.ageMonth === clamped) ?? null;
}

/**
 * Menentukan kategori status pertumbuhan BB/U berdasarkan ambang batas garis SD
 * pada Permenkes RI Nomor 2 Tahun 2020 (< -3 SD, -3 SD s.d. < -2 SD, -2 SD s.d. +1 SD, > +1 SD).
 */
export function classifyBbuByKmsLine(
  sex: Sex,
  ageMonth: number,
  weightKg: number
): BbuGrowthCategory | null {
  const pt = getKmsLinePoint(sex, ageMonth);
  if (!pt) return null;
  if (weightKg < pt.sdNeg3Kg) {
    return "Berat badan sangat kurang (severely underweight)";
  }
  if (weightKg < pt.sdNeg2Kg) {
    return "Berat badan kurang (underweight)";
  }
  if (weightKg <= pt.sdPos1Kg) {
    return "Berat badan normal";
  }
  return "Risiko berat badan lebih";
}
