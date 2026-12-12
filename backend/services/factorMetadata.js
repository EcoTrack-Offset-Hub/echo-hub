function factorMetadata(category, meta) {
  const reviewed = meta.applicability && typeof meta.applicability === 'object' ? meta.applicability : {};
  return {
    activityCategory:category, activityType:reviewed.activityType || 'Category-average activity; specific process not recorded',
    geography:reviewed.geography || 'Not verified for a specific geography', reportingYear:reviewed.reportingYear || null,
    sourceOrganization:reviewed.sourceOrganization || 'Not independently verified', publication:reviewed.publication || null,
    sourceUrl:reviewed.sourceUrl || null, effectiveDate:reviewed.effectiveDate || meta.created_at || null,
    verificationStatus:meta.source || meta.source_reference ? 'UNVERIFIED — applicability review required' : 'ILLUSTRATIVE — not an approved reporting factor',
    reviewNeeds:require('../data/source-references.json').categoryReviewNeeds[category],
  };
}
module.exports = { factorMetadata };
