package dbo4sizeus

// CurrentSizeRecord is the pure current-value reduction of the size-history
// rules, mirroring the currentSizeRecord(records, todayISO) helper of
// sizeus-contract exactly:
//
//   - the current record is the one with the latest effective date that is
//     not in the future (effectiveDate > todayISO ⇒ dormant until that date
//     arrives);
//   - when two records share the same effective date, the one with the latest
//     server-assigned CreatedAt wins;
//   - returns nil when no record is effective yet (none, or all future-dated).
//
// todayISO is an ISO date string (YYYY-MM-DD), same format as
// SizeRecordDbo.EffectiveDate, so dates compare lexicographically. The input
// order of records does not matter.
func CurrentSizeRecord(records []*SizeRecordDbo, todayISO string) *SizeRecordDbo {
	var current *SizeRecordDbo
	for _, r := range records {
		if r == nil || r.EffectiveDate > todayISO {
			continue // Future-dated records are dormant until their day arrives.
		}
		if current == nil {
			current = r
			continue
		}
		if r.EffectiveDate > current.EffectiveDate ||
			(r.EffectiveDate == current.EffectiveDate && r.CreatedAt.After(current.CreatedAt)) {
			current = r
		}
	}
	return current
}

// ChronologicalLess reports whether record a comes before record b in the
// chronological order size history is retrieved in: effectiveDate ascending,
// same-date ties by the server-assigned CreatedAt ascending.
func ChronologicalLess(a, b *SizeRecordDbo) bool {
	if a.EffectiveDate != b.EffectiveDate {
		return a.EffectiveDate < b.EffectiveDate
	}
	return a.CreatedAt.Before(b.CreatedAt)
}
