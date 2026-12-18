/** Nicaragua, Ley de Equivalencias de Pesas y Medidas, 10 September 1902. */
export const VARA_METERS = 0.83965;
export const VARA_CUADRADA_M2 = 0.705012367;
export const MANZANA_VARAS_CUADRADAS = 10_000;
export const MANZANA_M2 = 7_050.12;
export const HECTARE_M2 = 10_000;
/** FIFA recommended pitch: 105 m by 68 m. */
export const FOOTBALL_PITCH_M2 = 105 * 68;

export function manzanasToM2(manzanas: number) {
  return manzanas * MANZANA_M2;
}

export function m2ToManzanas(m2: number) {
  return m2 / MANZANA_M2;
}

export function m2ToVarasCuadradas(m2: number) {
  return m2 / VARA_CUADRADA_M2;
}

export function varasCuadradasToM2(varas: number) {
  return varas * VARA_CUADRADA_M2;
}
