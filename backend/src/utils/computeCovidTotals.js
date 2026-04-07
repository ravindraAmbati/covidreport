/**
 * Computes derived totals for a COVID data entry.
 * Pure function — no side effects.
 *
 * @param {object} dto
 * @param {number} dto.govtRtpcrSample
 * @param {number} dto.privateRtpcrSample
 * @param {number} dto.ratSample
 * @param {number} dto.govtRtpcrPositive
 * @param {number} dto.privateRtpcrPositive
 * @param {number} dto.ratPositive
 * @returns {{ totalSample: number, totalPositive: number, positivityRate: number }}
 */
function computeCovidTotals(dto) {
  const totalSample =
    (dto.govtRtpcrSample || 0) +
    (dto.privateRtpcrSample || 0) +
    (dto.ratSample || 0);

  const totalPositive =
    (dto.govtRtpcrPositive || 0) +
    (dto.privateRtpcrPositive || 0) +
    (dto.ratPositive || 0);

  const positivityRate =
    totalSample > 0
      ? Math.round((totalPositive / totalSample) * 100 * 100) / 100
      : 0.0;

  return { totalSample, totalPositive, positivityRate };
}

module.exports = { computeCovidTotals };
